import fs from "node:fs/promises"
import { createHash } from "node:crypto"
import { createRequire } from "node:module"
import * as cheerio from "cheerio"
import emojiRegex from "emoji-regex"

const require = createRequire(import.meta.url)
const FONT_FILES = {
  twitter: "twemoji-colr-font/twemoji.woff2",
  google: "@fontsource/noto-color-emoji/files/noto-color-emoji-emoji-400-normal.woff2",
}
const SYSTEM_FONTS = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla"'
const fonts = new Map()
const SKIPPED_TAGS = new Set(["script", "style", "svg", "math", "textarea", "title"])
export const EMOJI_FONT_ORIGIN = "https://parser-font.invalid"

export function usesEmojiFont(style) {
  return style === "system" || Object.prototype.hasOwnProperty.call(FONT_FILES, style)
}

function fontSource(provider) {
  if (!fonts.has(provider)) {
    const pending = Promise.resolve().then(async () => {
      const data = await fs.readFile(require.resolve(FONT_FILES[provider]))
      const hash = createHash("sha256").update(data).digest("hex")
      return { data, url: `${EMOJI_FONT_ORIGIN}/${provider}-${hash}.woff2` }
    }).catch(() => { fonts.delete(provider); return null })
    fonts.set(provider, pending)
  }
  return fonts.get(provider)
}

export function warmupEmojiFont(style) {
  if (usesEmojiFont(style)) return fontSource(style === "system" ? "twitter" : style)
}

export async function applyEmojiFont(html, style, resources = new Map()) {
  if (!usesEmojiFont(style) || !emojiRegex().test(html)) return html
  const $ = cheerio.load(html)
  let hasEmoji = false
  const pending = [$("body").get(0)]
  while (pending.length) {
    const node = pending.pop()
    if (!node || SKIPPED_TAGS.has(node.name)) continue
    if (node.type !== "text") {
      for (const child of node.children || []) pending.push(child)
      continue
    }
    const parts = []
    let offset = 0
    for (const match of node.data.matchAll(emojiRegex())) {
      if (match[0].includes("\uFE0E") || node.data[match.index + match[0].length] === "\uFE0E") continue
      parts.push($("<span>").text(node.data.slice(offset, match.index)).html())
      parts.push($("<span>").append($("<span>").addClass("parser-emoji").text(match[0])).html())
      offset = match.index + match[0].length
    }
    if (!offset) continue
    hasEmoji = true
    parts.push($("<span>").text(node.data.slice(offset)).html())
    $(node).replaceWith(parts.join(""))
  }
  if (!hasEmoji) return html
  const source = await fontSource(style === "system" ? "twitter" : style)
  if (source) resources.set(source.url, source.data)
  const localFont = source ? 'ParserEmoji,' : ""
  const families = style === "system" ? SYSTEM_FONTS + (source ? ",ParserEmoji" : "") : localFont + SYSTEM_FONTS
  const fontFace = source ? `@font-face{font-family:ParserEmoji;src:url("${source.url}") format("woff2");font-weight:400}` : ""
  $("head").append($("<style>").attr("data-parser-emoji", style).text(
    fontFace + `.parser-emoji{font-family:${families},sans-serif!important;font-weight:400!important;font-style:normal!important}`,
  ))
  return $.html()
}
