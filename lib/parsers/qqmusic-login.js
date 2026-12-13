import { randomUUID } from "node:crypto"

import { ParseError } from "../core/errors.js"
import { sleep } from "../core/utils.js"
import { qqToken } from "./qqmusic-client.js"

const wxApp = "wx48db31d50e334801"
const qqApp = "716027609"
const connectApp = "100497308"
const wxPage = "https://open.weixin.qq.com/connect/qrconnect"
const qqRef = "https://xui.ptlogin2.qq.com/"
const wxStates = { 405: "done", 408: "waiting", 404: "scanned", 402: "expired", 403: "refused" }
const qqStates = { 0: "done", 66: "waiting", 67: "scanned", 65: "expired", 68: "refused" }

function cookies(response) {
  const rows = response.headers.getSetCookie?.() || response.headers.raw?.()["set-cookie"] || []
  const result = Object.create(null)
  for (const row of rows) {
    const pair = /^([\w-]+)=([^;\s]+)/.exec(row)
    if (pair) result[pair[1]] = pair[2]
  }
  return result
}

function redirectUri(type) {
  return `https://y.qq.com/portal/wx_redirect.html?login_type=${type}&surl=https://y.qq.com/`
}

export class QQMusicLogin {
  constructor(client, way) {
    this.client = client
    this.wx = way === "wx" || way === "微信"
    this.id = null
    this.closed = false
  }

  async request(url, options = {}) {
    return this.client.http.request(url, { ...options, verify: true, redirect: "manual" })
  }

  async qrcode() {
    let response
    if (this.wx) {
      const page = await this.request(wxPage, { params: {
        appid: wxApp, redirect_uri: redirectUri(2), response_type: "code",
        scope: "snsapi_login", state: "STATE",
        href: "https://y.qq.com/mediastyle/music_v17/src/css/popup_wechat.css#wechat_redirect",
      } })
      const html = await page.text()
      this.id = /\/connect\/qrcode\/([\w-]+)/.exec(html)?.[1] || /uuid=([\w-]+)/.exec(html)?.[1]
      if (!this.id) throw new ParseError("未获得微信登录二维码")
      response = await this.request("https://open.weixin.qq.com/connect/qrcode/" + this.id,
        { headers: { referer: wxPage } })
    } else {
      response = await this.request("https://ssl.ptlogin2.qq.com/ptqrshow", {
        params: { appid: qqApp, e: "2", l: "M", s: "3", d: "72", v: "4",
          t: String(Math.random()), daid: "383", pt_3rd_aid: connectApp },
        headers: { referer: qqRef },
      })
      this.id = cookies(response).qrsig
      if (!this.id) {
        response.body?.destroy?.()
        throw new ParseError("未获得 QQ 登录二维码")
      }
    }
    if (!response.ok) {
      response.body?.destroy?.()
      throw new ParseError("登录平台暂未返回二维码图片")
    }
    // ptqrshow can return PNG bytes without a Content-Type header.
    const image = Buffer.from(await response.arrayBuffer())
    const signature = image.subarray(0, 8).toString("hex")
    if (signature !== "89504e470d0a1a0a" && !signature.startsWith("ffd8ff") &&
        !/^47494638(3761|3961)/.test(signature)) throw new ParseError("登录平台暂未返回二维码图片")
    return image
  }

  async poll(remaining) {
    if (this.wx) {
      let response
      try {
        response = await this.request("https://lp.open.weixin.qq.com/connect/l/qrconnect", {
          params: { uuid: this.id, _: Date.now() }, timeout: Math.min(35000, remaining),
          headers: { referer: "https://open.weixin.qq.com/" },
        })
        const match = /wx_errcode\s*=\s*(\d+);\s*window\.wx_code\s*=\s*'([^']*)'/.exec(await response.text())
        if (!match) throw new ParseError("无法识别微信扫码状态")
        return { state: wxStates[match[1]] || "waiting", code: match[2] }
      } catch (error) {
        if (error.name === "AbortError" || error.code === "ETIMEDOUT") return { state: "waiting" }
        throw error
      }
    }
    const response = await this.request("https://ssl.ptlogin2.qq.com/ptqrlogin", {
      timeout: Math.min(20000, remaining),
      params: { u1: "https://graph.qq.com/oauth2.0/login_jump", ptqrtoken: qqToken(this.id, 0),
        ptredirect: "0", h: "1", t: "1", g: "1", from_ui: "1", ptlang: "2052",
        action: "0-0-" + Date.now(), js_ver: "20102616", js_type: "1", pt_uistyle: "40",
        aid: qqApp, daid: "383", pt_3rd_aid: connectApp, has_onekey: "1" },
      headers: { referer: qqRef, cookie: "qrsig=" + this.id },
    })
    const args = Array.from((await response.text()).matchAll(/'((?:\\.|[^'])*)'/g), m => m[1])
    if (!/^\d+$/.test(args[0] || "")) throw new ParseError("无法识别 QQ 扫码状态")
    return { state: qqStates[args[0]] || "waiting", code: args[2] || "" }
  }

  async connectCode(checkUrl) {
    const url = new URL(checkUrl)
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !/^(?:ssl\.)?ptlogin2(?:\.graph)?\.qq\.com$/i.test(url.hostname) ||
        url.pathname !== "/check_sig") throw new ParseError("QQ 登录跳转无效")
    const check = await this.request(url.href, { headers: { referer: qqRef } })
    const jar = cookies(check)
    check.body?.destroy?.()
    if (!jar.p_skey) throw new ParseError("QQ 登录授权凭据无效")

    const authorize = await this.request("https://graph.qq.com/oauth2.0/authorize", {
      method: "POST", headers: { cookie: Object.entries(jar).map(([key, value]) => key + "=" + value).join("; ") },
      body: new URLSearchParams({ response_type: "code", client_id: connectApp, redirect_uri: redirectUri(1),
        scope: "get_user_info,get_app_friends", state: "state", switch: "", from_ptlogin: "1", src: "1",
        update_auth: "1", openapi: "1010_1030", g_tk: String(qqToken(jar.p_skey)),
        auth_time: String(Date.now()), ui: randomUUID() }),
    })
    authorize.body?.destroy?.()
    const location = new URL(authorize.headers.get("location") || "", "https://graph.qq.com/")
    const code = location.searchParams.get("code")
    if (!code || location.origin !== "https://y.qq.com") throw new ParseError("QQ 登录授权未完成")
    return code
  }

  async run({ sendQr, sendStatus }) {
    const deadline = Date.now() + 180000
    const image = await this.qrcode()
    if (this.closed) return
    await sendQr(image, this.wx ? "请使用微信扫码" : "请使用手机 QQ 扫码")
    let scanned = false
    while (!this.closed && Date.now() < deadline) {
      const { state, code } = await this.poll(Math.max(1, deadline - Date.now()))
      if (this.closed) return
      if (state === "done") {
        if (!code) throw new ParseError("扫码授权未完成")
        const loginType = this.wx ? 1 : 2
        const param = this.wx ? { code, strAppid: wxApp } : { code: await this.connectCode(code) }
        const data = await this.client.request(this.wx ? "music.login.LoginServer" : "QQConnectLogin.LoginServer",
          this.wx ? "Login" : "QQLogin", param, null,
          { ct: "24", cv: "4747474", tmeAppID: "qqmusic", tmeLoginType: String(loginType) })
        if (this.closed) return
        await this.client.saveCredential(data, loginType)
        await sendStatus("QQ 音乐" + (this.wx ? "微信" : "QQ") + "登录成功")
        return true
      }
      if (state === "expired" || state === "refused") {
        await sendStatus(state === "expired" ? "二维码已过期" : "已取消登录")
        return
      }
      if (state === "scanned" && !scanned) {
        scanned = true
        await sendStatus("二维码已扫描，请在设备上确认登录")
      }
      if (!this.wx) await sleep(2000)
    }
    if (!this.closed) await sendStatus("二维码已过期")
  }
}
