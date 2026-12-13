import {
  config,
  DEFAULT_CONFIG,
  PLATFORM_NAMES,
  saveConfig,
} from "./lib/core/config.js"

export const GUOBA_SECRET_MASK = "••••••••"

const SECRET_FIELDS = new Set([
  "parser_bili_ck",
  "parser_bili_access_key",
  "parser_x_ck",
  "parser_ytb_ck",
  "parser_xhs_ck",
  "parser_zhihu_ck",
  "parser_linuxdo_ck",
  "parser_proxy",
])

const platformOptions = PLATFORM_NAMES.map(value => ({ label: value, value }))
const componentOptions = [["card", "总结卡片"], ["url", "原始链接"], ["embed", "播放链接"], ["content", "图文正文"], ["cover", "视频封面"], ["video", "视频"], ["audio", "音频"]].map(([value, label]) => ({ value, label }))
const legacyComponentOptions = [{ value: "__legacy__", label: "沿用旧版开关" }, ...componentOptions]
const switchField = (field, label, bottomHelpMessage) => ({
  field,
  label,
  component: "Switch",
  bottomHelpMessage,
})
const numberField = (field, label, min, max, addonAfter) => ({
  field,
  label,
  component: "InputNumber",
  required: true,
  componentProps: { min, max, ...(addonAfter ? { addonAfter } : {}) },
})
const optionalNumberField = (field, label, min, max, addonAfter, help) => ({
  field,
  label,
  component: "InputNumber",
  componentProps: { min, max, ...(addonAfter ? { addonAfter } : {}) },
  bottomHelpMessage: help,
})
const inputField = (field, label, options = {}) => ({
  field,
  label,
  component: "Input",
  componentProps: {
    ...(options.secret ? { type: "password", autocomplete: "new-password" } : {}),
    ...(options.placeholder ? { placeholder: options.placeholder } : {}),
  },
  bottomHelpMessage: options.help,
})
const tagsField = (field, label, options = [], help) => ({
  field,
  label,
  component: "Select",
  componentProps: { mode: "tags", options },
  bottomHelpMessage: help,
})
const multiField = (field, label, options, help) => ({
  field,
  label,
  component: "Select",
  componentProps: { mode: "multiple", options },
  bottomHelpMessage: help,
})
const group = label => ({ label, component: "SOFT_GROUP_BEGIN" })

export const guobaSchemas = [
  group("基础与发送"),
  multiField("parser_send_components", "发送内容组件", legacyComponentOptions, "显式清单可取消总结卡片。开启懒下载时会单独发送卡片。"),
  multiField("parser_forward_components", "合并转发组件", legacyComponentOptions, "选择进入合并转发的组件；清空使用直接发送，“沿用旧版开关”保留兼容模式。"),
  switchField("parser_need_upload", "音视频上传总开关", "兼容旧配置；独立开关显式设置后优先。"),
  switchField("parser_need_upload_audio", "额外上传音频文件"),
  switchField("parser_need_upload_video", "额外上传视频文件"),
  switchField("parser_use_base64", "媒体转 Base64", "仅跨机器人的协议端可能需要。"),
  numberField("parser_max_size", "单个媒体上限", 1, 2048, "MB"),
  numberField("parser_duration_maximum", "媒体时长上限", 1, 86400, "秒"),
  optionalNumberField(
    "parser_file_upload_timeout",
    "文件上传等待超时",
    1,
    86400,
    "秒",
    "留空时沿用适配器默认等待时间；仅作用于文件上传。",
  ),
  switchField("parser_append_url", "附加原始链接"),
  switchField("parser_embed_url", "附加播放链接"),
  switchField("parser_append_qrcode", "附加链接二维码"),
  switchField("parser_need_forward_contents", "图文使用合并转发"),
  switchField("parser_summary_in_forward", "总结卡加入合并转发", "懒下载模式下总结卡仍单独发送。"),
  switchField("parser_video_in_forward", "视频加入合并转发", "适配器上传失败时自动尝试单独发送。"),
  numberField("parser_forward_text_threshold", "长文本转发阈值", 0, 4500),
  numberField("parser_max_comments", "最大评论数", 0, 20),
  numberField("parser_stats_max_days", "统计查询最大天数", 1, 36600),
  numberField("parser_stats_top_targets", "统计会话排行数量", 1, 36600),
  numberField("parser_max_retries", "下载重试次数", 0, 20),
  switchField("parser_live_photo", "转换 Live Photo"),

  group("平台与访问控制"),
  multiField("parser_disabled_platforms", "禁用平台", platformOptions),
  tagsField("parser_blacklist_users", "用户黑名单", [], "可填写其他机器人 QQ 号，名单内消息不会解析。"),
  switchField("parser_group_blacklist_enabled", "群黑名单模式", "开启时名单内关闭；关闭时名单内开启。"),
  switchField("parser_lazy_download", "懒下载模式"),
  switchField("parser_lazy_download_tip", "显示懒下载提示"),
  numberField("parser_lazy_download_timeout", "懒下载有效期", 1, 3600, "秒"),
  tagsField("parser_download_command", "懒下载命令"),

  group("账号、Cookie 与网络"),
  inputField("parser_bili_ck", "B站 Cookie", { secret: true }),
  inputField("parser_bili_access_key", "B站 Access Key", { secret: true }),
  inputField("parser_x_ck", "X Cookie", { secret: true }),
  inputField("parser_ytb_ck", "YouTube Cookie", { secret: true }),
  inputField("parser_xhs_ck", "小红书 Cookie", { secret: true }),
  inputField("parser_zhihu_ck", "知乎 Cookie", { secret: true }),
  inputField("parser_linuxdo_ck", "Linux Do Cookie", { secret: true }),
  inputField("parser_proxy", "YouTube/TikTok 代理", {
    secret: true,
    placeholder: "http://127.0.0.1:7890",
  }),

  group("B站下载"),
  multiField("parser_bili_video_codes", "视频编码优先级", [
    { label: "AVC", value: "avc" },
    { label: "AV1", value: "av01" },
    { label: "HEVC", value: "hev" },
    { label: "未知", value: "unknown" },
  ]),
  {
    field: "parser_bili_video_quality",
    label: "视频清晰度",
    component: "Select",
    componentProps: {
      options: [5, 6, 16, 32, 64, 74, 80, 100, 112, 116, 120, 127].map(value => ({
        label: String(value),
        value,
      })),
    },
  },
  inputField("parser_bili_cdn_region", "CDN 地区", { help: "default 仅清洗 PCDN。自定义域名优先。" }),
  {
    field: "parser_bili_audio_quality",
    label: "音频音质上限",
    component: "Select",
    componentProps: {
      options: [[30216, "64K"], [30232, "132K"], [30280, "192K"], [30250, "Dolby"], [30251, "Hi-Res"]]
        .map(([value, label]) => ({ value, label })),
    },
  },
  inputField("parser_bili_cdn_domain", "自定义 bilivideo.com CDN"),
  inputField("parser_bsb_api_base", "B站空降辅助服务地址", { help: "可选 HTTP(S) 服务地址；同时选择片段分类后才查询并处理。" }),
  tagsField("parser_bsb_categories", "裁切片段分类", ["sponsor", "intro", "outro", "interaction", "selfpromo", "preview", "filler", "music_offtopic"].map(value => ({ label: value, value }))),

  group("媒体预处理"),
  tagsField("parser_media_speedup_rules", "按作者调整媒体倍速", [], "格式：平台:作者ID:倍速，如 bilibili:123456:1.25；支持 0.1～16 倍。"),
  numberField("parser_media_transcode_concurrency", "转码并发数", 1, 8),

  group("渲染"),
  inputField("parser_render_theme", "渲染主题 ID", { help: "主题放在 data/themes 中；保存后即时生效。" }),
  tagsField("parser_theme_dirs", "额外主题目录", [], "仅加载本机可信主题；无效主题自动回退。"),
  {
    field: "parser_render_type",
    label: "渲染方式",
    component: "Select",
    componentProps: {
      options: ["default", "common", "htmlrender", "htmlkit"].map(value => ({
        label: value,
        value,
      })),
    },
  },
  {
    field: "parser_render_format",
    label: "卡片图片格式",
    component: "Select",
    componentProps: {
      options: [
        { label: "JPEG（兼容性优先）", value: "jpeg" },
        { label: "PNG", value: "png" },
        { label: "WebP", value: "webp" },
      ],
    },
  },
  inputField("parser_custom_font", "自定义字体文件"),
  numberField("parser_custom_font_weight", "标题字体粗细", 100, 1000),
  inputField("parser_emoji_cdn", "Emoji CDN", { help: "用于 apple、facebook 图片样式。" }),
  {
    field: "parser_emoji_style",
    label: "Emoji 样式",
    component: "Select",
    componentProps: {
      options: ["system", "apple", "google", "twitter", "facebook"].map(value => ({
        label: value,
        value,
      })),
    },
  },
  tagsField("parser_day_range", "白天主题时间", [], "恰好填写开始和结束两个 HH:mm 值。"),

  group("海外 R18 安全"),
  switchField("parser_r18_filter_enabled", "启用海外 R18 拦截"),
  multiField("parser_r18_platforms", "检查平台", platformOptions, "国内平台默认不进入关键词或 R18 判断。"),
  switchField("parser_block_x_sensitive", "拦截 X 敏感标记"),

  group("缓存与防重复"),
  numberField("parser_cache_retention_hours", "缓存保留时间", 1, 8760, "小时"),
  numberField("parser_cache_max_mb", "缓存容量上限", 1, 1048576, "MB"),
  switchField("parser_dedup_enabled", "同群内容去重"),
  numberField("parser_dedup_window_seconds", "去重窗口", 0, 86400, "秒"),
  multiField("parser_dedup_platforms", "应用去重的平台", [{ value: "__all__", label: "全部平台" }, ...platformOptions], "选择“全部平台”或具体平台；清空关闭所有平台的会话去重。窗口为 0 时只合并并发重复。"),
]

function getConfigData() {
  const data = {}
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    const value = config[key]
    if ((key === "parser_send_components" || key === "parser_forward_components") && value === null) {
      data[key] = ["__legacy__"]
      continue
    }
    if (key === "parser_dedup_platforms" && value === null) {
      data[key] = ["__all__"]
      continue
    }
    data[key] = SECRET_FIELDS.has(key) && value ? GUOBA_SECRET_MASK : structuredCloneValue(value)
  }
  return data
}

function structuredCloneValue(value) {
  if (Array.isArray(value)) return [...value]
  if (value && typeof value === "object") return { ...value }
  return value
}

function preparePatch(data) {
  const patch = {}
  for (const [key, value] of Object.entries(data || {})) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) continue
    if (SECRET_FIELDS.has(key)) {
      if (value === GUOBA_SECRET_MASK) continue
      patch[key] = value === "" || value === undefined ? null : value
      continue
    }
    if (key === "parser_file_upload_timeout" && (value === "" || value === undefined)) {
      patch[key] = null
      continue
    }
    if ((key === "parser_send_components" || key === "parser_forward_components") && value?.includes?.("__legacy__")) {
      patch[key] = null
      continue
    }
    if (key === "parser_dedup_platforms" && value?.includes?.("__all__")) {
      patch[key] = null
      continue
    }
    patch[key] = value
  }
  return patch
}

function errorResult(Result, message) {
  if (typeof Result?.error === "function") return Result.error({}, message)
  if (typeof Result?.err === "function") return Result.err({}, message)
  throw new Error(message)
}

export function supportGuoba({ save = saveConfig } = {}) {
  return {
    pluginInfo: {
      name: "yunzai-video-plugin",
      title: "Yunzai Video Plugin",
      description: "34 个平台的链接、视频、图文与音乐解析插件",
      author: "@help660vip",
      authorLink: "https://github.com/help660vip",
      link: "https://github.com/help660vip/Yunzai-video-plugin",
      isV3: true,
      isV2: false,
      showInMenu: true,
      icon: "mdi:video-wireless",
      iconColor: "#d94b40",
    },
    configInfo: {
      schemas: guobaSchemas,
      getConfigData,
      setConfigData(data, { Result }) {
        try {
          save(preparePatch(data))
          return Result.ok({}, "保存成功，配置已热更新")
        } catch (error) {
          return errorResult(Result, "保存失败：" + (error?.message || error))
        }
      },
    },
  }
}
