import { sendComponent, forwardComponent } from "../core/components.js"
import { prepareResultMedia } from "../core/media-preprocess.js"
import { imageSegment, markMediaRole, renderContents, sendForward } from "../core/sender.js"
import { config } from "../core/config.js"
import { cacheLifecycle } from "../core/cache-lifecycle.js"
import { GraphicContent, StickerContent, LinkContent, QuoteContent, PollContent } from "../core/model.js"
import { log } from "../core/logger.js"
import { browserManager } from "./browser-manager.js"
import { renderCard } from "./card.js"

function plainContent(items) {
  const output = []
  for (const item of items || []) {
    if (typeof item === "string") output.push(item)
    else if (item instanceof GraphicContent && item.alt) output.push(item.alt)
    else if (item instanceof StickerContent && item.description) output.push(item.description)
    else if (item instanceof LinkContent) {
      output.push([item.siteName, item.title, item.description, item.url].filter(Boolean).join(" · "))
    } else if (item instanceof QuoteContent) {
      output.push([item.title, item.text, item.url].filter(Boolean).join("\n"))
    } else if (item instanceof PollContent) {
      const choices = item.options.map(option => option.text + " " + option.votes + "票").join(" / ")
      const status = [item.closed ? "已结束" : "进行中", item.multiple && "多选", item.totalVoters != null && `${item.totalVoters} 人参与`, item.totalVotes != null && item.totalVotes !== item.totalVoters && `${item.totalVotes} 票`, item.closeAt && `截止 ${item.closeAt}`].filter(Boolean).join(" · ")
      output.push((item.title || "投票") + ": " + choices + (status ? "\n" + status : ""))
    }
  }
  return output
}

async function defaultMessages(result, { includeBody = true, includeCover = true } = {}) {
  const texts = []
  if (includeBody && sendComponent("content")) {
    const orderedText = result.content.length ? plainContent(result.content) : []
    const body = orderedText.length ? orderedText : [result.text]
    texts.push(result.header, ...body, result.aiSummary, result.extraInfo)
  } else if (sendComponent("card")) texts.push(result.header || result.title || result.platform.displayName)
  if (sendComponent("url")) texts.push(result.displayUrl, result.repostDisplayUrl)
  if (sendComponent("embed") && result.embedUrl) texts.push("播放: " + result.embedUrl)
  const filtered = texts.filter(Boolean)
  const messages = filtered.map((text, index) =>
    index < filtered.length - 1 ? `${text}\n` : text,
  )
  if (includeCover && sendComponent("cover") && result.video?.cover && !result.video.cover.requiresMedia) {
    const cover = await result.video.cover.safeGet()
    if (cover) messages.splice(1, 0, await imageSegment(cover))
  }
  return messages
}

export async function renderAndSend(e, result, options = {}) {
  prepareResultMedia(result)
  let type = config.parser_render_type
  if (type === "htmlkit") {
    log.warn("[parser] htmlkit 渲染器尚未实现，已回退到 common")
    type = "common"
  }
  let message, card = null
  const wantsCard = sendComponent("card")
  if (!wantsCard) message = await defaultMessages(result, {
    includeBody: options.sendContents === false, includeCover: options.sendContents === false,
  })
  else if (type === "default") message = await defaultMessages(result)
  else {
    try {
      // The configured format is always delivered as an image message. JPEG is
      // the compatibility-first default for QQ/OneBot adapters.
      card = await renderCard(result, type, { event: e, format: config.parser_render_format })
      const cardSegment = await imageSegment(card)
      message = [markMediaRole(cardSegment, "summary")]
      if (sendComponent("url")) {
        const urls = [result.displayUrl, result.repostDisplayUrl].filter(Boolean)
        if (urls.length) message.push(urls.join("\n"))
      }
      if (sendComponent("embed") && result.embedUrl) message.push("播放: " + result.embedUrl)
    } catch (error) {
      browserManager.reportFailure(error)
      message = await defaultMessages(result)
    }
  }
  await cacheLifecycle.withActive(card ? [card] : [], async () => {
    if (forwardComponent("card") && options.sendContents !== false) {
      await renderContents(e, result, { summaryNode: message })
      return
    }
    const total = message.filter(item => typeof item === "string").join("").length
    if (message.length) {
      if (total > config.parser_forward_text_threshold) await sendForward(e, message, result)
      else await e.reply(message)
    }
    if (options.sendContents !== false) await renderContents(e, result, { withoutCard: !wantsCard })
  })
}
