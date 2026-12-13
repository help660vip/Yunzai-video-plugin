import { config } from "../core/config.js"
import { cacheLifecycle } from "../core/cache-lifecycle.js"
import { imageSegment } from "../core/sender.js"
import { platformDisplayNames } from "../core/registry.js"
import { browserManager } from "./browser-manager.js"
import { captureDocument, cardFont, themeName } from "./card.js"
import { escapeThemeHtml as escape, renderThemeTemplate, resolveTheme } from "./theme.js"

function combined(items) {
  return items.reduce((sum, item) => ({
    total: sum.total + item.total, success: sum.success + item.success, failure: sum.failure + item.failure,
  }), { total: 0, success: 0, failure: 0 })
}

function rate(count) {
  return count.total ? Number((100 * count.success / count.total).toFixed(1)) : null
}

function ranking(rows, names, limit) {
  const first = rows.slice(0, limit).map(([id, count]) => ({ id, name: names[id] || id, ...count, rate: rate(count) }))
  if (rows.length > limit) {
    const rest = combined(rows.slice(limit).map(([, count]) => count))
    first.push({ id: null, name: `其他 ${rows.length - limit} 项`, ...rest, rate: rate(rest) })
  }
  return first
}

export function buildStatsData(summary, themeId = "default") {
  const bucketDays = Math.ceil(summary.days / 31)
  const bars = []
  for (let i = 0; i < summary.daily.length; i += bucketDays) {
    const chunk = summary.daily.slice(i, i + bucketDays)
    bars.push({ start: chunk[0][0], end: chunk[chunk.length - 1][0], ...combined(chunk.map(([, count]) => count)) })
  }
  const peak = summary.daily.reduce((best, entry) => entry[1].total > best[1].total ? entry : best)
  const global = summary.target == null
  return { schema_version: 1, theme: themeName() === "day" ? "light" : "dark", theme_id: themeId,
    meta: { bot_name: "Yunzai", width: 752, rendering_time: new Date().toLocaleString() },
    stats: { title: "解析统计", scope: { global, target: summary.target, label: global ? "全部会话" : "当前会话" },
      days: summary.days, since: summary.since, until: summary.until, total: { ...summary.total, rate: rate(summary.total) },
      average: Number((summary.total.total / summary.days).toFixed(1)), peak: peak[1].total ? { date: peak[0], total: peak[1].total } : null,
      chart: { bars, bucket_days: bucketDays }, hourly: summary.hourly.map((count, hour) => ({ hour, ...count })),
      platforms: ranking(summary.platforms, platformDisplayNames(), 12),
      targets: global ? ranking(summary.targets, {}, config.parser_stats_top_targets) : [] },
  }
}

function chart(rows) {
  const max = Math.max(1, ...rows.map(row => row.total))
  return '<div class="chart">' + rows.map(row => `<div class="bar"><i style="height:${row.failure / max * 100}%"></i><b style="height:${row.success / max * 100}%"></b></div>`).join("") + '</div>'
}

function table(title, rows) {
  if (!rows.length) return ""
  return `<h2>${title}</h2><table><thead><tr><th></th><td>次数</td><td>成功</td><td>失败</td></tr></thead><tbody>` +
    rows.map(row => `<tr><th>${escape(row.name)}</th><td>${row.total}</td><td>${row.success}</td><td>${row.failure}</td></tr>`).join("") + '</tbody></table>'
}

export function statsText({ stats }) {
  const lines = [stats.scope.label + "解析统计", stats.since + " 至 " + stats.until,
    `共 ${stats.total.total} 次，成功 ${stats.total.success} 次，失败 ${stats.total.failure} 次`]
  if (stats.total.rate != null) lines.push(`成功率 ${stats.total.rate}% · 日均 ${stats.average} 次`)
  for (const [title, rows] of [["平台", stats.platforms], ["会话", stats.targets]]) {
    if (rows.length) lines.push(title + "排行", ...rows.map(row => `${row.name}　${row.total} 次`))
  }
  return lines.join("\n")
}

export function statsHtml({ stats, theme }) {
  const { total, chart: trend } = stats
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;font:18px ParserStats,"Microsoft YaHei","Noto Sans CJK SC",sans-serif;color:#24394a}
  main{width:752px;padding:34px;background:#f9fafb;border-radius:18px}.dark{color:#e4ebf0;background:#172333}
  h1{font-size:32px;margin:0}h2{font-size:19px;margin:24px 0 8px}.details,small{opacity:.75}
  .total{font-size:44px;margin:24px 0 3px}.chart{height:90px;display:flex;gap:3px;border-bottom:1px solid #94a3ab}
  .bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end}.bar b,.success:before{background:#26847b}.bar i,.failure:before{background:#d68f57}
  .success:before,.failure:before{content:"";display:inline-block;width:.65em;height:.65em;border-radius:2px;margin-right:.3em}
  .axis{display:flex;justify-content:space-between;font-size:14px}table{width:100%;border-collapse:collapse}
  th,td{padding:5px 0;border-bottom:1px solid #94a3ab55;text-align:right}th{text-align:left;overflow-wrap:anywhere}td{width:15%}
  </style></head><body><main class="${theme}"><h1>${stats.title}</h1><p class="details">${stats.scope.label} · ${stats.since} 至 ${stats.until}</p>
  <div class="total">${total.total} 次</div><small><span class="success">成功 ${total.success}</span> · <span class="failure">失败 ${total.failure}</span> · 成功率 ${total.rate == null ? "—" : total.rate + "%"} · 日均 ${stats.average}</small>
  <h2>解析趋势</h2>${chart(trend.bars)}<div class="axis"><span>${stats.since}</span><span>每柱 ${trend.bucket_days} 天</span><span>${stats.until}</span></div>
  <h2>时段分布</h2>${chart(stats.hourly)}<div class="axis"><span>0 时</span><span>12 时</span><span>23 时</span></div>
  ${table("平台排行", stats.platforms)}${table("会话排行", stats.targets)}</main></body></html>`
}

export async function sendStats(e, summary) {
  const selectedTheme = await resolveTheme("stats", { namedOnly: true })
  const data = buildStatsData(summary, selectedTheme.id)
  let file
  try {
    let html = selectedTheme.template ? renderThemeTemplate(selectedTheme.template, data) : statsHtml(data)
    const base = selectedTheme.baseUrl ? `<base href="${escape(selectedTheme.baseUrl)}">` : ""
    const font = selectedTheme.template ? "" : `@font-face{font-family:ParserStats;src:url("${await cardFont()}")}`
    const head = base + "<style>" + font + selectedTheme.css.replace(/<\/style/gi, "<\\/style") + "</style>"
    html = /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, tag => tag + head) : head + html
    file = await captureDocument(html, { selectedTheme, renderingTime: data.meta.rendering_time, format: config.parser_render_format, event: e })
  } catch (error) {
    browserManager.reportFailure(error)
    return e.reply(statsText(data))
  }
  return cacheLifecycle.withActive([file], async () => e.reply(await imageSegment(file)))
}
