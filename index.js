import fs from "node:fs"
import path from "node:path"
import QRCode from "qrcode"

import { resultCache } from "./lib/core/cache.js"
import { cacheLifecycle, scheduleCacheCleanup } from "./lib/core/cache-lifecycle.js"
import { cacheIndex } from "./lib/core/cache-index.js"
import { closeRenderer, warmupThemes } from "./lib/render/renderer.js"
import { sendStats } from "./lib/render/stats.js"
import { parseStats } from "./lib/core/parse-stats.js"
import { dedupScope } from "./lib/core/dedup.js"
import { config, onConfigChange } from "./lib/core/config.js"
import { downloader } from "./lib/core/downloader.js"
import { TipError } from "./lib/core/errors.js"
import { handleParserEvent } from "./lib/core/engine.js"
import { isEnabled, setEnabled } from "./lib/core/group-filter.js"
import { shouldBlockResult, BLOCKED_CONTENT_MESSAGE } from "./lib/core/safety.js"
import {
  claimLazyResult,
  clearLazyResults,
  finishLazyResult,
} from "./lib/core/lazy.js"
import { log } from "./lib/core/logger.js"
import { cacheDir } from "./lib/core/paths.js"
import { closeParsers, enabledPlatforms, getParser, startParsers } from "./lib/core/registry.js"
import {
  imageSegment,
  reaction,
  recordSegment,
  sendFile,
  renderContents,
} from "./lib/core/sender.js"
import { sleep } from "./lib/core/utils.js"
import { detectFfmpeg, hasYtDlp, ytdlp } from "./lib/core/ytdlp.js"
import { BilibiliParser } from "./lib/parsers/bilibili.js"
import { YouTubeParser } from "./lib/parsers/youtube.js"
import { biliApi } from "./lib/parsers/bilibili-api.js"
import { registerBuiltinParsers } from "./lib/parsers/index.js"
import { QQMusicParser } from "./lib/parsers/music.js"

await registerBuiltinParsers()

const Plugin = globalThis.plugin
if (!Plugin) throw new Error("Yunzai Video Plugin 必须由 Miao-Yunzai / TRSS-Yunzai 加载")

function commandRules() {
  const rules = [
    { reg: "^开启解析(?:\\s+[^\\s]+)?$", fnc: "enableParser", permission: "admin" },
    { reg: "^关闭解析(?:\\s+[^\\s]+)?$", fnc: "disableParser", permission: "admin" },
    { reg: "^bm(?:\\s+.*)?$", fnc: "bilibiliMusic" },
    { reg: "^blogin$", fnc: "bilibiliLogin", permission: "master" },
    { reg: "^qqlogin(?:\\s+.*)?$", fnc: "qqMusicLogin", permission: "master" },
    { reg: "^解析统计(?:\\s+.*)?$", fnc: "sessionStats", permission: "admin" },
    { reg: "^全局解析统计(?:\\s+.*)?$", fnc: "globalStats", permission: "master" },
  ]
  if (hasYtDlp) rules.splice(3, 0, { reg: "^ym(?:\\s+.*)?$", fnc: "youtubeMusic" })
  if (config.parser_lazy_download) {
    const commandPattern = config.parser_download_command
      .map(command => command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")
    rules.push({ reg: "^(?:" + commandPattern + ")$", fnc: "lazyDownload" })
  }
  return rules
}

export class ParserMessagePlugin extends Plugin {
  constructor() {
    super({
      name: "链接分享解析",
      dsc: "支持 35 个国内外视频、社区和音乐平台的链接分享解析",
      event: "message",
      priority: 5,
      rule: [],
    })
  }

  async init() {
    await startParsers()
    if (!process.listeners("beforeExit").includes(shutdownPlugin)) process.once("beforeExit", shutdownPlugin)
    await cacheIndex.warmup()
    await warmupThemes()
    const cleanup = await scheduleCacheCleanup({ force: true, reason: "startup" })
    log.info(`[parser] 启动缓存检查完成：清理 ${cleanup.deletedFiles || 0} 个文件`)
    log.info(`[parser] 启用平台: ${enabledPlatforms().join(", ")}`)
    if (!detectFfmpeg()) {
      log.warn("[parser] 未检测到 ffmpeg，音视频合并、转码和 GIF 功能将不可用")
    }
    if (!hasYtDlp) {
      log.warn("[parser] 未检测到 yt-dlp，YouTube、TikTok 和 ym 命令未注册")
    }
  }

  async accept(e) {
    try {
      return await handleParserEvent(e || this.e)
    } catch (error) {
      if (error instanceof TipError) {
        await (e || this.e).reply(error.message)
        return "return"
      }
      log.error("[parser] 链接解析失败", error)
      return "return"
    }
  }
}

async function shutdownPlugin() {
  await Promise.allSettled([closeParsers(), closeRenderer(), parseStats.writes])
}

export class ParserCommandPlugin extends Plugin {
  constructor() {
    super({
      name: "链接解析命令",
      dsc: "解析开关及音频、B站登录命令",
      event: "message",
      priority: 3,
      rule: commandRules(),
    })
    this.stopConfigWatch = onConfigChange(() => {
      this.rule = commandRules()
      resultCache.clear()
      clearLazyResults()
    })
  }

  async enableParser() {
    return this.changeParserState(true)
  }

  async sessionStats() {
    const e = this.e
    const master = Boolean(e.isMaster || e.master)
    if (e.isGroup || e.group_id != null) {
      if (!e.atBot || !(master || e.isAdmin || ["owner", "admin"].includes(e.sender?.role))) return false
    } else if (!master) return false
    const target = dedupScope(e)
    if (!target) return false
    return this.showStats(target)
  }

  async globalStats() {
    if (!(this.e.isMaster || this.e.master) || ((this.e.isGroup || this.e.group_id != null) && !this.e.atBot)) return false
    return this.showStats(null)
  }

  async showStats(target) {
    const arg = String(this.e.msg || "").trim().split(/\s+/).slice(1).join(" ")
    const days = arg ? (/^\d+$/.test(arg) ? Number(arg) : 0) : Math.min(7, config.parser_stats_max_days)
    if (days < 1 || days > config.parser_stats_max_days) return this.reply(`天数需在 1 至 ${config.parser_stats_max_days} 之间`)
    return sendStats(this.e, await parseStats.query(days, target))
  }

  async qqMusicLogin() {
    const e = this.e
    if (e.isGroup || e.group_id != null || !(e.isMaster || e.master)) return false
    const parser = getParser(QQMusicParser)
    if (!parser) return false
    const way = String(e.msg || "").trim().split(/\s+/).slice(1).join(" ").toLowerCase() || "qq"
    if (!["qq", "wx", "微信"].includes(way)) return this.reply("用法：qqlogin [qq|wx]，默认使用 QQ 扫码。")
    try {
      const loggedIn = await parser.login(way === "微信" ? "wx" : way, {
        sendQr: async (bytes, tip) => this.reply([tip, await imageSegment(bytes)]),
        sendStatus: message => this.reply(message),
      })
      if (loggedIn) {
        resultCache.clear()
        clearLazyResults()
      }
    } catch {
      await this.reply("QQ 音乐登录未完成，请稍后重新扫码。")
    }
  }

  async disableParser() {
    return this.changeParserState(false)
  }

  async changeParserState(enabled) {
    const message = String(this.e?.msg || "").trim()
    const target = /^(?:开启|关闭)解析(?:\s+(.+))?$/.exec(message)?.[1]?.trim() || null
    const isMaster = Boolean(this.e?.isMaster || this.e?.master)
    if (target && !isMaster) {
      await this.reply("只有主人可以指定其他群或用户")
      return
    }
    if (!target && this.e?.isGroup && !this.e?.atBot) return false
    if (!target && !this.e?.isGroup && !isMaster) return false
    const normalizedTarget = target
      ? /^(?:group|user|private):/i.test(target)
        ? target
        : (this.e?.isGroup ? "group:" : "user:") + target
      : null
    const changed = setEnabled(this.e, enabled, normalizedTarget)
    await this.reply(`解析已${enabled ? "开启" : "关闭"}${changed ? "" : "，无需重复操作"}`)
  }

  async bilibiliMusic() {
    if (!isEnabled(this.e) || config.parser_disabled_platforms.includes("bilibili")) return false
    await reaction(this.e, "resolving")
    try {
      const matched = /(BV[A-Za-z0-9]{10})(?:\s(\d{1,3}))?/.exec(this.e.msg || "")
      if (!matched) {
        await this.reply("请发送正确的 BV 号")
        return
      }
      const bvid = matched[1]
      const pageIndex = Number(matched[2] || 1) - 1
      const parser = getParser(BilibiliParser)
      const { audioUrls, audioQuality } = await parser.extractDownloadStreams({ bvid, pageIndex })
      if (!audioUrls?.length) {
        await this.reply("未找到可下载的音频")
        return
      }
      const audioPath = await downloader.downloadAudio(audioUrls[0], {
        fileName: `${bvid}-${pageIndex}-${audioQuality || config.parser_bili_audio_quality}.mp3`,
        headers: parser.headers,
        fallbackUrls: audioUrls.slice(1),
        retryHttpStatuses: BilibiliParser.BILI_RETRYABLE_HTTP_STATUSES,
      })
      await cacheLifecycle.withActive([audioPath], async () => {
        await this.reply(await recordSegment(audioPath))
        if (config.parser_need_upload_audio) await sendFile(this.e, audioPath)
      })
      await reaction(this.e, "done")
    } catch (error) {
      await reaction(this.e, "fail")
      throw error
    }
  }

  async youtubeMusic() {
    if (!isEnabled(this.e) || config.parser_disabled_platforms.includes("youtube")) return false
    await reaction(this.e, "resolving")
    try {
      const matched =
        /(?:youtu\.be\/[A-Za-z\d._?%&+\-=/#]+|youtube\.com\/(?:watch|shorts)(?:\/[A-Za-z\d_-]+|\?v=[A-Za-z\d_-]+))/.exec(
          this.e.msg || "",
        )
      if (!matched) {
        await this.reply("请发送正确的油管链接")
        return
      }
      const url = `https://${matched[0]}`
      const parser = getParser(YouTubeParser)
      const result = await parser.parseVideo(url)
      if (shouldBlockResult(result)) {
        await this.reply(BLOCKED_CONTENT_MESSAGE)
        await reaction(this.e, "done")
        return
      }
      const audioPath = await ytdlp.downloadAudio(url, parser.cookieFile())
      await cacheLifecycle.withActive([audioPath], async () => {
        await this.reply(await recordSegment(audioPath))
        if (config.parser_need_upload_audio) await sendFile(this.e, audioPath)
      })
      await reaction(this.e, "done")
    } catch (error) {
      await reaction(this.e, "fail")
      throw error
    }
  }

  async bilibiliLogin() {
    if (this.e.isGroup) return false
    if (!getParser(BilibiliParser)) throw new Error("B站解析器已被禁用")
    const login = await biliApi.startQrLogin()
    const qrPath = path.join(cacheDir, `bilibili-login-${Date.now()}.png`)
    await fs.promises.writeFile(qrPath, await QRCode.toBuffer(login.url))
    await this.reply(await imageSegment(qrPath))
    let scanTipPending = true
    for (let index = 0; index < 30; index += 1) {
      const state = await biliApi.pollQrLogin(login.key)
      if (state.code === 0) {
        await this.reply("登录成功")
        return
      }
      if (state.code === 86090 && scanTipPending) {
        await this.reply("二维码已扫描, 请确认登录")
        scanTipPending = false
      } else if (state.code === 86038) {
        await this.reply("二维码过期, 请重新生成")
        return
      }
      await sleep(2000)
    }
    await this.reply("二维码登录超时, 请重新生成")
  }

  async lazyDownload() {
    if (!isEnabled(this.e)) return false
    const command = String(this.e?.msg || "").trim()
    if (
      !config.parser_lazy_download ||
      !config.parser_download_command.includes(command)
    ) {
      return false
    }
    const claimed = claimLazyResult(this.e)
    if (claimed.state === "missing") {
      await this.reply("没有等待下载的解析结果")
      return
    }
    if (claimed.state === "expired") {
      await this.reply("暂存内容已过期，请重新发送链接")
      return
    }
    if (claimed.state === "busy") {
      await this.reply("媒体正在下载，请稍候")
      return
    }
    try {
      if (config.parser_disabled_platforms.includes(claimed.result.platform?.name)) {
        finishLazyResult(claimed.key)
        return false
      }
      if (shouldBlockResult(claimed.result)) {
        finishLazyResult(claimed.key)
        await this.reply(BLOCKED_CONTENT_MESSAGE)
        return
      }
      await reaction(this.e, "resolving")
      await renderContents(this.e, claimed.result)
      finishLazyResult(claimed.key)
      await reaction(this.e, "done")
    } catch (error) {
      finishLazyResult(claimed.key, true)
      await reaction(this.e, "fail")
      throw error
    }
  }
}

export class ParserMaintenancePlugin extends Plugin {
  constructor() {
    super({
      name: "链接解析缓存清理",
      dsc: "每日清理链接解析缓存",
      event: "message",
      priority: 5000,
      rule: [],
      task: {
        name: "链接解析缓存清理",
        cron: "0 0 1 * * *",
        fnc: () => this.cleanCache(),
        log: false,
      },
    })
  }

  async cleanCache() {
    const cleanup = await scheduleCacheCleanup({ force: true, reason: "daily" })
    resultCache.clear()
    clearLazyResults()
    log.info(
      `[parser] 缓存维护完成：清理 ${cleanup.deletedFiles || 0} 个文件、` +
      `${cleanup.removedDirectories || 0} 个空目录`,
    )
  }
}
