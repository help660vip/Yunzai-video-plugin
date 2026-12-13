import { randomBytes, randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

import { ParseError, TipError } from "../core/errors.js"
import { http } from "../core/http.js"
import { log } from "../core/logger.js"
import { dataDir } from "../core/paths.js"

const musicApi = "https://u.y.qq.com/cgi-bin/musicu.fcg"
const loginTip = "QQ 音乐未登录或凭据已过期，请主人私聊发送 qqlogin"
const qualities = [
  ["M800", "mp3", "size_320mp3", "MP3 320K"],
  ["M500", "mp3", "size_128mp3", "MP3 128K"],
  ["C600", "m4a", "size_192aac", "AAC 192K"],
  ["C400", "m4a", "size_96aac", "AAC 96K"],
  ["C200", "m4a", "size_48aac", "AAC 48K"],
]

export function qqToken(value, seed = 5381) {
  for (const char of value) seed = (Math.imul(seed, 33) + char.charCodeAt(0)) >>> 0
  return seed & 0x7fffffff
}

export function readCredential(data, loginType = data?.loginType ?? data?.login_type) {
  const musicid = String(data?.str_musicid || data?.musicid || "")
  const musickey = data?.musickey
  if (!/^[1-9]\d*$/.test(musicid) || typeof musickey !== "string" || !/^[!-:<-~]+$/.test(musickey)) {
    throw new ParseError("QQ 音乐响应缺少有效登录凭据")
  }
  const login_type = Number(loginType ?? (musickey.startsWith("W_X") ? 1 : 2))
  if (![1, 2].includes(login_type)) throw new ParseError("QQ 音乐登录类型无效")
  return {
    musicid, musickey, login_type,
    key_expires_in: Number(data.keyExpiresIn ?? data.key_expires_in) || 0,
    musickey_create_time: Number(data.musickeyCreateTime || data.musickey_create_time) || Math.floor(Date.now() / 1000),
    refresh_key: String(data.refresh_key || ""),
    refresh_token: String(data.refresh_token || ""),
    openid: String(data.openid || ""),
    unionid: String(data.unionid || ""),
    access_token: String(data.access_token || ""),
    expired_at: Number(data.expired_at) || 0,
  }
}

function refreshParameters(c) {
  const common = { openid: c.openid, refresh_token: c.refresh_token, musickey: c.musickey, refresh_key: c.refresh_key, loginMode: 2 }
  return c.login_type === 1
    ? { ...common, str_musicid: c.musicid, unionid: c.unionid }
    : { ...common, musicid: Number(c.musicid), access_token: c.access_token, expired_in: c.expired_at }
}

function streamUrl(relative, servers) {
  for (const server of (servers?.length ? servers : ["https://ws.stream.qqmusic.qq.com/"])) {
    try {
      const url = new URL(relative, server)
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) continue
      // Production vkeys use QQ Music's own stream hosts and its Tencent CDN.
      if (!/(?:^|\.)(?:qqmusic\.qq\.com|[a-z0-9-]*music\.tc\.qq\.com)$/i.test(url.hostname)) continue
      url.protocol = "https:"
      return url.href
    } catch {}
  }
  return null
}

export class QQMusicClient {
  constructor(file = path.join(dataDir, "qqmusic", "credential.json"), transport = http) {
    this.file = file
    this.http = transport
    this.queue = Promise.resolve()
    this.current = undefined
    this.retryAfter = 0
  }

  // Serialize file loads, token refreshes and interactive account changes.
  exclusive(run) {
    const next = this.queue.then(run)
    this.queue = next.catch(() => {})
    return next
  }

  async persist(credential) {
    await fs.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 })
    const temporary = this.file + "." + randomUUID() + ".tmp"
    try {
      await fs.writeFile(temporary, JSON.stringify(credential), { flag: "wx", mode: 0o600 })
      await fs.rename(temporary, this.file)
    } finally {
      await fs.rm(temporary, { force: true })
    }
    this.current = credential
    this.retryAfter = 0
  }

  saveCredential(data, loginType) {
    return this.exclusive(() => this.persist(readCredential(data, loginType)))
  }

  credential() {
    return this.exclusive(async () => {
      if (this.current === undefined) {
        try {
          this.current = readCredential(JSON.parse(await fs.readFile(this.file, "utf8")))
        } catch (error) {
          if (error.code && error.code !== "ENOENT") throw new ParseError("无法读取 QQ 音乐登录凭据")
          if (error.code !== "ENOENT") log.warn("[parser] QQ 音乐登录凭据格式无效，请重新登录")
          this.current = null
        }
      }
      const c = this.current
      if (!c) throw new TipError(loginTip)
      const now = Math.floor(Date.now() / 1000)
      const expires = c.key_expires_in > 0 ? c.musickey_create_time + c.key_expires_in : Infinity
      if (expires > now + 12 * 3600) return c
      if (c.refresh_key && c.refresh_token && (c.login_type !== 1 || c.openid) && now >= this.retryAfter) {
        try {
          const response = await this.request("music.login.LoginServer", "Login", refreshParameters(c), c)
          if (!response.musickey || (response.musickey === c.musickey && !response.musickeyCreateTime)) {
            throw new ParseError("刷新未返回新凭据")
          }
          const updated = Object.fromEntries(Object.entries(response).filter(([, value]) => value != null && value !== ""))
          const fresh = readCredential({ ...c, ...updated, str_musicid: response.str_musicid || c.musicid,
            musickeyCreateTime: response.musickeyCreateTime || now }, c.login_type)
          await this.persist(fresh)
          this.retryAfter = now + 60
          return fresh
        } catch {
          this.retryAfter = now + 60
          log.warn("[parser] QQ 音乐登录凭据暂未刷新")
        }
      }
      if (now >= expires) throw new TipError(loginTip)
      return c
    })
  }

  async request(module, method, param, credential, comm) {
    const headers = { referer: "https://y.qq.com/" }
    if (credential) {
      const { musicid, musickey, login_type } = credential
      const token = String(qqToken(musickey))
      comm = { ct: "24", cv: "4747474", platform: "yqq.json", chid: "0", format: "json",
        inCharset: "utf-8", outCharset: "utf-8", notice: "0", need_new_code: "1",
        uin: musicid, g_tk: token, g_tk_new_20200303: token, authst: musickey, tmeLoginType: String(login_type) }
      headers.cookie = `uin=${musicid}; qqmusic_uin=${musicid}; qm_keyst=${musickey}; qqmusic_key=${musickey}`
    }
    let body
    try {
      body = await this.http.json(musicApi, { method: "POST", redirect: "error", verify: true, headers,
        body: { comm, req_0: { module, method, param } } })
    } catch {
      throw new ParseError(`QQ 音乐接口请求失败（${method}）`)
    }
    const item = body?.req_0
    if (item?.code !== 0 || !item.data || typeof item.data !== "object") {
      throw new ParseError(`QQ 音乐接口未返回数据（${method}）`)
    }
    return item.data
  }

  async track(musicId, credential) {
    const id = String(musicId)
    const numeric = /^\d+$/.test(id)
    if (numeric ? !Number.isSafeInteger(Number(id)) || Number(id) < 1 : !/^[A-Za-z0-9]{14}$/.test(id)) {
      throw new TipError("QQ 音乐链接中的歌曲 ID 无效")
    }
    const selector = numeric ? { ids: [Number(id)] } : { mids: [id] }
    const data = await this.request("music.trackInfo.UniformRuleCtrl", "CgiGetTrackInfo",
      { ctx: 0, client: 1, types: [0], modify_stamp: [0], ...selector }, credential)
    if (!data.tracks?.[0]?.mid) throw new TipError("QQ 音乐没有查到这首歌")
    return data.tracks[0]
  }

  async songUrl(track, credential) {
    const file = track.file || {}
    const results = []
    for (const [prefix, ext, sizeKey, quality] of qualities) {
      if (!(Number(file[sizeKey]) > 0)) continue
      const filename = prefix + (file.media_mid || track.mid) + "." + ext
      const data = await this.request("music.vkey.GetVkey", "UrlGetVkey", {
        filename: [filename], guid: randomBytes(16).toString("hex"), songmid: [track.mid],
        songtype: [track.type || 0], uin: credential.musicid, loginflag: 1, platform: "20",
      }, credential)
      const item = data.midurlinfo?.[0]
      if (item?.purl && (!item.filename || item.filename === filename)) {
        const url = streamUrl(item.purl, data.sip)
        if (url) return { url, quality }
      }
      results.push(Number(item?.result || 0))
    }
    if (results.length && results.every(code => code === 104003)) {
      throw new TipError("该歌曲需要 VIP 或付费，当前 QQ 音乐账号无权限")
    }
    throw new TipError("QQ 音乐未提供可播放音源")
  }

  async lyric(track, credential) {
    try {
      const data = await this.request("music.musichallSong.PlayLyricInfo", "GetPlayLyricInfo",
        { songMID: track.mid, songID: track.id || 0, trans: 0, roma: 0, qrc: 0, type: 0 }, credential)
      return data.lyric ? Buffer.from(data.lyric, "base64").toString("utf8") : ""
    } catch {
      return ""
    }
  }
}
