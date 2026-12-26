# M104-06 · 文档 AI 只读①：选区问 AI

档位：L
何时读我：改 `domain/docs/ai/selectionAsk.ts`、`design/docAiCopy.ts`、`components/docs/ai/*`、`components/docs/editor/{EditorOverlays,WysiwygOverlays,WysiwygEditor,selectionBar}.ts*`、`styles/docs/doc-ai.css` 或文档 AI 缓存 / 旁注抽屉时。上游：M104-02 注册表、M104-03 校样台、M104-04 开关与缓存分类；审定方案 v2 §4.3 / §5.3 / §6 / §7.3。

## 目标
- 阅读态在文档正文里选中一段（≥10 字）→ 选区上方浮条「用大模型看这段」；编辑态选区浮条右侧同款按钮（仅大模型就绪时渲染）。
- 点开右侧「旁注」抽屉（桌面 320px，移动端底部半屏）：选区快照 + 三个动作 **解释 / 反问 / 找相关卡片**。
- 解释：一句 ≤120 字白话；反问：一句 ≤45 字以问号结尾；找相关卡片：模型只给 3 个关键词 + ≤45 字一句，卡片由**本机联想召回**（候选 = 页面已加载且未删除的笔记，最多 3 条，可点跳卡片页）。
- 首次发送先预览（每台设备一次，`note.llm.notice.doc.v1`）；抽屉底部可展开查看会发出去的内容；出站只带文档标题 + 选区（≤1200 字：前 800 + 中略 + 后 400）。
- 缓存 `note.doc.ai.v1.<docId>.<hash>.<action>`（哈希含文档标题 + 选区），命名空间最多 50 条按 at 淘汰；可单条 / 按文档 / 按分类 / 全部清除；不写文档、不改正文、不走服务端。

## 非目标
不做文档要点 / 问答（M104-07）、润色 / 要点插入（M104-08）；不发送全文或上下文笔记、不自动联想发请求；不改选区浮条既有格式按钮顺序与样式菜单。

## 视觉目标
- 参考：批注页边朱批（金线 + 衬线正文）与既有历史抽屉规格。
  1. 「旁注」抽屉白纸右栏：衬线标题 + 选区快照左金线次色正文；三个动作 chip 一行排开、当前项染金底。
  2. 结果区「大模型提炼」金边小徽标 + 模型名灰 mono，正文用衬线 1rem；找相关卡片的关键词为纸底 pill，卡片条目为细边按钮带百分比。
  3. 390 宽底部半屏圆角上浮，动作 chip 不换行溢出；深色下金线与徽标对比一致。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 内核：截断 / 资格 / 三动作提示词 / 输出契约（含反例）/ 缓存读写与 50 条淘汰 / 首次发送提示 | `domain/docs/ai/selectionAsk.ts`、`design/docAiCopy.ts`（+ 测试） | 单测 9 例：截断、契约正反例（非问句 / 超长 / 关键词不合法 / 注入）、缓存分动作与淘汰 | — |
| 2 | 注册与接入：注册 `doc.selection`（旁注层 60s fastThinking）、API 包装、开关 / 显示名 / 层标签 / 缓存分类 / 清理前缀 / 校样台 | `domain/ai/{taskRegistry,cacheAdmin,playground,llmCache}.ts`、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy}.ts`（+ 测试） | `pnpm check` 全绿；注册表 / 缓存分类 / 校样台文案测试更新 | 1 |
| 3 | 界面：阅读态浮条 + 抽屉（`DocAskHost` / `DocAskLauncher` / `DocAskDrawer` 懒加载）、编辑态浮条按钮、样式 | `components/docs/ai/*`、`components/docs/DocPage.tsx`、`components/docs/editor/*`、`styles/docs/doc-ai.css`、`styles/docs.css` | 类型 / 守卫 / oxlint；E2E 全流程 + 开关关闭 | 1、2 |
| 4 | 证据与收尾：新 E2E、既有设置 E2E 计数适配、截图自评、overview 同行更新、任务卡 / CHANGELOG / `close-card` | `e2e/docs-ai-selection.spec.ts`、`e2e/settings-llm{,-controls,-playground}.spec.ts`、`docs/architecture/overview.md` | `pnpm verify`、`pnpm verify:full`、截图自评 | 1–3 |

## 验收标准（可测）
- [x] 阅读态选中 `.docs-paper` 内 ≥10 字出现「用大模型看这段」浮条；未选中 / 选区在正文外 / 太短不出现；编辑态选区浮条在就绪时多出同款按钮，并带出选区文本
- [x] 抽屉三种动作：解释 / 反问 / 找相关卡片；首次发送先出预览（含服务商、模型、动作与字数），确认后发请求并写缓存；「看会发出去的内容」可展开看到标题 + 选区（资料包裹）
- [x] 输出契约：解释 ≤120 字、反问 ≤45 字且以问号结尾、相关卡片恰好 3 个互异 1–8 字关键词 + ≤45 字一句；沉默词判 silence；非问句 / 超长 / 关键词不合法 / 非 JSON 判 invalid_output（行内提示 + 再试一次）
- [x] 找相关卡片只在本机召回（候选来自已加载未删除笔记，最多 3 条带百分比），点条目跳到 `#/note/<id>`；换动作互不覆盖缓存，切回已问过的动作零请求命中
- [x] 缓存命名空间 `note.doc.ai.v1.*` 归「文档选区」分类可清、全部清除不碰其它键；关掉总开关或「文档选区问 AI」开关后浮条、抽屉、编辑态按钮都不渲染
- [x] 单测 + E2E（阅读态全流程 / 编辑态入口 / 关开关）；截图自评 1440 浅 / 深 + 390；`pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/docs/ai/selectionAsk.ts`（+ test）、`design/docAiCopy.ts`、`domain/ai/{taskRegistry,cacheAdmin,playground,llmCache}.ts`（+ 测试）、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy,llmPlaygroundCopy.test}.ts`、`components/docs/ai/{DocAskHost,DocAskLauncher,DocAskDrawer}.tsx`、`components/docs/DocPage.tsx`、`components/docs/editor/{selectionBar,EditorOverlays,WysiwygOverlays,WysiwygEditor,DocEditor}.ts(x)`、`styles/docs/{doc-ai.css,docs.css}`、`e2e/{docs-ai-selection,settings-llm,settings-llm-controls,settings-llm-playground}.spec.ts`、`docs/architecture/overview.md`、`docs/tasks/{README,M104-06-doc-ai-selection}.md`、`CHANGELOG.md`

## 规模 / 风险
约 26 文件 / 约 1100 行（含测试与 E2E）。风险：阅读态选区浮条在触屏与键盘选词下的定位（用 `selectionchange` + rAF 节流，位置夹在视口内）；编辑态新增按钮让选区浮条更宽（390 下沿用既有 `max-width` 不溢出）；`DocPage` 只允许 +3 行（399 行），新逻辑收在 `DocAskHost`；文档 AI 缓存随文档删除不强制清（命名空间 50 条按 at 自动淘汰，另有 `removeDocAiForDoc` 供后续调用）。

## 验收证据（L 档必填）
- 内核单测：`src/domain/docs/ai/selectionAsk.test.ts` 9 例（截断 1200 / 资格 10 字 / 三动作提示词差异与资料包裹 / 缓存键失配 / 解释·反问·相关卡片正反例 / 缓存分动作、坏值拒读、按文档清、50 条淘汰 / 首次发送提示与摘要）；`taskRegistry.test.ts` 新增 `doc.selection` 用例；`cacheAdmin.test.ts`、`llmPlaygroundCopy.test.ts` 分类与展示名断言更新；`pnpm check` 全绿（191 用例 + oxlint 0）。
- 界面 E2E：`e2e/docs-ai-selection.spec.ts` 2 例——阅读态选段 → 浮条 → 抽屉 → 解释（首次预览 → 确认 → 徽标 / 模型名 / 展开发送内容 / 写 `.explain` 缓存）→ 反问（不再预览）→ 找相关卡片（3 个关键词 chip + 本机召回 1 条 96% + 点开跳 `#/note/`）→ 换回解释零新增请求；编辑态 `Meta+A` 选区浮条出现入口 → 打开抽屉 → 写 `note.llm.taskFlags` 关闭后重载入口与浮条均不渲染。`settings-llm*.spec.ts`、`docs-editor-inline-format`、`docs-edit-entry-chrome` 回归通过。
- 质量门：`pnpm verify` 全绿；`pnpm verify:full` 全绿（见卡尾）。

## 截图证据（UI / 样式卡必填）
- `.screenshots/m104-06/desktop-light-explain.png`（1440 浅：选中段落 + 「用大模型看这段」浮条 + 右侧旁注抽屉：衬线标题、金线选区快照、三动作 chip、金边徽标 + 模型名 + 衬线正文）、`desktop-dark-related.png`（1440 深：相关卡片三关键词 pill + 「想起的卡片」细边条目 96%）、`mobile-light-reflect.png`（390 浅：底部半屏圆角抽屉、反问选中、问句结果）。
- 自评：① 抽屉与文档正文互不遮挡（正文区仍可见选中高亮与浮条），「旁注」与正文衬线字体统一；② 深色下金线、徽标、关键词 pill、卡片百分比层次清楚；③ 390 宽底部半屏不横向溢出、动作 chip 一行排开，结果行距舒展。

## 实际改动与偏差



- 实际规模：见 git 提交记录。
- 偏差 1（找相关卡片的召回池）：未使用 `getRelatedPool()`（生产代码里没有写入点），改为由 `DocPage` 已加载的 `notes`（剔除已删除）经 `DocAskHost` 传入抽屉，本机 `findRelatedMatches` 取前 3，零新增请求。
- 偏差 2（功能开关粒度）：按注册表逐任务一行（M104-06 起功能分组多出「文档选区问 AI」），与方案稿单列「文档 AI」一项不同；保持「按注册任务粒度」的既有开关模型，设置 E2E 计数同步为 5 行（4 旁注 + 1 洞见）。
- 偏差 3（无新 ADR）：文档 AI 只读能力按任务卡与方案 v2（仓库外）记录，缓存前缀 / 契约写进 overview 与任务卡；复核相关边界变更的 ADR 放在 M104-08（起草）统一新建。
文档选区问 AI 落地：阅读态浮条 + 编辑态浮条按钮 + 右侧旁注抽屉（解释 / 反问 / 找相关卡片本机召回），缓存 note.doc.ai.v1 按文档 + 选区哈希 + 动作分槽；doc.selection 接入注册表、开关、缓存分类与校样台。
