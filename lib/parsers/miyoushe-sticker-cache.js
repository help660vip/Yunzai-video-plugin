import fs from "node:fs/promises"
import path from "node:path"
import { config } from "../core/config.js"
import { http } from "../core/http.js"
import { dataDir } from "../core/paths.js"
import { MIYOUSHE_STICKERS } from "./miyoushe-stickers.js"

const cachePath = path.join(dataDir, "miyoushe_sticker.json")
const MAX_BYTES = 2 * 1024 * 1024
const DAY = 86400000
let stickers = new Map()
let pending
let nextCheck = 0

function validStickerUrl(value) {
  if (typeof value !== "string") return false
  try {
    const url = new URL(value)
    return url.protocol === "https:" && !url.username && !url.password &&
      /(^|\.)(miyoushe\.com|mihoyo\.com|hoyolab\.com)$/i.test(url.hostname)
  } catch { return false }
}

function validEntries(entries) {
  return new Map(entries.filter(([name, url]) => typeof name === "string" && name.length > 0 &&
    name.length <= 128 && validStickerUrl(url)))
}

export function parseMiyousheStickerSets(payload) {
  const sets = payload?.data?.list
  if (Number(payload?.retcode ?? 0) !== 0 || !Array.isArray(sets)) return new Map()
  return validEntries(sets.flatMap(set => Array.isArray(set?.list)
    ? set.list.map(item => [item?.name, item?.icon]) : []))
}

export function miyousheSticker(name) {
  return stickers.get(name) || (Object.prototype.hasOwnProperty.call(MIYOUSHE_STICKERS, name)
    ? MIYOUSHE_STICKERS[name] : null)
}

export function refreshMiyousheStickers() {
  if (config.parser_disabled_platforms.includes("miyoushe")) return Promise.resolve()
  if (pending) return pending
  if (Date.now() < nextCheck) return Promise.resolve()
  pending = refresh().finally(() => { pending = null })
  return pending
}

async function refresh() {
  nextCheck = Date.now() + 3600000
  try {
    const stat = await fs.stat(cachePath)
    if (stat.size > MAX_BYTES) throw new Error("Sticker cache exceeds limit")
    const data = JSON.parse(await fs.readFile(cachePath, "utf8"))
    const cached = validEntries(Object.entries(data))
    if (cached.size) {
      stickers = cached
      if (Date.now() < stat.mtimeMs + DAY) {
        nextCheck = stat.mtimeMs + DAY
        return
      }
    }
  } catch { /* The bundled map is usable on first launch or with a broken cache. */ }
  const temporary = cachePath + "." + process.pid + ".tmp"
  try {
    const response = await http.request("https://bbs-api-static.miyoushe.com/misc/api/emoticon_set", {
      timeout: 5000,
    })
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > MAX_BYTES) throw new Error("Sticker response exceeds limit")
      chunks.push(chunk)
    }
    const updated = parseMiyousheStickerSets(JSON.parse(Buffer.concat(chunks).toString("utf8")))
    if (!updated.size) return
    stickers = updated
    nextCheck = Date.now() + DAY
    await fs.writeFile(temporary, JSON.stringify(Object.fromEntries(updated)), "utf8")
    await fs.rename(temporary, cachePath)
  } catch { /* Keep the last good map and retry after the cooldown. */ }
  finally { await fs.unlink(temporary).catch(() => {}) }
}
