import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { ParseStats, parseStats } from "../lib/core/parse-stats.js"
import { BaseParser, closeParsers, registerParser, startParsers } from "../lib/core/registry.js"
import { config } from "../lib/core/config.js"
import { buildStatsData, statsHtml, statsText } from "../lib/render/stats.js"
import { handleParserEvent } from "../lib/core/engine.js"
import { renderMusicCard } from "../lib/render/music.js"

const directory = await fs.mkdtemp(path.join(os.tmpdir(), "yunzai-counts-"))
const original = { ...config }
const record = parseStats.record
try {
  const now = new Date(2026, 2, 9, 12)
  const store = new ParseStats(directory)
  const yesterday = new Date(2026, 2, 8, 23, 59)
  const earlier = new Date(2026, 1, 26, 10)
  await Promise.all([
    store.record("demo", "group-a", true, yesterday), store.record("demo", "group-a", false, now),
    store.record("other", "<group-b>", true, now), store.record("other", "old", false, earlier),
  ])
  const reopened = new ParseStats(directory)
  const local = await reopened.query(2, "group-a", now)
  assert.deepEqual(local.total, { total: 2, success: 1, failure: 1 })
  assert.equal(local.hourly[23].success, 1)
  assert.deepEqual(local.daily.map(([, day]) => day.total), [1, 1])
  assert.equal(buildStatsData(local).stats.targets.length, 0)
  const all = buildStatsData(await reopened.query(7, null, now))
  assert.equal(all.stats.total.total, 3)
  assert.equal(all.stats.chart.bars.length, 7)
  assert.equal(all.stats.hourly.length, 24)
  assert.ok(statsHtml(all).includes("&lt;group-b&gt;"))
  assert.ok(statsText(all).includes("失败 1 次"))
  assert.ok(buildStatsData(await reopened.query(365, null, now)).stats.chart.bars.length <= 31)
  assert.equal((await reopened.query(1, "absent", now)).total.total, 0)

  const hooks = []
  class Example extends BaseParser {
    static platform = { name: "demo", displayName: "示例" }
    static handlers = [{ keyword: "stats-fixture", pattern: /stats-fixture-(\w+)/, method: "parse" }]
    async onStartup() { hooks.push("open") }
    async onClose() { hooks.push("close") }
    async parse(match) {
      if (match[1] === "fail") throw new Error("parse failed")
      return this.result({ contentId: "one", title: "示例", text: "示例文本" })
    }
  }
  registerParser(Example)
  config.parser_disabled_platforms = ["demo"]
  await startParsers()
  config.parser_disabled_platforms = []
  await Promise.all([startParsers(), startParsers()])
  assert.deepEqual(hooks, ["open"])
  const records = []
  parseStats.record = async (...args) => { records.push(args) }
  Object.assign(config, { parser_render_type: "default", parser_dedup_enabled: true, parser_dedup_window_seconds: 30,
    parser_group_blacklist_enabled: true, parser_dedup_platforms: null, parser_blacklist_users: [], parser_lazy_download: false })
  const event = { group_id: "fixture-group", self_id: "bot", user_id: "member", msg: "stats-fixture-first", reply: async () => {} }
  await handleParserEvent(event)
  await handleParserEvent({ ...event, msg: "stats-fixture-alias" })
  await assert.rejects(handleParserEvent({ ...event, msg: "stats-fixture-fail" }), /parse failed/)
  await assert.rejects(handleParserEvent({ ...event, group_id: "second", reply: async () => { throw new Error("send failed") } }), /send failed/)
  assert.deepEqual(records.map(row => row[2]), [true, false, true])
  await closeParsers()
  assert.deepEqual(hooks, ["open", "close"])

  globalThis.plugin = class { constructor(options) { Object.assign(this, options) } }
  const { ParserCommandPlugin } = await import("../index.js")
  const command = new ParserCommandPlugin()
  command.e = { ...event, isGroup: true, atBot: true, sender: { role: "member" } }
  assert.equal(await command.sessionStats(), false)
  assert.equal(await command.globalStats(), false)
  assert.equal(await command.qqMusicLogin(), false)
  const calls = []
  command.showStats = target => calls.push(target)
  command.e.sender.role = "admin"
  await command.sessionStats()
  assert.ok(calls[0].endsWith(":group:fixture-group"))
  command.e.isMaster = true
  await command.globalStats()
  assert.equal(calls[1], null)
  command.stopConfigWatch()

  const lyrics = Array.from({ length: 12 }, (_, i) => `第${i + 1}行`).join("\n")
  const card = renderMusicCard({ post: { content: [{ type: "text", text: lyrics }], platform: {} }, meta: {} })
  assert.ok(card.includes("第12行"))
  console.log("✓ 统计持久化、会话权限、成功口径、去重、生命周期与完整歌词")
} finally {
  delete globalThis.plugin
  Object.assign(config, original)
  parseStats.record = record
  await fs.rm(directory, { recursive: true, force: true })
}
