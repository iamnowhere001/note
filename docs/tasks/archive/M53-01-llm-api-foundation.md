# M53-01 · 接入大语言模型 API：入口与基础能力（ADR-0032）

目标：在「本地智能」里提供可选的大模型 API 入口（默认关闭、只存本机、显式触发），并交付一套可复用的 OpenAI 兼容客户端与纯逻辑基础能力，同时打通漫步批注与认知地图解读两处既有 L1 接缝。

## 验收清单

- [x] `design/llmCopy.ts`：服务商预设（DeepSeek / 通义千问 / 豆包·火山方舟 / 智谱 GLM / Kimi / OpenAI / 自定义）、全部文案、探针模板、错误分类文案；并入 `COPY`。
- [x] `domain/ai/llmConfig.ts`：默认配置、归一、校验（https 或回环 http、模型、远程密钥）、端点归一、脱敏；单测覆盖。
- [x] `domain/ai/llm.ts`：请求体、响应解析（字符串/分段/旧式）、HTTP 状态分类、容错 JSON 提取、批注文本归一；单测覆盖。
- [x] `domain/ai/llmCache.ts`：只清 `note.walk.guide.*` / `note.map.ai.*`；单测覆盖。
- [x] `domain/prefs/llmPrefs.ts`：本地存储默认关闭、异常安全、订阅；`readActiveLlmConfig` 为唯一调用闸门；单测覆盖。
- [x] `domain/walk/guide.ts` 增加 `writeLlmGuide`；`domain/map/mapInsight.ts` 增加 `parseLlmMapPayload` / `parseLlmMapResponse` / `writeLlmMap`；扩展单测。
- [x] `api/llm.ts`：`chatCompletion`（超时、`credentials: 'omit'`、`referrerPolicy: 'no-referrer'`、错误不回显密钥）、`testLlmConnection`、`requestGuideAnnotation`、`requestMapInsight`；mock fetch 单测覆盖。
- [x] 设置 › 本地智能 › 「大模型增强（可选）」：开关（配置完整才能开）、服务商、API 地址、模型、API Key（显隐切换）、校验提示、测试连接、清除缓存、隐私边界脚注；`e2e/settings-llm.spec.ts` 覆盖。
- [x] 漫步「让大模型批注」、认知地图「用大模型解读」按需按钮：只在开启且点击时请求，结果写本机缓存，失败行内提示；关闭开关后入口立即隐藏。
- [x] 文档回写：ADR-0032、v3.0 §1.1/§3.15/§3.6/§3.12/§3.14/§7/§9/§10/§11、spec-index、overview、README、visual-system、apps/web/AGENTS.md、CHANGELOG。
- [x] `pnpm verify` 全绿；`pnpm test:e2e` 相关 spec 通过。

## 非目标（不在本卡）

- 不做 L2：摘要、标签建议、语义联想、AI 洞见与 Agent。
- 不做服务端模型代理、共享密钥、后台自动调用、整库上传、流式输出、工具调用。
- 不新增运行时依赖，不改同步协议、schema、迁移与 Worker 路由。

## 实现要点

- 新增：`design/llmCopy.ts`、`domain/ai/{llmConfig,llm,llmCache}.ts`、`domain/prefs/llmPrefs.ts`、`api/llm.ts`、`hooks/useLlm.ts`、`components/SettingsLlm.tsx` 及对应测试。
- 修改：`design/copy.ts`（并入 `LLM_COPY`）、`design/settingsCopy.ts`（smartNextNote）、`design/mapCopy.ts`（mapFootnote）、`components/SettingsPrimitives.tsx`（Switch 支持 disabled）、`components/SettingsSmart.tsx`（挂载 SettingsLlm）、`components/walk/WalkStage.tsx`、`views/CognitiveMapView.tsx`、`components/map/MapDetail.tsx`、`styles/{settings,walk,map}.css`、`domain/walk/guide.ts`、`domain/map/mapInsight.ts`、`e2e/settings-llm.spec.ts`。
- 所有功能调用都先过 `readActiveLlmConfig()`：未开启或配置不完整一律不发请求；测试连接只发固定探针。

## 实际改动与偏差



- 偏差：无。所有改动均为可逆扩展，未触碰用户未提交的既有改动语义。

## 验证

- `pnpm check`
- `pnpm verify`
- `pnpm exec playwright test --config e2e/playwright.config.ts settings-llm.spec.ts settings-smart.spec.ts walk.spec.ts map.spec.ts`
新增设置 › 本地智能 › 大模型增强（可选）入口与 OpenAI 兼容客户端：配置校验/请求响应纯函数/错误分类/本机缓存清理 + 单测；漫步批注与地图解读按需触发并可清缓存；adr-0032 + e2e/settings-llm.spec.ts，verify 全绿。

## 补充修复（2026-12-23）

- 首轮实测「让大模型批注」报「模型返回的内容无法解析」：请求带的 `max_tokens` / `temperature` 会让推理模型或思考模式把额度耗在思考上、`content` 为空；已移除这两个参数（`buildChatBody` 仍可选支持），并把响应解析扩展为兼容 SSE 分片、夹带说明的 JSON 与内联 `<think>` 块。
- 错误码细分为 `bad_response` / `truncated` / `empty_reply` / `invalid_output`，界面给出可行动文案；单测与 `e2e/settings-llm.spec.ts` 已更新并通过。

## 补充优化（2026-12-23）：改名「智能」与表单体验打磨

- 左栏分类「本地智能」更名为「智能」，设置副标题、概览卡标题/说明、事实胶囊与页脚说明同步改为「本机打底，大模型按需增强」，避免接入云端 API 后仍宣称整页不联网；错误文案中的路径改为 `设置 › 智能`。
- 服务商预设按 2026-12 官方文档核对更新：DeepSeek `https://api.deepseek.com` + `deepseek-flash`（另有 `deepseek-v4-pro`，密钥入口 `platform.deepseek.com/api_keys`）；GLM `glm-5.4` / `glm-5.1`；Kimi `kimi-k3.1-pro` / `kimi-k3.1-pro-highspeed`；火山方舟 `doubao-seed-2-2-turbo-261215` / `doubao-seed-2-1-pro-260915`；OpenAI `gpt-5.4-mini` / `gpt-5.4-nano`。
- 表单体验（二次重排）：卡片改为「头部状态区 → 独立表单区 → 底部连接检查区」三段式；服务商与模型双列网格（窄屏折为单列），API 地址与密钥整行铺满，标签在上、控件在下，不再左右错位；常用模型芯片与「常用模型」前缀同排；「获取 API Key」右对齐在密钥标签行内；底部操作条左侧「测试连接」、中间紧贴结果反馈与耗时、右侧「清除大模型缓存」，测试通过且开关未开时就地出现「立即启用」；输入框回车等同点击测试连接。常用模型一键芯片；API 地址下方实时展示实际请求端点；字段级即时校验（首次触碰后才报红，初始只在开关旁给出「填好配置后即可打开」提示）；切换服务商自动换上新地址与模型并清空旧密钥（防误发，带说明反馈）。
- 请求策略：DeepSeek 的 `deepseek-flash` 默认开启思考模式，连接探针与漫步一句话批注显式发送 `thinking: {type: 'disabled'}` 以更快、更省返回；仅 `provider === 'deepseek'` 时发送，其它/自定义端点不带该参数，避免被严格校验的端点拒绝。
- 验证：`pnpm check` 全绿；`e2e/settings-llm.spec.ts`（含新增切换服务商用例）、`settings-smart.spec.ts`、`walk.spec.ts`、`a11y.spec.ts` 通过；浅色截图目检。
