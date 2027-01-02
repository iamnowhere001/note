# ADR-0032 · 可选大语言模型 API 接入：入口与基础能力

状态：采纳（2026-12-23）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

v3.0 §3.15 把智能分三层：L0 本机智能默认开启、零外发；L1 可选大模型增强默认关闭、显式授权；L2 AI 洞见与 Agent 规划中。ADR-0027（漫步向导）与 ADR-0028（认知地图）已经把 L1 的两处接缝预留好（`buildGuidePrompt` / `buildMapPrompt`、缓存键与读取校验、`source: 'local' | 'llm'` 徽标），但此前没有配置入口、没有客户端，也没有写缓存入口，设置 › 本地智能只能写一句「后续会调研接入」。

现在需要把 L1 接通：给用户一个显式、可关、只存本机的 API 入口，并提供一套可复用的客户端与纯逻辑基础能力，供漫步批注、地图解读以及后续的摘要、标签建议、语义联想等功能复用；同时不破坏「默认不联网」「服务端零 AI」「发送最少片段」「结果只存本机、可清除」的既有红线。

## 决策

1. **入口：设置 › 本地智能 › 「大模型增强（可选）」独立分组**
   - 服务商预设（DeepSeek、通义千问、豆包/火山方舟、智谱 GLM、Kimi、OpenAI、自定义 OpenAI 兼容），只预填地址与常见模型，可改；API Key 永远由用户填写。
   - 字段：服务商、API 地址（`https://…` 或回环地址 `http://localhost` / `http://127.0.0.1`，禁止 URL 内嵌账号密码）、模型、API Key（密码框 + 显隐切换，`autocomplete="off"`）。
   - **总开关默认关闭；只有配置校验通过（地址、模型、远程服务的 API Key）才能打开**；开启后若配置被改坏，状态胶囊显示「待完成配置」，功能闸门返回 `null`，入口随之隐藏。关闭开关后，漫步与地图的大模型入口立即消失。
   - 「测试连接」只发送一句固定探针（`LLM_PROBE_PROMPT`），不带任何卡片内容；即使总开关未开，配置有效时也可先测。「清除大模型缓存」只移除 `note.walk.guide.*` 与 `note.map.ai.*`，不碰卡片、偏好与 API Key。
   - 配置与 API Key 只写 `localStorage`（`note.llm.enabled / provider / baseUrl / model / apiKey`），设备本地、不随同步与备份离开本机；界面明示此边界与「不要在不信任的设备上填写」。
2. **基础能力分层**
   - `design/llmCopy.ts`：服务商预设、全部文案、探针模板、错误分类到用户可读文案的映射（并入 `copy.ts`；不出现技术状态码与成功类 Toast）。
   - `domain/ai/llmConfig.ts`（纯）：默认配置、归一、校验、端点归一（`baseUrl` → `/chat/completions`，不重复拼接）、回环判断、API Key 脱敏。
   - `domain/ai/llm.ts`（纯）：OpenAI 兼容请求体、响应解析（字符串/分段数组/旧式 `text`）、HTTP 状态分类（`auth / rate_limit / not_found / bad_request / server / timeout / http`）、容错 JSON 对象提取（字符串内花括号不打断）、批注首行归一与限长。
   - `domain/prefs/llmPrefs.ts`：本地存储读写与订阅；`readActiveLlmConfig()` 是功能调用前唯一闸门——**开关为开且校验通过才返回配置**；异常一律回退默认关闭/默认配置。
   - `api/llm.ts`：`chatCompletion`（超时 `AbortController`；`credentials: 'omit'`、`cache: 'no-store'`、`referrerPolicy: 'no-referrer'`；错误只回分类码，不回显密钥或服务端原始正文）；请求体不附带 `temperature` / `max_tokens`，尽量兼容推理模型与只接受默认参数的端点；响应解析兼容标准 JSON、SSE `data:` 分片、夹带说明的 JSON 与内联 `<think>` 思考块，并把坏结构 / 截断 / 空正文 / 格式不符细分为可区分的提示；`testLlmConnection`、`requestGuideAnnotation`、`requestMapInsight`。
   - `domain/walk/guide.ts` 新增 `writeLlmGuide`；`domain/map/mapInsight.ts` 拆出 `parseLlmMapPayload` 并新增 `parseLlmMapResponse` / `writeLlmMap`；`domain/ai/llmCache.ts` 统一清缓存；`hooks/useLlm.ts` 用 `useSyncExternalStore` 订阅开关。
   - 不新增运行时依赖：直接使用标准 `fetch` 与既有 React/Vite 依赖。
3. **打通既有两处 L1 接缝（按需触发，不自动调用）**
   - 漫步「沿途一问」：大模型增强就绪时在「换一句」旁出现「让大模型批注」；点击 → `buildGuidePrompt` 限定的最少片段 → 取首行并限 300 字 → 写 `note.walk.guide.<noteId>.<正文哈希>` → 徽标「大模型批注」，之后同卡直接读缓存；失败行内提示，可重试。
   - 认知地图总览「解读」：就绪时出现「用大模型解读」；点击 → `buildMapPrompt` 限定的高地信息与每片高地首张代表卡片纯文本摘录 → 解析 JSON、校验区域 id / 名字 ≤12 字 / 解读 ≤600 字 → 写 `note.map.ai.<地图键>` → 徽标「大模型解读」并采用新名字；失败行内提示，可重试。
   - 两处都只在用户点击按钮时发请求；切换卡片/地图不自动发请求。缓存按内容哈希失效；清除缓存后回到本机结果。
4. **数据边界与 CSP**
   - 客户端直连用户填写的外部端点，不经过自己的 Worker；Worker 不新增路由、不存密钥、不代理、不落库 AI 派生数据，不改同步协议、schema 与迁移。
   - 桌面端 Tauri CSP 既有 `connect-src` 已含 `https:` 与回环 `http:`，无需放宽；Web 端 SPA 静态资源不新增固定域名白名单，由浏览器按目标服务的 CORS 直连，失败文案提示检查跨域。`/setup`、`/pair` 等 Worker 页面 CSP 维持 `connect-src 'self'`。
5. **明确不做**
   - 不做内置默认模型/共享密钥、不做后台自动调用、不整库上传、不在服务端缓存结果、不做流式输出与工具调用；L2（摘要、标签建议、语义联想、Agent）只预留统一 `chatCompletion` 客户端，不在本卡实现。

## 后果

- **好处**：产品现在有一个真实的 L1 入口与统一客户端；漫步与地图的大模型路径端到端可用且默认静默；后续功能复用同一配置、校验、错误分类与缓存清理，不需要再改设置入口。
- **成本与风险**：API Key 存在 `localStorage`，同源脚本可读——本应用不加载第三方脚本，风险与现有本地偏好一致，但共享设备上应避免填写；不同服务商的浏览器 CORS 策略不一，失败时只能给出提示而非代理绕过；`localStorage` 手工写入无法完全防住，但正常路径由开关与校验闸门守住。
- **验证**：领域纯函数、偏好存储、缓存清理、客户端（mock fetch）单测；`e2e/settings-llm.spec.ts` 覆盖默认关闭/校验拦截/开启/测试连接/漫步按需批注/清缓存/地图解读/关开关隐藏入口；`pnpm verify` 全绿。

## 补充（2026-12-23）：推理模型与兼容响应的健壮性修复

首次实测漫步「让大模型批注」出现「模型返回的内容无法解析」：原请求带了 `max_tokens: 160 / 24` 与 `temperature`，推理模型（或默认思考模式的兼容模型）先把额度花在思考上，导致 `choices[0].message.content` 为空；部分网关/markdown 包裹也会让直接 `JSON.parse` 失败。修正：请求体不再发送 `temperature` / `max_tokens`（超时改为探针 30s / 批注 60s / 地图 90s）；响应解析支持 SSE 分片、夹带说明的 JSON、内联 `<think>` 块剥离；错误码细分为 `bad_response`（非 OpenAI 兼容数据）、`truncated`（长度截断）、`empty_reply`（无正文/只有思考）与 `invalid_output`（格式不符），界面给出对应可行动提示。

## 补充（2026-12-23）：分类改名「智能」与最新服务商预设
设置分类「本地智能」更名为「智能」（副标题「本机智能默认不联网；可选接入你自己的大模型」），概览页不再宣称「把智能留在本机」而改为「本机打底，大模型按需增强」——本机能力默认开启且零外发，大模型增强仍默认关闭、只存本机、只在点击时发送最少片段。服务商预设更新为 2026-12 官方主推：DeepSeek `https://api.deepseek.com` + `deepseek-flash` / `deepseek-v4-pro`，并为各预设提供常用模型快选、官方密钥入口、实际请求端点预览与字段级校验；切换服务商时自动清空旧 API Key 以免把上一家密钥发给新端点。DeepSeek 的 `deepseek-flash` 默认开启思考模式，连接探针与一句话批注按服务商显式附带 `thinking: {type: 'disabled'}`（其它服务商不发送），在不改红线的前提下缩短等待与计费。

## 补充（2026-12-31）：分组更名「AI 配置」与多个已保存模型

设置 › 智能的分组标题由「AI 增强（可选）」更名为「AI 配置」；同一分组内可保存多个模型配置（最多 12 个），点选其中一个作为当前使用，所有 AI 功能与 `readActiveLlmConfig()` 闸门只读当前选中的配置。配置列表存 `note.llm.profiles`（JSON：`{ activeId, profiles: [{ id, provider, baseUrl, model, apiKey }] }`，只存本机、不同步不进备份），当前配置继续镜像到原有 `note.llm.provider / baseUrl / model / apiKey` 键以兼容旧版本与外部种子；旧版只有单配置键时读取自动迁移为 id `default` 的第一个模型。删除配置需行内确认并清除对应密钥，至少保留一个配置；配置变更或切换模型会让上次连接测试结果失效。
