// Douyin uses both wrapped codes and two-part codes in copied share text.
const WRAPPERS = ["%%", "ππ", "ΞΞ", "ωω", "ΔΔ", "▽▽", "$$", "ΨΨ", "ÀÀ", "αα", "ΦΦ",
  "ÊÊ", "ㄍㄍ", "##", "ÑÑ", "฿฿", "ΣΣ", "ÄÄ", "ŠŠ", "ββ", "#", "￠￠", "ΘΘ",
  "ηη", "︽︽", "∏∏", "※※", "➝➝", "ǚǚ", "бб", "жж", "ˇˇ", "êê", "йй", "¥¥", "^^"]
const SHARE_SYMBOLS = "€ЗЛЖ¿¶†‡←♠♣♥↑◊↔∞≠∫→▣▤▦▩▧▨◘◙◈◐◑◎⊙ﻬஐ▶ణゅღ๑۩۞❈✲➹◕✿☽☾❥♡★♧➳➴➵❁ஓ☜☞✡♦♟■▓∏☃☇☈☊☋☍☑☒✉✎✐✰❦❧➽♝♈₪௫✪✣✤✥✦✧〆〾"
const SINGLE_WRAPPERS = "ωÊΨΘπㄍΦÑŠ▽ÄΔ￠ηЭЮЯдёζξǐ爱哈喽嗨嗯好么哒吗我︽∏※➝ǚбжˇêй¥"
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const wrapped = WRAPPERS.map(marker => {
  const escaped = escapeRegex(marker)
  return `${escaped}(?<wrapped>[0-9A-Za-z]{11,16})${escaped}`
})
const circled = "\\u24B6-\\u24E9"
const splitMarker = `[${SHARE_SYMBOLS}${circled}]{1,2}`

export const DOUYIN_CODE_PATTERNS = [
  ...wrapped.map(pattern => new RegExp(pattern)),
  new RegExp(`[${SINGLE_WRAPPERS}](?<wrapped>[0-9A-Za-z]{11,16})[${SINGLE_WRAPPERS}]`),
  new RegExp(`${splitMarker}(?<first>[0-9A-Za-z]{4})${splitMarker}(?<last>[0-9A-Za-z]{7})${splitMarker}`),
  /\bactivity_(?<wrapped>[0-9A-Za-z]{11})(?![0-9A-Za-z])/,
]

export function douyinShareCode(match) {
  const { wrapped, first, last } = match.groups || {}
  return wrapped || (first && last ? first + last : null)
}
