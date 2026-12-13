import { createHash, createHmac } from "node:crypto"
import { config } from "../core/config.js"
import { Creator, DownloadFunc } from "../core/creator.js"
import { IgnoreError, ParseError } from "../core/errors.js"
import { http } from "../core/http.js"
import { log } from "../core/logger.js"
import { BaseParser } from "../core/registry.js"
import { textStickers } from "./shared.js"

const API = "https://zonai.skland.com"
const INLINE_EMOJI = /\[\u200b(.+?)\u200b\]/gu

function remoteUrl(value) {
  try {
    const url = new URL(value)
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href
  } catch { /* Missing or malformed asset. */ }
  return null
}

function mergeText(parts) {
  const merged = []
  for (const part of parts) {
    if (typeof part === "string" && typeof merged[merged.length - 1] === "string") {
      merged[merged.length - 1] += part
    } else if (part) merged.push(part)
  }
  return merged.filter(part => typeof part !== "string" || part.trim())
}

function sticker(id, label) {
  const description = label || id.split("__").pop() || id
  return Creator.platformSticker("skyland", id, { description: "[" + description + "]", size: "medium" })
}

function linkLabel(label, url) {
  const text = label?.trim() || ""
  return url && text && text !== url ? text + " " + url : url || text
}

function inlineContent(parser, elements = []) {
  const content = []
  for (const element of elements) {
    const kind = element.kind
    const value = element[kind]
    if (!value) continue
    if (kind === "text") content.push(...textStickers(parser, value.text, "skyland", INLINE_EMOJI))
    else if (kind === "link") content.push(linkLabel(value.text, value.link))
    else if (kind === "at" && value.text) content.push("@" + value.text)
    else if ((kind === "emoji" || kind === "sticker") && value.id) content.push(sticker(value.id, value.text))
    else if (kind === "pronunciation") content.push(value.content)
  }
  return content.filter(Boolean)
}

function articleContent(parser, item) {
  const content = []
  const media = new Set()
  function addMedia(kind, value, inDocument) {
    const streams = kind === "video" ? (value?.infos || []).filter(info => remoteUrl(info?.url)) : []
    const info = kind === "video" ? streams[0] : value
    if (!remoteUrl(info?.url)) return
    const key = kind + ":" + (value.id || info.url)
    if (media.has(key)) return
    media.add(key)
    const options = { cacheKey: value.id ? "skyland:" + kind + ":" + value.id : undefined }
    if (kind === "video") {
      const task = DownloadFunc(async () => {
        let failure
        for (const stream of streams) {
          try { return await parser.downloader.downloadM3u8(stream.url, options) }
          catch (error) {
            if (error instanceof IgnoreError) throw error
            failure = error
          }
        }
        throw failure
      }, { url: info.url, cacheKey: options.cacheKey })
      content.push(parser.createVideo(task, remoteUrl(value.cover?.url), Number(info.duration) / 1000 || null, options))
    } else if (inDocument) {
      content.push(parser.createGraphic(info.url, info.description, options))
    } else {
      content.push(parser.createImage(info.url, info.description, parser.headers, options))
    }
  }
  for (const id of item.document?.blockIds || []) {
    const block = item.document.blockMap?.[id]
    if (block?.kind === "text") {
      const parts = inlineContent(parser, block.text?.inlineElements)
      if (parts.length) content.push(...parts, "\n")
    } else if (block?.kind === "image" || block?.kind === "video") {
      addMedia(block.kind, block[block.kind], true)
    }
  }
  if (!content.length) content.push(...inlineContent(parser, item.caption))
  for (const video of item.videoList || []) addMedia("video", video, false)
  for (const image of item.imageList || []) addMedia("image", image, false)
  return mergeText(content)
}

function commentContent(parser, body) {
  const index = rows => new Map((rows || []).map(row => [row.id, row]))
  const text = index(body.textSlice)
  const at = index(body.atSlice)
  const links = index(body.linkSlice)
  function segments(element) {
    const id = element.contentId || element.id
    const label = text.get(id)?.c
    switch (element.type) {
      case "link": {
        const link = links.get(element.linkId)
        const url = link?.c || link?.url
        return url ? [linkLabel(label, url)] : textStickers(parser, label, "skyland", INLINE_EMOJI)
      }
      case "text": return textStickers(parser, label, "skyland", INLINE_EMOJI)
      case "at":
      case "mention": return at.get(id)?.c ? ["@" + at.get(id).c] : []
      case "emoji":
      case "sticker": return element.id ? [sticker(element.id)] : []
      case "newline": return ["\n"]
      default: return []
    }
  }
  let blocks
  try { blocks = JSON.parse(body.format || "{}").data } catch { /* Use the flat caption. */ }
  let parts = []
  for (const block of Array.isArray(blocks) ? blocks : []) {
    if (block.type && block.type !== "paragraph") continue
    if (parts.length) parts.push("\n")
    parts.push(...(block.contents || []).flatMap(segments))
  }
  if (!parts.length) parts = (body.caption || []).flatMap(segments)
  for (const image of body.imageListSlice || []) {
    if (remoteUrl(image.url)) parts.push(parser.createImage(image.url, null, parser.headers, {
      cacheKey: image.id ? "skyland:image:" + image.id : undefined,
    }))
  }
  return mergeText(parts)
}

function author(parser, user, fallbackLocation) {
  return parser.createAuthor(user?.nickname || "森空岛用户", remoteUrl(user?.avatar), user?.profile, parser.headers, {
    id: user?.id, location: user?.latestIpLocation || fallbackLocation,
  })
}

function comments(parser, entries) {
  function build(meta) {
    const body = meta.comment
    return parser.createComment({
      author: author(parser, meta.user, body.firstIpLocation),
      content: commentContent(parser, body), timestamp: Number(body.createdAtTs) || null,
      stats: parser.createStats({ likes: meta.commentRts?.liked, comments: meta.commentRts?.commented }),
    })
  }
  return entries.filter(row => row.meta?.comment).map(row => {
    const root = build(row.meta)
    const subs = (row.subMetas || []).filter(meta => meta?.comment)
    root.replies = subs.map(build)
    const authors = new Map([root, ...root.replies].filter(reply => reply.author.id)
      .map(reply => [reply.author.id, reply.author]))
    root.replies.forEach((reply, i) => { reply.parentAuthor = authors.get(subs[i].comment.parentUserId) || null })
    return root
  })
}

async function request(path, params) {
  const session = await http.json(API + "/web/v1/auth/refresh")
  const token = session?.data?.token
  if (!token) throw new ParseError("森空岛访客会话暂不可用")
  const url = new URL(path, API)
  url.search = new URLSearchParams(params).toString()
  const timestamp = String(Math.floor(Date.now() / 1000))
  const headers = { platform: "3", timestamp, dId: "", vName: "1.0.0" }
  const message = url.pathname + url.search.slice(1) + timestamp + JSON.stringify(headers)
  const digest = createHmac("sha256", token).update(message).digest("hex")
  headers.sign = createHash("md5").update(digest).digest("hex")
  const response = await http.json(url.href, { headers })
  if (Number(response?.code) !== 0 || !response.data) throw new ParseError("森空岛内容暂不可访问")
  return response.data
}

export class SkylandParser extends BaseParser {
  static platform = { name: "skyland", displayName: "森空岛" }
  static handlers = [{
    keyword: "skland.com/article", pattern: /(?:www\.)?skland\.com\/article\?[^\s<]+/i,
    params: { id: { asInt: true } }, method: "parse",
  }]

  async parse(match, route) {
    const { id } = route.params
    const data = await request("/web/v2/item", { id })
    if (!data.item) throw new ParseError("森空岛文章不存在")
    const item = data.item
    const contentId = String(item.id || id)
    const limit = Math.min(config.parser_max_comments, 20)
    let replies = []
    if (limit > 0) {
      try {
        const response = await request("/web/v1/comment/list-by-topic", {
          parentId: contentId, parentKind: "item", sortType: "1", pageSize: String(limit),
        })
        replies = comments(this, (response.list || []).slice(0, limit))
      } catch (error) { log.warn("[parser] 森空岛评论获取失败: " + error.message) }
    }
    const stats = data.itemRts || {}
    const tags = (data.tags || []).filter(tag => tag.name).map(tag => "#" + tag.name)
    return this.result({
      contentId, url: "https://www.skland.com/article?id=" + contentId,
      author: author(this, data.user, item.firstIpLocation),
      title: [item.title?.trim(), ...tags].filter(Boolean).join(" ") || null,
      timestamp: Number(item.publishedAtTs) || Number(item.createdAtTs) || null,
      content: articleContent(this, item), comments: replies,
      stats: this.createStats({ likes: stats.liked, collects: stats.collected, shares: stats.reposted, comments: stats.commented }),
    })
  }
}
