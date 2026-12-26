# M104-07 · 文档 AI 只读②：文档要点 + 文档问答

档位：L
何时读我：改 `domain/docs/ai/{docChunks,digest,docQa}.ts`、`components/docs/ai/{DocAskHost,DocDigestDrawer,DocQaPanel}.tsx`、`design/docAiCopy.ts`、`styles/docs/doc-ai.css` 或文档只读 AI 任务（`doc.digest` / `doc.qa`）时。上游：M104-06 文档 AI 宿主与抽屉、M104-02 注册表、M104-03 校样台、M104-04 开关与缓存分类；方案 v2 §4.3 / §7.3 / §7.5。

## 目标
- **文档要点**：文档页「⋯」→「用大模型提炼要点」→ 同款右侧抽屉：3–5 条要点（每条 ≤40 字，非 JSON）；出站只带标题 + 截断正文（≤4000 = 前 2400 + 中略 + 后 1600）；缓存 `note.doc.ai.v1.<docId>.<hash>.digest`（50 条按 at 淘汰）。
- **文档问答**：阅读页文末「问问这篇文档」输入框 + 2 个建议问句 chips；本机按 Markdown 标题切块（每块 ≤800）并检索 top 3（总 ≤2400）连同问题出站；答案 ≤300 字，带可点 `[§ 标题]` 引用 chip（点击滚到正文对应小节并短暂高亮）；依据不足固定句「文档里没有提到。」；答案下注「依据：本机检索的 N 段」；v1 不缓存回答。
- 两处入口各自跟随任务开关 + 总开关，未就绪完全不渲染；共用首次发送预览（每设备一次 `note.llm.notice.doc.v1`）；不写文档、不改正文、不走服务端。
- 注册 `doc.digest`（洞见层 90s，带缓存）与 `doc.qa`（洞见层 90s，无缓存），接入开关 / 显示名 / 缓存分类 / 校样台。

## 非目标
不做「插入到文末」与润色替换（M104-08）；不缓存问答回答；不新增 ADR（写入类边界放 M104-08）；校样台示例素材对 `doc.qa` 的自动禁用不在本卡。

## 视觉目标
- 参考：M104-06 旁注抽屉规格 + 纸·墨·金。
  1. 要点抽屉：衬线标题「文档要点」，金边小徽标「大模型提炼」+ 模型名灰 mono，要点用金圈序号 + 正文列表（非 JSON）。
  2. 文末问答：发丝线上分隔，标题与建议问句 pill 一行；答案卡左金线、正文衬线行距舒展，引用 chip 为金底 inline pill，依据注脚下 monospace 小字。
  3. 390 宽底部半屏抽屉与问答卡不横向溢出；深色下金线、徽标、chip 对比一致。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 内核：分块 / 检索 / 要点与问答提示词 / 输出契约（含反例）/ 要点缓存 / 依据不足判沉默 | `domain/docs/ai/{docChunks,digest,docQa}.ts`、`design/docAiCopy.ts`（+ 测试） | 单测 12 例（分块与截断、top3、要点 JSON 正反例与缓存淘汰、问答引用校验 / 依据不足 / 拆段） | — |
| 2 | 注册与接入：`doc.digest` / `doc.qa`、API 包装、开关 / 显示名 / 缓存分类 / 校样台（要点列表与问答正文渲染） | `domain/ai/{taskRegistry,cacheAdmin,playground}.ts`、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy,llmPlaygroundCopy}.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`styles/settings/llm-playground.css`（+ 测试） | `pnpm check` 全绿；注册表 / 缓存分类 / 校样台文案测试更新 | 1 |
| 3 | 界面：宿主扩展（菜单项 + 文末问答节点）、要点抽屉、问答面板、DocPage 接线（保持 ≤400 行）、样式 | `components/docs/ai/{DocAskHost,DocDigestDrawer,DocQaPanel}.tsx`、`components/docs/DocPage.tsx`、`styles/docs/doc-ai.css` | 类型 / 守卫 / oxlint；E2E 全流程 + 开关关闭 + 空文档 | 1、2 |
| 4 | 证据与收尾：新 E2E、既有设置 E2E 计数适配、截图自评、overview 同行更新、任务卡 / CHANGELOG / `close-card` | `e2e/docs-ai-digest-qa.spec.ts`、`e2e/settings-llm-{controls,playground}.spec.ts`、`docs/architecture/overview.md` | `pnpm verify`、`pnpm verify:full`、截图自评 | 1–3 |

## 验收标准（可测）
- [x] 文档「⋯」菜单在 `doc.digest` 就绪时多出「用大模型提炼要点」；打开抽屉首次发送先出预览（含服务商、模型、截断后字数），确认后请求并写 `note.doc.ai.v1.*.digest`；再开命中缓存零请求；抽屉只列 3–5 条要点，不显示 JSON，不改正文
- [x] 要点输出契约：恰好 3–5 条、每条 ≤40 字、互异；围栏 / 编号宽容提取；无 `{` 时沉默词判 silence；非法 JSON / 条数不足 / 超长 / 重复判 `invalid_output`（行内报错 + 再试一次）
- [x] 阅读页文末渲染「问问这篇文档」：2 个建议问句 chips + 输入框；本机按标题切块（≤800 / 块）、top 3（总 ≤2400）出站，出站带真实分块标题并以资料包裹
- [x] 问答输出契约：≤300 字、至少 1 个 `[§ 标题]` 且标题必须逐字来自传入分块；伪造标题 / 无引用 / 超长判 `invalid_output`；依据不足固定句「文档里没有提到。」判 silence 并原样显示；答案拆成正文 + 可点引用 chip，点击滚到对应小节并高亮，答案下注实际段数
- [x] 问答首次发送同样先预览；空文档时问答区显示空态（不渲染输入框）、要点抽屉显示空态且不发请求；关掉总开关或对应功能开关后菜单项与问答区都不渲染；v1 问答不写缓存
- [x] 注册表 / 缓存分类（`note.doc.ai.v1.*.digest` 归「文档要点」）与校样台（7 个任务 chips，要点渲染为列表、问答渲染为正文）；单测 + E2E + 截图自评；`pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/docs/ai/{docChunks,digest,docQa}.ts`（+ 3 个 test）、`design/docAiCopy.ts`、`domain/ai/{taskRegistry,cacheAdmin,playground}.ts`（+ 测试）、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy,llmPlaygroundCopy}.ts`（+ test）、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`styles/settings/llm-playground.css`、`components/docs/ai/{DocAskHost,DocDigestDrawer,DocQaPanel}.tsx`、`components/docs/DocPage.tsx`、`styles/docs/doc-ai.css`、`e2e/{docs-ai-digest-qa,settings-llm-controls,settings-llm-playground}.spec.ts`、`docs/architecture/overview.md`、`docs/tasks/{README,M104-07-doc-ai-digest-qa}.md`、`CHANGELOG.md`

## 规模 / 风险
约 29 文件 / 约 1300 行（含测试与 E2E）。风险：`DocPage` 仅允许 ≤400 行（新增两行后压缩空行保持 399）；引用滚动用阅读态真实标题类 `.docs-heading` 而非 `<h1>`；`doc.qa` 的校样台示例素材仍共用示例正文（方案要求禁用示例待后续补齐）；文档 AI 命名空间共用 50 条上限，要点与选区同池淘汰（均按 at）。

## 验收证据
- 内核单测：`src/domain/docs/ai/docChunks.test.ts` 5 例（标题分节 / 重复标题序号 / 围栏不切 / 超长切块 / 4000 截断 / top3 与总上限 / 建议问句）；`digest.test.ts` 3 例（提示词与缓存键、JSON 正反例、缓存校验与 50 条淘汰）；`docQa.test.ts` 4 例（分块注入、引用校验正反例、依据不足变体、拆段与依据注脚）；`taskRegistry.test.ts` 新增 `doc.digest` / `doc.qa` 2 例；`cacheAdmin.test.ts` 分类数 7 与 `.digest` 归属；`llmPlaygroundCopy.test.ts` 展示名 7 项；`pnpm check` 全绿。
- 界面 E2E：`e2e/docs-ai-digest-qa.spec.ts` 2 例——① 菜单 → 要点抽屉首次预览 → 确认 → 3 条要点（非 JSON）/模型名/写 `.digest` 缓存/Esc 关闭再开零请求 → 问答输入 → 引用 chip `§ 回看` + 依据 2 段 → 点 chip 出现 `.doc-qa-flash` → 依据不足固定句且无答案卡；② 问答首次预览（取消不请求 / 确认后作答）→ 新建空文档问答空态与要点空态零请求 → 关闭 `doc.digest` / `doc.qa` 开关重载后问答区与菜单项都不渲染。`settings-llm-controls.spec.ts`（功能行 7 = 4 旁注 + 3 洞见，新开关默认开）、`settings-llm-playground.spec.ts`（chips 7、要点列表 3 项、问答正文）回归通过。
- 质量门：`pnpm verify` 全绿；`pnpm verify:full` 全绿（见卡尾）。

## 截图证据
- `.screenshots/m104-07/desktop-light-digest.png`（1440 浅：右侧要点抽屉金圈序号 3 条 + 徽标 / 模型名，文末「问问这篇文档」建议问句与输入框）、`desktop-dark-qa.png`（1440 深：答案卡左金线 + 两个 inline 引用 chip + 依据 3 段）、`mobile-light-digest.png`（390 底部半屏抽屉）、`mobile-light-qa.png`（390 问答答案卡与 chip 换行不溢出）。
- 自评：① 要点与问答沿用抽屉 / 金线 / 徽标同一语言，正文区不被遮挡；② 深色下金线、chip、依据注脚层次清楚；③ 390 宽输入框与「问」按钮同行、答案卡不横向滚动。

## 实际改动与偏差


- 实际规模：见 git 提交记录。
- 偏差 1（校样台示例禁用）：方案要求「文档问答不支持示例素材」，本卡未改校样台示例下拉，`doc.qa` 仍共用示例正文并自动取 top 3，留待后续卡补齐。
- 偏差 2（命名空间共享 50 条）：`doc.digest` 与 `doc.selection` 共用 `note.doc.ai.v1.*` 与 50 条上限（按 at 淘汰），缓存分类仍按后缀分开统计；方案未要求独立配额。
- 偏差 3（引用定位）：阅读态标题渲染为 `.docs-heading[data-depth]`，滚动定位与高亮针对该类元素；「开头 / 正文」与续块（续N）兜底到正文首尾或同名标题。
文档 AI 只读② 落地：文档要点（3–5 条要点，JSON 宽松校验，缓存 note.doc.ai.v1.*.digest）+ 文末文档问答（本机切块 top 3、引用 chip 可点定位、依据不足固定句、v1 不缓存）；两处入口跟随各自任务开关，注册 doc.digest/doc.qa 并接入缓存分类与校样台。
