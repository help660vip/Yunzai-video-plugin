import assert from "node:assert/strict"
import { config } from "../lib/core/config.js"
import { http } from "../lib/core/http.js"
import { BaseParser, getParser, matchUrl, registerParser } from "../lib/core/registry.js"
import { sanitizeBiliStreamUrls } from "../lib/parsers/bilibili-cdn.js"
import { registerBuiltinParsers } from "../lib/parsers/index.js"
import { miyousheSticker, parseMiyousheStickerSets, refreshMiyousheStickers } from "../lib/parsers/miyoushe-sticker-cache.js"
import { applyEmojiFont } from "../lib/render/emoji.js"
import { renderAndSend } from "../lib/render/renderer.js"
import { browserManager } from "../lib/render/browser-manager.js"

await registerBuiltinParsers()
const snapshot = { ...config }
const originalHttp = { json: http.json, text: http.text, request: http.request }
const originalWithPage = browserManager.withPage
const image = "https://images.example.invalid/sample"
const parse = route => route.parser[route.method](route.match, route)

try {
  const code = "a1B2c3D4e5F"
  for (const value of [`%%${code}%%`, `$$${code}$$`, `€${code.slice(0, 4)}€${code.slice(4)}€`, "activity_" + code]) {
    assert.equal(matchUrl(value)?.method, "parseShareCode")
  }
  assert.equal(matchUrl(`%%${code}%% https://www.douyin.com/article/12`)?.method, "parseCommon")
  config.parser_max_comments = 0
  const calls = []
  http.json = async (url, { params }) => {
    calls.push([url, params])
    if (url.endsWith("/resolve")) return { code: 200, data: { item_id: "1234567890123456789" } }
    assert.equal(params.aweme_id, "1234567890123456789")
    return { aweme_detail: {
      aweme_id: params.aweme_id, author: { nickname: "作者" },
      article_info: { article_id: "9", article_title: "文章标题",
        article_content: JSON.stringify({ markdown: "# 第一节\n\n![说明](" + image + ".jpg?sig=1 width=1180 height=1572)\n\n[更多](https://example.invalid/)\n\n结尾" }) },
      video: { play_addr: { url_list: ["https://example.invalid/unrelated.mp4"] } },
    } }
  }
  const article = await parse(matchUrl(`€${code.slice(0, 4)}€${code.slice(4)}€`))
  assert.deepEqual(calls[0][1], { code })
  assert.equal(article.contentType, "文章")
  assert.equal(article.title, "文章标题")
  assert.equal(article.embedUrl, null)
  assert.equal(article.content[0], "第一节")
  assert.equal(article.content[1].alt, "说明")
  assert.equal(article.content[1].pathTask.cacheKey, "douyin:article:9:/sample.jpg")
  assert.match(article.content[2], /更多.*example\.invalid[\s\S]*结尾/)
  assert.equal(article.videoContents.length, 0)
  console.log("PASS Douyin share codes and ordered Markdown articles")

  const miguUrl = "https://h5.nf.migu.cn/app/v4/p/share/song-new/index.html?source=share&id=600902000009525591"
  assert.equal(matchUrl(miguUrl.replace(/\d+$/, "bad")), null)
  const migu = matchUrl(miguUrl)
  const songId = "10000001"
  let audioRequests = 0
  config.parser_max_comments = 2
  http.json = async (url, { params }) => {
    if (url.includes("resourceinfo")) {
      assert.equal(params.resourceId, "600902000009525591")
      return { code: "000000", resource: [{ songId, copyrightId: "fixture", songName: "曲目", singer: "作者",
        album: "唱片", length: "00:03:59", albumImgs: [{ img: "/cover.jpg" }], lrcUrl: "/lyric.lrc" }] }
    }
    assert.equal(params.resourceId, songId)
    const comment = { commentId: "1", user: { nickName: "评论者" }, commentTime: "2026-01-02 08:00",
      commentInfo: "正文", replyComments: [{ user: { nickName: "回复者" }, targetUser: { nickName: "评论者" }, replyInfo: "回复" }] }
    return { code: "000000", data: { hotComments: [comment], comments: [comment] } }
  }
  http.text = async () => "[00:10.00]歌词"
  http.request = async (url, options) => {
    assert.match(url, /listenSong\.do$/)
    assert.equal(options.redirect, "manual")
    audioRequests++
    return { status: 302, headers: new Map([["location", "https://cdn.migu.cn/sample.mp3"]]) }
  }
  const music = await parse(migu)
  assert.equal(music.title, "曲目")
  assert.equal(music.audioContents[0].duration, 239)
  assert.equal(music.imageContents[0].needSend, false)
  assert.equal(music.comments.length, 1)
  assert.equal(music.comments[0].replies[0].parentAuthor.name, "评论者")
  assert.equal(audioRequests, 0)
  assert.equal(await migu.parser.resolveAudio("id", "fixture"), "https://cdn.migu.cn/sample.mp3")
  console.log("PASS Migu preserves share IDs, metadata, comments and lazy audio")
  Object.assign(http, originalHttp)

  const weibo = matchUrl("https://m.weibo.cn/status/123").parser
  const pic = id => ({ pic_id: id, original: { url: image + id + ".jpg" } })
  const mixed = weibo.collectStatus({ idstr: "1", user: { idstr: "2" }, text_raw: "正文",
    pic_infos: { unrelated: pic("ignored") }, mix_media_info: { items: [
      { type: "pic", data: pic("first") },
      { type: "video", id: "vid", data: { media_info: { stream_url_hd: image + ".mp4" } } },
      { type: "pic", data: { ...pic("last"), video: image + "-live.mp4" } },
    ] } })
  assert.deepEqual(mixed.allMedia.map(item => item.constructor.name), ["ImageContent", "VideoContent", "LivePhotoContent"])
  assert.equal(mixed.videoContents[0].pathTask.cacheKey, "weibo:vid")
  console.log("PASS mixed Weibo media retains order without duplicates")

  const edge = "https://test.mcdn.bilivideo.cn/video.m4s"
  const stable = "https://clean.bilivideo.com/video.m4s"
  assert.deepEqual(sanitizeBiliStreamUrls({ url: edge, backupUrl: [stable] }, { region: "default" }), [stable])
  assert.deepEqual(sanitizeBiliStreamUrls({ url: edge }, { region: "default" }), [edge])
  assert.equal(sanitizeBiliStreamUrls({ url: edge, backupUrl: [stable] }, { region: "default", domain: "custom.bilivideo.com" })[0],
    "https://custom.bilivideo.com/video.m4s")
  assert.equal(matchUrl("https://m.bilibili.com/video/BV1xx411c7mD/?share_medium=android&p=3")?.params.p, "3")
  assert.equal(matchUrl("https://space.bilibili.com/42/favlist?ftype=create&fid=16")?.params.fid, "16")
  console.log("PASS Bilibili app links and cleanup-only CDN mode")

  let starts = 0
  class DisabledParser extends BaseParser {
    static platform = { name: "migu", displayName: "禁用测试" }
    static handlers = [{ keyword: "disabled.example.invalid", method: "parse" }]
    constructor() { super(); starts++ }
  }
  registerParser(DisabledParser)
  config.parser_disabled_platforms = ["migu", "miyoushe"]
  assert.equal(matchUrl(miguUrl), null)
  assert.equal(getParser(DisabledParser), undefined)
  assert.equal(starts, 0)
  http.request = async () => { throw new Error("disabled sticker fetch") }
  await refreshMiyousheStickers()
  config.parser_disabled_platforms = []
  assert(getParser(DisabledParser))
  assert.equal(starts, 1)
  Object.assign(http, originalHttp)
  const stickerUrl = "https://bbs-static.miyoushe.com/emote.png"
  assert.deepEqual([...parseMiyousheStickerSets({ retcode: 0, data: { list: [
    { list: [{ name: "表情", icon: stickerUrl }, { name: "非法", icon: image }] },
  ] } })], [["表情", stickerUrl]])
  assert.equal(parseMiyousheStickerSets({ retcode: 2 }).size, 0)
  assert.equal(miyousheSticker("constructor"), null)
  console.log("PASS disabled parsers and validated sticker catalogs")

  for (const style of ["system", "twitter", "google"]) {
    const fonts = new Map()
    const html = await applyEmojiFont("<main>A &amp; B 🎉 <svg><text>🎉</text></svg></main>", style, fonts)
    assert.match(html, /A &amp; B <span class="parser-emoji">🎉<\/span>/)
    assert.match(html, /<text>🎉<\/text>/)
    assert.equal(fonts.size, 1)
    assert.equal([...fonts.values()][0].subarray(0, 4).toString(), "wOF2")
  }
  console.log("PASS bundled emoji fonts preserve HTML text and SVG")

  const replies = []
  const event = { reply: async content => replies.push(content) }
  const result = weibo.result({ content: ["正文"], title: "标题", url: "https://example.invalid/" })
  config.parser_render_type = "common"
  config.parser_lazy_download = false
  config.parser_send_components = ["content", "url"]
  config.parser_forward_components = ["card"]
  let pageRequests = 0
  browserManager.withPage = async () => { pageRequests++; throw Error("synthetic browser failure") }
  await renderAndSend(event, result)
  assert.equal(pageRequests, 0)
  assert.equal(replies.flat().filter(value => String(value).includes("正文")).length, 1)
  assert(replies.flat().some(value => String(value).includes("https://example.invalid/")))
  config.parser_send_components = []
  replies.length = 0
  await renderAndSend(event, result)
  assert.equal(replies.length, 0)
  config.parser_lazy_download = true
  await renderAndSend(event, result, { sendContents: false })
  assert.equal(pageRequests, 1)
  assert.equal(replies.length, 1)
  console.log("PASS card-off delivery skips rendering; lazy mode still sends a summary")
} finally {
  Object.assign(config, snapshot)
  Object.assign(http, originalHttp)
  browserManager.withPage = originalWithPage
}
