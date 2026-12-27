# M132-01 · AI 错误态读屏语义与通用失败文案对齐

档位：M（跨文档 AI 四面板与周页，纯语义 / 文案对齐）
何时读我：改 AI 入口错误行语义、通用错误文案或新增 AI 任务错误态前。上游：`docs/design/ai-shell-audit.md` P1-3（错误态 role 与文案口径不一）。

## 目标
- 文档 AI 四面板（选区问、文档问答、要点、润色）错误行 `role="alert"` → `role="status"` + `aria-live="polite"`，与批注 / 地图 / 相关挑选 / 标签建议同一读屏语义，避免报错抢读。
- 通用 `invalid_output` 文案「模型这次没有给出合格的提问」去掉「提问」限定（文档要点 / 润色 / 地图等并非提问任务），改为对全部任务成立的一句话；相关挑选 / 标签建议继续保留各自任务专属文案。
- 本周一页失败行不再固定覆盖为 `WP.error`，改显示 `llmErrorText` 的真实原因（鉴权 / 限流 / 网络等），与批注、文档面板口径一致。

## 非目标
- 不改请求流程、错误码集合、重试按钮与布局；不做请求取消（待拍板③）；不改非 AI 区域（表单校验、备份导入等）的 `role="alert"`。

## 验收标准（可测）
- [x] 4 个文档 AI 组件错误行改为 `role="status"` + `aria-live="polite"`，无 `role="alert"` 残留。
- [x] `LLM_COPY.llmErrInvalidOutput` 改为任务中立文案；`relatedAiCopy` / `tagSuggestCopy` 专属文案不动。
- [x] `WeeklyPage` 错误行显示 `error`（`llmErrorText`）并移除不再引用的 `WP.error`。
- [x] 相关 E2E（`docs-ai-selection / docs-ai-digest-qa / docs-ai-polish / weekly-page`）通过。
- [x] `pnpm verify` 通过。

## 涉及文件（预期）
`apps/web/src/components/docs/ai/{DocAskDrawer,DocQaPanel,DocDigestDrawer,DocPolishPanel}.tsx`、`components/review/WeeklyPage.tsx`、`design/{llmCopy.ts,weeklyPageCopy.ts}`、任务卡。

## 规模 / 风险
约 8 文件 / 约 20 行。风险：低——仅读屏角色与文案，无流程变化。

## 实际改动与偏差


- 文档 AI 四面板（`DocAskDrawer / DocQaPanel / DocDigestDrawer / DocPolishPanel`）错误行统一为 `role="status" aria-live="polite"`。
- `LLM_COPY.llmErrInvalidOutput` 改为「模型这次没给出合格的结果，再试一次。」；`relatedAiCopy` / `tagSuggestCopy` 任务专属文案未动。
- `WeeklyPage` 错误行改显 `error`（`llmErrorText` 真实原因），删除不再引用的 `WP.error`。
- 偏差：无专门失败态新增单测（改的是读屏角色与文案，E2E 走成功路径回归）；`pnpm verify` 与 4 个相关 E2E 覆盖无回归。

## 验收证据
- 静态核对：`apps/web/src/components/{docs/ai,review,notes,map}` 下 AI 组件已无 `role="alert"`（仅剩非 AI 表单校验与删除确认）。
- `pnpm check` 0 warning / 0 error；`pnpm verify` VERIFY_OK。
- E2E：`docs-ai-selection`、`docs-ai-digest-qa`、`docs-ai-polish`、`weekly-page` 4 个 spec 7 passed。
AI 错误态对齐：文档四面板错误行改 role=status、通用 invalid_output 文案中立化、本周一页显示真实失败原因
