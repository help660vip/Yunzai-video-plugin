import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"
import { dataDir } from "./paths.js"

const dayKey = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0")].join("-")
const utcKey = date => new Date(date).toISOString().slice(0, 10)
const counts = () => ({ total: 0, success: 0, failure: 0 })

function increment(count, success) {
  count.total++
  count[success ? "success" : "failure"]++
}

function tally(map, key, success) {
  if (!map.has(key)) map.set(key, counts())
  increment(map.get(key), success)
}

function ranked(map) {
  return [...map].sort(([a, x], [b, y]) => y.total - x.total || a.localeCompare(b))
}

// Append one small record per accepted parse. UTC day files allow bounded range
// reads without a native database dependency on older Yunzai installations.
export class ParseStats {
  constructor(directory = path.join(dataDir, "stats")) {
    this.directory = directory
    this.writes = Promise.resolve()
  }

  record(platform, target, success, at = Date.now()) {
    const row = [Number(at), String(platform), String(target || ""), Boolean(success)]
    const file = path.join(this.directory, utcKey(at) + ".jsonl")
    const pending = this.writes.then(async () => {
      await fs.promises.mkdir(this.directory, { recursive: true, mode: 0o700 })
      // A leading newline also isolates a truncated record after a power loss.
      await fs.promises.appendFile(file, "\n" + JSON.stringify(row) + "\n", { mode: 0o600 })
    })
    this.writes = pending.catch(() => {})
    return pending
  }

  async *records({ since, until, platform, target, limit = Infinity } = {}) {
    await this.writes
    if (limit <= 0) return
    let files
    try { files = await fs.promises.readdir(this.directory, { withFileTypes: true }) }
    catch (error) { if (error.code === "ENOENT") return; throw error }
    const first = since == null ? "" : utcKey(since)
    const last = until == null ? "9999" : utcKey(Number(until) - 1)
    let emitted = 0
    for (const file of files.filter(file => file.isFile()).map(file => file.name).sort()) {
      if (!/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(file) || file.slice(0, 10) < first || file.slice(0, 10) > last) continue
      const input = fs.createReadStream(path.join(this.directory, file), { encoding: "utf8" })
      const lines = readline.createInterface({ input, crlfDelay: Infinity })
      try {
        for await (const line of lines) {
          if (!line) continue
          let row
          try { row = JSON.parse(line) } catch { continue }
          if (!Array.isArray(row) || !Number.isFinite(row[0]) || typeof row[1] !== "string" ||
              typeof row[2] !== "string" || typeof row[3] !== "boolean") continue
          const [time, name, scope, success] = row
          if ((since != null && time < since) || (until != null && time >= until) ||
              (target != null && scope !== target) || (platform != null && name !== platform)) continue
          yield { time, platform: name, target: scope, success }
          if (++emitted >= limit) return
        }
      } finally {
        lines.close()
        input.destroy()
      }
    }
  }

  async query(days = 7, target = null, now = new Date()) {
    if (!Number.isSafeInteger(days) || days < 1 || days > 36600) throw new RangeError("统计天数超出范围")
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const start = new Date(end)
    start.setDate(start.getDate() - days)
    const daily = new Map(), platforms = new Map(), targets = new Map()
    for (const day = new Date(start); day < end; day.setDate(day.getDate() + 1)) daily.set(dayKey(day), counts())
    const hourly = Array.from({ length: 24 }, counts)
    const total = counts()
    for await (const record of this.records({ since: start, until: end, target })) {
      const moment = new Date(record.time)
      increment(total, record.success)
      increment(hourly[moment.getHours()], record.success)
      tally(daily, dayKey(moment), record.success)
      tally(platforms, record.platform, record.success)
      if (record.target) tally(targets, record.target, record.success)
    }
    return { days, since: dayKey(start), until: dayKey(now), target, total,
      daily: [...daily], hourly, platforms: ranked(platforms), targets: ranked(targets) }
  }
}

export const parseStats = new ParseStats()
