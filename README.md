<div align="center">

# Yunzai Video Plugin

面向 Miao-Yunzai / TRSS-Yunzai 的链接与媒体解析插件

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D16.14-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ESM-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Miao-Yunzai](https://img.shields.io/badge/Miao--Yunzai-supported-00A1D6)](https://github.com/yoimiya-kokomi/Miao-Yunzai)
[![TRSS-Yunzai](https://img.shields.io/badge/TRSS--Yunzai-supported-7C3AED)](https://github.com/TimeRainStarSky/Yunzai)
[![GitHub Stars](https://img.shields.io/github/stars/help660vip/Yunzai-video-plugin?logo=github)](https://github.com/help660vip/Yunzai-video-plugin/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/help660vip/Yunzai-video-plugin?logo=github)](https://github.com/help660vip/Yunzai-video-plugin/issues)
[![License](https://img.shields.io/github/license/help660vip/Yunzai-video-plugin)](LICENSE)

[项目主页](https://github.com/help660vip/Yunzai-video-plugin)
· [问题反馈](https://github.com/help660vip/Yunzai-video-plugin/issues)
· [安装](#安装)
· [配置](#配置)
· [开发](#开发)

</div>

> [!IMPORTANT]
>
> 严禁将本项目用于任何非法用途。请遵守所在地法律法规、内容平台服务协议和著作权规则，并仅处理你有权下载、保存或传播的内容。
>
> 因使用不当造成的一切责任由使用者承担，本项目维护者不承担相关责任。本项目与下列平台不存在隶属、授权或合作关系。

基于 Node.js 的独立 Yunzai 插件。直接向机器人发送受支持的链接或 QQ 分享卡片，即可解析并下载、发送其中的媒体；懒下载是可选模式，默认关闭。

## 支持的平台

| 平台 | 图文 | 评论 | 视频 | Live Photo | 音频 / 音乐 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **B站** | ✓ | ✓ | ✓ | — | ✓ |
| **抖音** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **快手** | ✓ | ✓ | ✓ | — | — |
| **微博** | ✓ | ✓ | ✓ | ✓ | — |
| **小红书 / RedNote** | ✓ | ✓ | ✓ | ✓ | — |
| **X / Twitter** | ✓ | ✓ | ✓ | — | — |
| **AcFun** | ✓ | — | ✓ | — | — |
| **百度贴吧** | ✓ | ✓ | ✓ | — | — |
| **知乎** | ✓ | ✓ | ✓ | — | — |
| **堆糖** | ✓ | ✓ | — | — | — |
| **小黑盒** | ✓ | ✓ | ✓ | ✓ | — |
| **LOFTER** | ✓ | ✓ | — | — | ✓ |
| **网易 BUFF** | ✓ | ✓ | ✓ | — | — |
| **酷安** | ✓ | ✓ | — | — | — |
| **虎扑** | ✓ | ✓ | ✓ | — | ✓ |
| **森空岛** | ✓ | ✓ | ✓ | — | — |
| **米游社** | ✓ | ✓ | ✓ | — | — |
| **豆瓣** | ✓ | ✓ | ✓ | — | — |
| **5EPlay** | ✓ | ✓ | ✓ | — | — |
| **豆包** | — | — | ✓ | — | — |
| **ILLU** | ✓ | ✓ | — | — | — |
| **Linux Do** | ✓ | ✓ | — | — | — |
| **完美世界电竞** | ✓ | ✓ | ✓ | — | ✓ |
| **壁吧专楼吧** | ✓ | ✓ | — | — | — |
| **TapTap** | ✓ | ✓ | ✓ | — | — |
| **网易大神** | ✓ | ✓ | ✓ | — | ✓ |
| **NGA** | ✓ | — | — | — | — |
| **YouTube** | ✓ | — | ✓ | — | ✓ |
| **TikTok** | ✓ | — | ✓ | — | — |
| **网易云音乐** | ✓ | — | — | — | ✓ |
| **酷狗音乐** | ✓ | — | — | — | ✓ |
| **汽水音乐** | ✓ | — | — | — | ✓ |
| **酷我音乐** | ✓ | ✓ | — | — | ✓ |
| **QQ音乐** | ✓ | — | — | — | ✓ |
| **咪咕音乐** | ✓ | ✓ | — | — | ✓ |

> **标识说明**
>
> - ✓：支持解析该类内容；具体可见内容仍受原平台权限、风控、Cookie 和分享页面限制。
> - —：该平台通常没有此内容形态，或插件未请求该模块。
> - “图文”包括动态、帖子、问答、文章、相册、链接卡、引用、投票和其他有序富文本。
> - “音频 / 音乐”指独立音频内容或专用音频命令，不表示所有视频都支持单独提取音轨。
> - `twitter` / `xiaohongshu` 是稳定的平台标识；配置中也接受 `x` / `rednote`，`5eplay` 会映射为 `fiveeplay`。

## 安装

### 环境要求

| 项目 | 要求 | 用途 |
| :--- | :--- | :--- |
| Yunzai | Miao-Yunzai 或 TRSS-Yunzai | 插件运行环境 |
| Node.js | `>= 16.14`，推荐 `22+` | JavaScript 运行环境 |
| pnpm | 跟随 Yunzai 环境 | 安装依赖 |
| Chrome / Chromium + Puppeteer | 可选 | 仅用于 `common` / `htmlrender` 富文本信息卡 |
| FFmpeg | 推荐，并加入 `PATH` | 音视频合并、转码、HLS 转封装、Live Photo |
| yt-dlp | YouTube / TikTok / `ym` 需要 | 获取海外平台音视频 |

信息卡默认优先借用 Yunzai 已有的 Puppeteer 浏览器，再检查实际依赖配套的浏览器、当前用户缓存和系统浏览器；无需让宿主与插件使用相同 Puppeteer 版本。候选必须通过本地截图验证，不会自动安装浏览器。显式浏览器配置、Linux 环境诊断及回退规则见 [渲染环境说明](docs/RENDERING.md)。

在 Yunzai 根目录执行：

```bash
git clone --depth=1 https://github.com/help660vip/Yunzai-video-plugin.git ./plugins/yunzai-video-plugin
pnpm --dir ./plugins/yunzai-video-plugin install
```

然后重启 Yunzai。可用下面的命令检查可选程序是否已加入运行 Yunzai 的用户环境：

```bash
ffmpeg -version
yt-dlp --version
```

使用新版 yt-dlp 解析 YouTube 时，需要其支持的 JavaScript 运行时。插件会在 Node.js `22+` 且 yt-dlp 支持时自动启用当前 Node；较旧 Node 环境可按 [yt-dlp 运行时说明](https://github.com/yt-dlp/yt-dlp/wiki/EJS) 安装其默认启用的 Deno。插件不会自动下载远程求解组件，也不会绕过登录或年龄限制。

更新插件：

```bash
git -C ./plugins/yunzai-video-plugin pull
pnpm --dir ./plugins/yunzai-video-plugin install
```

## 特性

- 发链接即用：自动从普通文本、引用消息和 QQ JSON 分享卡片中提取链接，默认解析后立即下载并发送媒体。
- 35 个平台：统一处理短链、图文、视频、音乐、评论与楼中楼、贴纸、Live Photo、引用、投票、AI 摘要和链接卡。
- 支持抖音文章及分享口令、微博混合媒体。森空岛和米游社的社区表情通过统一 CDN 加载。
- 有序富文本：文本、图片、视频、贴纸、链接与引用保持原有顺序，支持九宫格和长文本转发。
- 稳定下载：动态媒体 URL 使用稳定缓存键并按文件特征识别真实格式；支持 identity 编码、严格断点续传、多 CDN 轮换、音频格式自动修正、流式大小限制、重试、FFmpeg 合并、HLS 转封装和失败降级。
- 媒体预处理：按平台与作者调整音视频倍速，可接入 B站空降辅助服务裁切或静音指定片段，处理后的媒体独立缓存。
- 灵活发送：用组件清单选择图文、封面、视频、音频和附加链接，以及哪些内容进入合并转发；旧版发送开关继续兼容。
- 丰富渲染：本地自定义主题、浅色 / 深色模式、统计、评论、带图投票、二维码和音乐卡；支持选择 JPEG、PNG 或 WebP，浏览器不可用时自动回退到纯文本。
- 可选懒下载：开启后先发送解析结果，只有用户发送配置的下载命令时才下载媒体，可设置提示和超时。
- 权限控制：群黑 / 白名单、用户黑名单、平台禁用列表，以及群管理员开启 / 关闭解析命令。
- 轻量启动：平台注册保持固定以支持锅巴热更新，解析器实例只在首次命中时初始化；平台解析不依赖浏览器。
- 兼容扩展：保留旧版公共 API 和配置语义，并提供统一 `DownloadFunc` 协议，其他 Yunzai 插件可继续注册自己的解析器。

主题安装和模板格式见 [主题开发文档](docs/THEMES.md)。`parser_max_comments: 0` 可关闭评论请求；`parser_forward_components` 可选择进入合并转发的组件。上传遇到适配器限制时，插件会尝试单独发送媒体。

<details>
<summary><strong>渲染效果</strong></summary>

信息卡示例：

| 浅色主题 | 深色主题 |
| :---: | :---: |
| <img src="docs/screenshots/render-light.png" width="420" alt="浅色主题渲染截图"> | <img src="docs/screenshots/render-dark.png" width="420" alt="深色主题渲染截图"> |

音乐卡片：

<img src="docs/screenshots/render-music.png" width="420" alt="音乐卡片渲染截图">

`parser_render_type: default` 使用纯文本；`common`、`htmlrender` 使用 Puppeteer 信息卡；`htmlkit` 保留旧配置语义并在不可用时回退。Puppeteer 或浏览器启动失败时也会自动降级，不影响媒体发送。

</details>

## 海外平台 R18 拦截

R18 拦截默认开启，但**只检查配置列表内的海外平台**：`twitter`、`youtube`、`tiktok`。国内平台默认完全绕过 R18 和关键词判断，不会因为正文包含同类词语而被插件拦截。

- X / Twitter：命中 `possibly_sensitive`、成人警告或高置信 R18 标签时拦截。
- YouTube / TikTok：命中 `age_limit >= 18`、明确年龄限制或高置信 R18 / NSFW 标签时拦截。
- 引用和转发内容会递归检查，任意一层命中都会停止整条解析。
- 检查发生在封面、头像和媒体下载之前；命中后只回复：`检测到受限内容，已停止解析。`
- 拦截缓存是匿名标记，不会发送标题、封面、来源链接或具体命中原因。

> [!WARNING]
>
> 该功能依赖平台返回的元数据和文本标志，不调用外部图片审核服务。若平台未标记内容，且风险信息只存在于图片或视频画面中，仍可能漏判。它是降低误解析风险的安全门，不是内容审核服务。

要增减受检查的海外平台，请修改 `parser_r18_platforms`；不要把国内平台加入列表，除非你明确需要改变上述默认边界。

## 配置

配置文件位于 [`config/config.yaml`](config/config.yaml)。手动编辑文件后需重启 Yunzai；通过锅巴网页保存则会立即热更新，无需重启。下方仅概览常用分组；完整字段、默认值和注释请展开或直接查看配置文件。

### 锅巴网页配置

安装并启动 [Guoba-Plugin](https://github.com/guoba-yunzai/guoba-plugin) 后，后台会自动发现 **Yunzai Video Plugin**。页面可调整全部解析配置，包括平台启停、Cookie、下载、缓存、去重、渲染及海外 R18 策略。

- 保存成功后配置立即生效，平台和懒下载命令不需要重启。
- Cookie 与带认证信息的代理只显示遮罩；不重新填写就不会覆盖原值，清空输入则删除该配置。
- 已知的其他机器人账号可以加入 `parser_blacklist_users`，避免机器人之间互相解析链接。

<details>
<summary><strong>完整配置说明</strong></summary>

| 分组 | 配置项 | 说明 |
| :--- | :--- | :--- |
| 凭据 | `parser_bili_ck`、`parser_bili_access_key`、`parser_x_ck`、`parser_ytb_ck`、`parser_xhs_ck`、`parser_zhihu_ck`、`parser_linuxdo_ck` | 对应平台 Cookie 或 B站 Access Key，可留空 |
| 网络 | `parser_proxy`、`parser_max_retries`、`parser_max_size`、`parser_duration_maximum` | 代理、重试及下载限制 |
| 发送 | `parser_need_upload*`、`parser_file_upload_timeout`、`parser_use_base64`、`parser_need_forward_contents`、`parser_summary_in_forward`、`parser_video_in_forward` | 上传等待时间与消息发送方式 |
| 组件 | `parser_send_components`、`parser_forward_components` | 声明式发送与转发清单；设为 `null` 时沿用旧开关 |
| 展示 | `parser_render_type`、`parser_render_format`、`parser_render_theme`、`parser_theme_dirs`、`parser_day_range`、字体、二维码 | 信息卡格式和附加内容 |
| 下载 | `parser_lazy_download*`、`parser_download_command`、`parser_live_photo` | 懒下载及 Live Photo |
| 过滤 | `parser_disabled_platforms`、`parser_blacklist_users`、群名单、R18 配置 | 解析范围和安全门 |
| 缓存 | `parser_cache_retention_hours`、`parser_cache_max_mb` | 默认保留 24 小时，最大 1 GiB |
| 统计 | `parser_stats_max_days`、`parser_stats_top_targets` | 默认最多查询 365 天，全局榜单显示前 10 个会话 |
| 去重 | `parser_dedup_enabled`、`parser_dedup_window_seconds`、`parser_dedup_platforms` | 同机器人、同群默认 30 秒静默去重；可按平台选择，设为 0 秒只抑制并发重复 |
| 预处理 | `parser_media_speedup_rules`、`parser_media_transcode_concurrency` | 按作者倍速及媒体处理并发数 |
| 空降辅助 | `parser_bsb_api_base`、`parser_bsb_categories` | 可选 B站标注服务与参与处理的片段分类 |
| 平台 | B站画质 / 音质 / 编码 / CDN 等 | 平台专用选项 |

默认是“直接解析并下载”：

```yaml
parser_lazy_download: false
```

如需先看解析卡、再由发送链接的用户决定是否下载：

```yaml
parser_lazy_download: true
parser_lazy_download_tip: true
parser_lazy_download_timeout: 30
parser_download_command:
  - xz
  - 下载
```

`parser_need_upload` 是兼容旧版的音视频总开关。配置文件中显式设置 `parser_need_upload_audio` 或 `parser_need_upload_video` 时，独立开关优先。

发送内容组件使用 `card`、`url`、`embed`、`content`、`cover`、`video`、`audio` 标识。使用显式清单时，移除 `card` 即可跳过卡片渲染。开启懒下载时会先单独发送卡片。`parser_forward_components: []` 直接发送内容，超长文本仍按适配器限制拆分。

```yaml
parser_send_components: [card, content, cover, video, audio]
parser_forward_components: [content, cover]
parser_dedup_platforms: null # 所有平台；[] 为不启用会话去重
parser_media_speedup_rules:
  - bilibili:123456:1.25
parser_media_transcode_concurrency: 1
```

倍速规则为 `平台:作者ID:倍速`，范围为 0.1～16 倍。B站空降辅助默认关闭；同时填写 `parser_bsb_api_base` 服务地址和 `parser_bsb_categories` 分类后，才会请求标注并处理媒体。处理需要 FFmpeg，原始下载缓存会保留供其他请求复用。

`parser_bili_cdn_region: default` 优先保留原始非 PCDN 线路。配置自定义 CDN 域名后优先尝试该域名。

`parser_emoji_style` 支持 `system`、`twitter`、`google`、`apple` 和 `facebook`。系统模式使用系统彩色字体并以 Twemoji 兜底，Twitter 和 Google 样式使用本地字体。Apple 和 Facebook 样式使用配置的 Emoji 图片 CDN。

抖音分享口令通过公共解析接口换取作品 ID。咪咕音乐使用官方公开试听线路，音频可用性以平台返回为准。

</details>

### Cookie 与数据安全

> [!WARNING]
>
> Cookie、Access Key 和 Refresh Token 具有账号权限，配置与登录数据以明文存储。请勿截图分享、提交到 GitHub 或发送给不可信第三方；反馈问题前务必脱敏。

- QQ 音乐扫码凭据保存在 `data/qqmusic/credential.json`。统计按日保存在 `data/stats/`，仅记录时间、平台、会话及解析成功状态。同一会话内被去重的请求和被安全策略拦截的内容不计入统计。
- `blogin` 获取的 B站 Cookie 保存在 `data/bilibili_cookies.json`，App 登录凭据（Access Key / Refresh Token）保存在 `data/bilibili_access.json`。
- 配置 Linux Do Cookie 后，服务端轮换的会话 Cookie 会保存到 `data/linuxdo_cookies.txt`；更换账号身份 Cookie 时会自动切换会话。
- 配置有效 B站登录凭据后，插件会同步该账号的 B站用户黑名单，并在解析前拦截其中的 UP 主内容。
- YouTube Cookie 会转换到 `config/ytb_cookies.txt` 供 `yt-dlp` 使用。
- 群开关、媒体缓存和渲染缓存位于 `data/`。插件使用内存索引查询缓存，启动时从文件与元数据恢复；命中时间定期落盘。启动、每天 `01:00` 及解析期间都会检查缓存；默认清理超过 24 小时未使用的文件，并在超过 1 GiB 时优先清理最旧文件。
- `data/` 被 Git 忽略，但 `config/config.yaml` 会被版本控制追踪，不要写入准备公开的真实凭据。

## 使用

默认无需命令：直接发送链接或分享卡片，插件会发送信息卡并下载媒体。

| 命令 | 参数 | 权限 / 场景 | 说明 |
| :--- | :--- | :--- | :--- |
| `@机器人 开启解析 [目标]` | 可选 `group:群号` / `user:用户号` | 当前群可由主人 / 群主 / 管理员操作；指定目标仅主人 | 为当前会话或指定目标开启解析 |
| `@机器人 关闭解析 [目标]` | 可选 `group:群号` / `user:用户号` | 当前群可由主人 / 群主 / 管理员操作；指定目标仅主人 | 为当前会话或指定目标关闭解析 |
| `bm BV号 [分P]` | BV 号，可选分P序号 | 全部用户 | 提取 B站音频并发送语音 |
| `ym YouTube链接` | YouTube 链接 | 全部用户，需 `yt-dlp` | 提取 YouTube 音频并发送语音 |
| `qqlogin [qq\|wx]` | 默认 QQ，可选微信 | 仅主人私聊 | 扫码登录 QQ 音乐后，按账号可用音质解析歌曲 |
| `解析统计 [天数]` | 默认 7 天 | 群内 @ 机器人，群主、管理员或机器人主人；私聊仅主人 | 查看当前会话的解析次数、成功率、平台及时间分布 |
| `全局解析统计 [天数]` | 默认 7 天 | 机器人主人，群内需 @ 机器人 | 查看所有会话统计及排行 |
| `blogin` | 无 | 仅主人私聊 | 扫码获取并保存 B站凭据 |
| `xz` / `下载` | 无 | 开启懒下载后、原请求用户 | 下载最近一次等待中的解析媒体 |

群名单逻辑：

- `parser_group_blacklist_enabled: true`：群黑名单模式，默认所有群开启，名单内关闭。
- `parser_group_blacklist_enabled: false`：群白名单模式，默认所有群关闭，名单内开启。
- 用户黑名单 `parser_blacklist_users` 优先于群名单。
- 同一机器人账号在同一群内，30 秒内解析到相同平台内容 ID 时只发送一次；短链和原始链接也会归并。不同群和不同私聊用户互不影响。
- 本插件只能阻止自身重复响应，无法控制其他独立机器人是否同时回复原消息；请把已知机器人账号加入用户黑名单。

## 自定义解析器

其他 Yunzai 插件可以从 [`lib/public.js`](lib/public.js) 导入公共模型、`Creator`、`DownloadFunc`、`BaseParser` 和注册器。旧版 `ParseResult`、`PathTask`、`contents`、`text`、`graphics` 调用方式继续有效；新解析器可使用有序 `content`、评论、统计、投票、贴纸和 Live Photo，并通过可选 `contentId` 提供稳定的内容去重标识。自定义下载函数可用 `DownloadFunc(factory, { url, extHeaders, cacheKey })` 暴露原始 URL、请求头和稳定缓存键。

```js
import { BaseParser, registerParser } from "../yunzai-video-plugin/lib/public.js"

class ExampleParser extends BaseParser {
  static platform = { name: "example", displayName: "示例" }
  static handlers = [{
    keyword: "example.com",
    pattern: /example\.com\/video\/(?<id>\w+)/,
    method: "parse",
  }]

  async parse(match) {
    return this.result({
      contentId: match.groups.id,
      title: match.groups.id,
      author: this.createAuthor("示例作者"),
      content: [this.createVideo("https://example.com/video.mp4")],
    })
  }
}

registerParser(ExampleParser)
```

## 开发

```bash
pnpm install
pnpm run check
pnpm test
git diff --check
```

主要目录：

```text
.
├─ index.js          # Yunzai 插件入口、命令与定时任务
├─ config/           # 用户配置
├─ lib/core/         # 模型、注册、下载、缓存、安全与消息适配
├─ lib/parsers/      # 35 个平台解析器
├─ lib/render/       # 纯文本与 Puppeteer 信息卡渲染
├─ resources/        # 字体、图标和兜底资源
├─ scripts/          # 开发检查脚本
└─ tests/            # 自动化回归
```

提交问题时，请提供 Yunzai / Node.js / FFmpeg / `yt-dlp` 版本、链接类型和已脱敏的完整日志。请勿公开 Cookie、Token、QQ 号或其他敏感信息。

## 许可证

本项目以 [MIT License](LICENSE) 发布。第三方组件与保留的版权通知见 [NOTICE](NOTICE.md)。欢迎通过 Issue 和 Pull Request 提交反馈与改进。
