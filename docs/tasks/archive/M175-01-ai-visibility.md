# M175-01 · 设置 › 智能顶部状态卡、配置后试用引导、用量月度摘要与自填单价估算、软提醒

档位：M
何时读我：实现或评审 AI 可发现性（体验方案问题 10）时。上游：`design/product-ux-plan-2026-12.md` § W3 / 问题 10；依赖：`llmPrefs.ts`、`usageLedger.ts`、`SettingsLlm.tsx`、`SettingsLlmCacheUsage.tsx`。

## 目标
让「设置 › 智能」一眼看清 AI 处于哪一步，配完知道去哪用、花多少：
1. 顶部状态卡三态：未配置 → `去配置`（滚动到 AI 配置区）/ 已配置未开启 → `去开启` / 已就绪 → 本月 N 次 · 约 M tokens（有自填单价时加约 ¥ 估算）。
2. 配置并开启后一次性试用引导（在卡片菜单点「批注」，或在每日 / 每周回顾里「问一句」），「知道了」后本机记住不再出现。
3. 用量摘要区支持自填单价（元 / 百万 tokens）估算本月花费：不内置价格表、不联网、不算没有 tokens 的请求。
4. 可自设月用量软提醒（次数线）：达到 / 超过只在状态卡与用量区提示，不阻断、无 Toast、无推送。

## 非目标
不做常驻聊天窗、不新增 AI 写文 / 提纲任务、不改协议与 sync、不引入请求外部价格表或汇率、不改 llmPrefs 结构。

## 验收标准（可测）
- [x] `domain/prefs/aiVisibilityPrefs.ts`：`pricePerMillion` / `monthlyRunsAlert` / `guideDismissed` 只存本机，坏值与越界回退/收拢，写入通知订阅
- [x] `domain/ai/usageSummary.ts` 纯函数：`parsePriceInput` / `parseAlertInput` / `summarizeUsage`（估算 = tokens ÷ 1,000,000 × 单价；未设单价或 tokens 为 0 时不给金额；runs ≥ 提醒线即触发）
- [x] `Settings › 智能` 顶部状态卡三态齐全，`去配置` / `去开启` 把 AI 配置区滚进视野；已就绪显示本月次数、tokens 与（若有）估算金额；超提醒线时出软提示
- [x] 开启后出现一次性引导，点「知道了」消失并写入本机，重开设置不再出现；未开启或未配置时不出现
- [x] `AI 缓存与用量` 组内新增「花费估算与月提醒」一行：单价输入（元 / 百万 tokens）与月提醒线（次）即时生效；清空即取消估算 / 提醒
- [x] 单测：prefs、summary、文案函数；E2E：三态 + 引导一次性 + 估算 / 提醒 + 打开智能页与输入单价期间无任何对外网络请求
- [x] 截图浅 / 深；`pnpm ui:audit` 智能页无新增错误；`pnpm verify` 全绿

## 验收证据
- 单测：`aiVisibilityPrefs.test.ts` 5 passed、`usageSummary.test.ts` 5 passed、`aiVisibilityCopy.test.ts` 3 passed。
- E2E：`e2e/settings-ai-status.spec.ts` 2 passed（三态 + 去配置滚动 + 引导一次性；用量摘要 / 估算 ¥2.40 / 软提醒 / 持久化 / 清空即取消；两例外部请求均为空数组）。
- 截图：`.screenshots/M175-01/light-top.png`、`light-budget.png`、`dark-top.png`、`dark-budget.png`、`narrow-top.png`；`pnpm ui:audit settings` → 1440 通过 / 390 通过（命中区提示 7 个，为既有项）。
- 命令：`pnpm verify` VERIFY_OK、`pnpm verify:guards` OK。

## 实际改动与偏差


- 新增 `domain/prefs/aiVisibilityPrefs.ts`（单价 / 提醒线 / 引导已读，仅本机）+ `domain/ai/usageSummary.ts`（解析与估算纯函数）+ `design/aiVisibilityCopy.ts` + 单测；`SettingsAiStatus` 放智能页顶部，`SettingsAiBudget` 并入「AI 缓存与用量」组；`SettingsSmart` 给 `SettingsLlm` 包 `#settings-ai-config` 锚点做滚动。
- 文案 / 样式按既有约定：样式追加在 `smartSettings.css`（全令牌、动效减少时不做平滑滚动、窄屏 44px 命中区）；未改协议 / 同步 / 依赖。
- 偏差：估算只覆盖「本月」总数（未按模型拆分单价）；`pnpm ui:audit` 390 宽命中区提示为设置页既有项，未在本卡清零。
智能设置顶部 AI 状态卡三态、一次性试用引导、本月用量摘要 + 自填单价估算 + 月提醒；单测 + E2E + 截图，无对外请求
