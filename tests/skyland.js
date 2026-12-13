import assert from "node:assert/strict"
import { createHash, createHmac } from "node:crypto"
import { config } from "../lib/core/config.js"
import { IgnoreError } from "../lib/core/errors.js"
import { http } from "../lib/core/http.js"
import { GraphicContent, ImageContent, StickerContent, VideoContent } from "../lib/core/model.js"
import { matchUrl, registerParser } from "../lib/core/registry.js"
import { renderContents } from "../lib/core/sender.js"
import { SkylandParser } from "../lib/parsers/skyland.js"

const url = "https://www.skland.com/article?id=123"
const asset = "https://media.example.invalid/"
const inline = text => ({ kind: "text", text: { text } })
const img = { id: "i", url: asset + "a.jpg", description: "图注" }
const video = {
  id: "v", cover: { url: asset + "cover.jpg" },
  infos: [{ url: asset + "high.m3u8", duration: "2500" }, { url: asset + "low.m3u8" }],
}
const article = {
  item: {
    id: "123", title: "测试文章", firstIpLocation: "上海", createdAtTs: "100", publishedAtTs: "200",
    caption: [inline("摘要")], imageList: [img, { id: "j", url: asset + "b.jpg" }, { url: "file:///tmp/invalid" }], videoList: [video],
    document: {
      blockIds: ["p", "a", "b"],
      blockMap: {
        a: { kind: "image", image: img },
        b: { kind: "video", video },
        p: { kind: "text", text: { inlineElements: [
          inline("段落[\u200b赞\u200b]"), { kind: "pronunciation", pronunciation: { content: "注音" } },
          { kind: "link", link: { text: "说明", link: asset } }, { kind: "at", at: { text: "甲" } },
          { kind: "sticker", sticker: { id: "set__表情", text: "表情" } },
        ] } },
      },
    },
  },
  user: { nickname: "作者", id: "7", profile: "简介", avatar: asset + "author.jpg" },
  itemRts: { liked: "4", collected: "3", reposted: "2", commented: "1" }, tags: [{ name: "话题" }],
}
const rows = [{
  meta: {
    user: { id: "8", nickname: "评论者", latestIpLocation: "北京" }, commentRts: { liked: "5" },
    comment: {
      createdAtTs: 300, textSlice: [{ id: "text", c: "评论" }, { id: "label", c: "官网" }],
      linkSlice: [{ id: "url", c: asset }], atSlice: [{ id: "at", c: "乙" }],
      format: JSON.stringify({ data: [
        { type: "paragraph", contents: [{ type: "text", contentId: "text" }, { type: "mention", contentId: "at" }] },
        { type: "paragraph", contents: [{ type: "link", contentId: "label", linkId: "url" }] },
      ] }),
      imageListSlice: [{ id: "attach", url: asset + "reply.jpg" }],
    },
  },
  subMetas: [{
    user: { id: "9" }, comment: { format: "{", parentUserId: "8", caption: [{ type: "sticker", id: "set__贴纸" }] },
  }],
}]

registerParser(SkylandParser)
const route = matchUrl("文章 " + url + "&from=share")
assert.equal(route.parser.platform.name, "skyland")
assert.equal(matchUrl("https://www.skland.com/article?id=abc"), null)
const parse = () => route.parser[route.method](route.match, route)
const originalJson = http.json
const originalConfig = { ...config }
let calls = []
let mode = "rich"
try {
  config.parser_max_comments = 25
  http.json = async (address, options = {}) => {
    const target = new URL(address)
    calls.push(target.pathname)
    assert.equal(target.origin, "https://zonai.skland.com")
    if (target.pathname === "/web/v1/auth/refresh") return { data: { token: "fixture" } }
    const { timestamp, sign, ...headers } = options.headers
    assert.deepEqual(headers, { platform: "3", dId: "", vName: "1.0.0" })
    const raw = target.pathname + target.search.slice(1) + timestamp +
      JSON.stringify({ platform: "3", timestamp, dId: "", vName: "1.0.0" })
    const hmac = createHmac("sha256", "fixture").update(raw).digest("hex")
    assert.equal(sign, createHash("md5").update(hmac).digest("hex"))
    if (target.pathname === "/web/v2/item") {
      assert.equal(target.search, "?id=123")
      if (mode === "missing") return { code: 1001 }
      if (mode === "caption") return { code: 0, data: { item: { id: "123", caption: [inline("摘要")] } } }
      return { code: 0, data: article }
    }
    assert.equal(target.pathname, "/web/v1/comment/list-by-topic")
    assert.equal(target.searchParams.get("pageSize"), "20")
    assert.equal(target.searchParams.get("parentId"), "123")
    return { code: 0, data: { list: rows } }
  }
  const rich = await parse()
  assert.equal(rich.url, url)
  assert.equal(rich.contentId, "123")
  assert.equal(rich.title, "测试文章 #话题")
  assert.equal(rich.timestamp, 200)
  assert.equal(rich.author.location, "上海")
  assert.equal(rich.stats.likeCount, "4")
  assert.deepEqual(rich.content.map(part => typeof part === "string" ? part : part.constructor), [
    "段落", StickerContent, "注音说明 " + asset + "@甲", StickerContent, GraphicContent, VideoContent, ImageContent,
  ])
  assert.equal(rich.content[1].size, "small")
  assert.equal(decodeURI(rich.content[1].pathTask.url), "https://sticker.sokoko.org/assets/skyland/赞")
  assert.equal(rich.content[3].description, "[表情]")
  assert.equal(rich.content[4].alt, "图注")
  assert.equal(rich.videoContents[0].duration, 2.5)
  assert.equal(rich.videoContents[0].pathTask.url, asset + "high.m3u8")
  assert.equal(rich.videoContents[0].pathTask.promise, null)
  const downloads = []
  route.parser.downloader = { downloadM3u8: async (stream, options) => {
    downloads.push(stream)
    assert.equal(options.cacheKey, "skyland:video:v")
    if (stream.endsWith("high.m3u8")) throw new Error("expired rendition")
    return "sample.mp4"
  } }
  assert.equal(await rich.videoContents[0].pathTask.get(), "sample.mp4")
  assert.deepEqual(downloads, [asset + "high.m3u8", asset + "low.m3u8"])
  const restricted = await parse()
  let attempted = 0
  route.parser.downloader = { downloadM3u8: async () => { attempted++; throw new IgnoreError("媒体文件过大") } }
  await assert.rejects(restricted.videoContents[0].pathTask.get(), IgnoreError)
  assert.equal(attempted, 1)
  const [comment] = rich.comments
  assert.equal(comment.content[0], "评论@乙\n官网 " + asset)
  assert(comment.content[1] instanceof ImageContent)
  assert.equal(comment.replies[0].content[0].description, "[贴纸]")
  assert.equal(comment.replies[0].parentAuthor, comment.author)
  assert.equal(comment.stats.likeCount, "5")
  calls = []
  mode = "caption"
  config.parser_max_comments = 0
  const caption = await parse()
  assert.deepEqual(caption.content, ["摘要"])
  assert.equal(caption.author.name, "森空岛用户")
  assert.deepEqual(calls, ["/web/v1/auth/refresh", "/web/v2/item"])
  const replies = []
  config.parser_send_components = ["content"]
  config.parser_forward_components = []
  const label = rich.content[1]
  await renderContents({ reply: async message => replies.push(message) },
    route.parser.result({ content: ["前", label, "后", label] }), { withoutCard: true })
  assert.deepEqual(replies.flat(), ["前[赞]后[赞]"])
  assert.equal(label.pathTask.promise, null)
  mode = "missing"
  await assert.rejects(parse(), /森空岛内容暂不可访问/)
  console.log("PASS 森空岛访客请求、文档顺序、媒体去重、贴纸、评论和楼中楼")
} finally {
  http.json = originalJson
  Object.assign(config, originalConfig)
}
