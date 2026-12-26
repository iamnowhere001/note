# M104-09 · 联想・相关挑选 + 标签建议

档位：L
何时读我：改 `domain/ai/{relatedPick,tagSuggest}.ts`、`components/notes/{useRelatedPick,RelatedPickControls,TagSuggestHost,TagSuggestPanel}.tsx`、`views/RelatedDialog.tsx`、卡片「…」菜单 / 标签建议入口、`design/{relatedAiCopy,tagSuggestCopy}.ts` 或 `styles/{related,overlays}.css` 时。上游：M104-02 任务注册表、M104-04 开关 / 缓存；方案 v2 §4.3 / §7.5 / §7.6。

## 目标
- **相关挑选（洞见层）**：相关笔记弹窗右栏头部「让大模型挑一挑」→ 首次发送先出内联预览（发送对象 + 候选数 + 字数）→ 请求 → 右栏按模型挑出的 ≤3 条重排，每条附一句 ≤20 字理由；徽标「大模型筛选」+ 模型名 + 「看本机排序」切回；结果缓存 `note.related.ai.v1.*`（≤50 条按时间淘汰，当前笔记或候选摘要变即失配）。
- **标签建议（洞见层）**：卡片「…」→「建议标签」→ 弹层首次预览后请求 → 1–3 个**已有标签** chip（排除正文已写的标签）；点 chip 才经既有加标签通道加到卡片（可整批撤销），不自动打标签、不缓存结果。
- 注册 `related.pick` / `tag.suggest`（洞见层 90s），接入功能开关、缓存分类、用量桶与校样台；总开关或对应功能关时入口完全不渲染。

## 非目标
不改协议与服务端；不自动改笔记正文 / 自动打标签；不新造标签；不缓存标签建议；不新增运行时依赖。

## 视觉目标
- 参考：纸·墨·金 + M104-07/08 旁注语言。
  1. 相关右栏头部一枚淡金徽标「大模型筛选」+ 小灰模型名 + 文字按钮「看本机排序」；卡片内理由条左金线淡底，在标签后正文前，不抢正文。
  2. 标签建议弹层：摘录 + 提示语 + chip（已点显示 ✓ 与「已加上」并禁用、未点 `#` 可点）+ 模型名 +「看会发出去的内容」折叠；底部沿用「已为 1 条笔记添加 #标签 · 撤销」toast。
  3. 预览 / 错误 / 沉默三态均为右栏内联卡片（相关）或弹层内状态（标签），原列表始终可退；390 宽不溢屏，深色对比一致。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 内核：相关挑选出站 / 契约 / 缓存键与淘汰 / 预览开关；标签建议已有标签集 / 截断 / 契约 | `domain/ai/{relatedPick,tagSuggest}.ts`、`design/{relatedAiCopy,tagSuggestCopy}.ts`（+ 2 test） | 单测 9 例（截断、资格、输出契约、缓存归属与淘汰、预览仅一次） | — |
| 2 | 注册与接入：两任务注册、API 包装、开关 / 显示名 / 缓存分类 / 用量桶、校样台（含候选标签排主笔记） | `domain/ai/{taskRegistry,llmCache,cacheAdmin,playground}.ts`、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy}.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`（+ 测试） | `pnpm check`、注册表 / 缓存 / 校样台测试更新 | 1 |
| 3 | 界面：相关右栏入口 / 预览 / busy / 错误 / 缓存态与理由条、切回本机；标签菜单入口、懒加载弹层冻结输入、chip 点后加标签与 Esc；样式 | `components/notes/{useRelatedPick.ts,RelatedPickControls.tsx,TagSuggestHost.tsx,TagSuggestPanel.tsx,MemoCard.tsx,MemoCardBody.tsx,MemoMenu.tsx,useMemoCardController.ts}`、`domain/tags/tagSuggestOpen.ts`、`views/RelatedDialog.tsx`、`app/{App,AppOverlays}.tsx`、`styles/{related,overlays}.css` | 类型 / 守卫 / `pnpm check`；E2E 全流程 | 1、2 |
| 4 | 证据与收尾：新 E2E、设置 E2E 计数适配、截图自评、overview 更新、任务卡 / CHANGELOG / `close-card` | `e2e/notes-ai-related-tags.spec.ts`、`e2e/settings-llm-{controls,playground}.spec.ts`、`docs/architecture/overview.md` | `pnpm verify`、`pnpm verify:full`、截图自评 | 1–3 |

## 验收标准（可测）
- [x] 相关右栏就绪时显示「让大模型挑一挑」；首次点击出预览（发送对象 / 候选数 / 字数）且零请求，取消不记已读；确认后记 `note.llm.notice.related.v1`，出站 ≤800 字当前笔记 + top 8 候选摘要（各 ≤120 字）并声明只当资料
- [x] 返回 id 必须来自候选、1–3 条、理由 ≤20 字且不重复，未知 id / 超量 / 重复 / 空判 `invalid_output` 给「再试一次」；「无」为沉默回到本机排序并提示；成功后徽标「大模型筛选」+ 模型名 + 每条理由，可「看本机排序」还原
- [x] 命中缓存不再请求；当前笔记或候选摘要变化后旧缓存失配；命名空间 ≤50 条按时间淘汰；`related.pick` 开关关时入口完全消失，仅保留本机排序
- [x] 标签建议菜单项按 `tag.suggest` 开关出现；首次预览取消零请求不记已读；候选只来自已有标签（排除正文已写、≤60 个），出站 ≤1200 字并声明不新造标签；新造标签 / 超量 / 重复 / 空判 `invalid_output`，「无」为沉默
- [x] 点 chip 才调用既有加标签通道（卡片出现该标签 + toast 可整批撤销），已点 chip 禁用并显示「已加上」；不写 `tag.suggest` 缓存；关闭面板后输入冻结不漂移
- [x] 注册表 / 校样台（10 个 chips，两任务为洞见层）与开关页（10 行 = 4 旁注 + 5 洞见 + 1 起草）、缓存分类（8 类，含相关挑选）更新；单测 + E2E + 截图自评；`pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/ai/{relatedPick,tagSuggest}.ts`（+ 2 test）、`design/{relatedAiCopy,tagSuggestCopy,llmTaskCopy,llmControlCopy,llmPlaygroundCopy.test}.ts`、`domain/ai/{taskRegistry,llmCache,cacheAdmin,playground}.ts`（+ 测试）、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`domain/tags/tagSuggestOpen.ts`、`components/notes/{useRelatedPick.ts,RelatedPickControls.tsx,TagSuggestHost.tsx,TagSuggestPanel.tsx,MemoCard.tsx,MemoCardBody.tsx,MemoMenu.tsx,useMemoCardController.ts}`、`views/RelatedDialog.tsx`、`app/{App,AppOverlays}.tsx`、`styles/{related,overlays}.css`、`e2e/{notes-ai-related-tags,settings-llm-controls,settings-llm-playground}.spec.ts`、`docs/architecture/overview.md`、`docs/tasks/{README,M104-09-llm-related-pick-tag-suggest}.md`、`CHANGELOG.md`

## 规模 / 风险
约 36 文件 / 约 1400 行（含测试与 E2E）。风险：`RelatedDialog` / `MemoCard` / `taskRegistry` / `playground` 贴近行数红线（均 ≤400 压行）；标签建议面板打开后冻结输入避免点 chip 触发重请求或清空「已加上」；Esc 用 window capture（点 chip 后焦点离开按钮）；窄屏相关栏头部隐藏标题但保留相关挑选入口（修复：原先整头 `display:none` 会藏掉移动端入口）。

## 验收证据
- 内核单测：`domain/ai/relatedPick.test.ts` 5 例（出站限长与候选 id 列出 / 资格 / 输出契约含沉默 / 缓存键与归属校验及 50 淘汰 / 预览只拦一次）；`tagSuggest.test.ts` 4 例（已有标签集排除与限 60 / 出站截断与不新造 / 输出契约含 `#` 与前缀映射 / 预览只拦一次）；`taskRegistry.test.ts` 新增两任务用例（洞见层、缓存 / 无缓存、未知 id 与新造标签拒、沉默）；`llmPlaygroundCopy.test.ts` 展示名 10 项；`cacheAdmin.test.ts` 相关挑选分类与清理；`pnpm check` 全绿。
- 界面 E2E：`e2e/notes-ai-related-tags.spec.ts` 2 例——① 相关挑选预览取消零请求不记已读 → 确认后徽标 / 模型名 / 理由 / 请求资料与注入声明 → 看本机排序还原 → 再点命中缓存零请求 → 关 `related.pick` 入口消失；② 标签建议菜单项 → 预览取消零请求 → 确认后 chips 只含已有标签（不含正文已写）、请求声明不新造 → 点 chip 加标签 + 可撤销整批、零额外请求 → 重开不缓存 → 关 `tag.suggest` 菜单项消失。`settings-llm-controls.spec.ts`（10 行）、`settings-llm-playground.spec.ts`（chips 10、相关挑选 / 标签建议结果渲染）回归通过。
- 质量门：`pnpm verify` 全绿；`pnpm verify:full` 全绿（见提交记录）。

## 截图证据
- `.screenshots/m104-09/desktop-light-related-preview.png`（1440 浅：右栏内联预览卡「会发送给 DeepSeek（deepseek-flash）· 相关挑选」+ 候选摘要约 66 字 + 发送并挑选 / 取消；头部「让大模型挑一挑」）、`desktop-light-related-pick.png`（1440 浅：徽标大模型筛选 + deepseek-flash + 看本机排序，卡片理由条贴标签下正文上）、`desktop-dark-related-pick.png`（1440 深：同态对比一致）、`mobile-light-related.png`（390 浅：切「相关笔记」页签后头部入口行可见、卡片不溢屏）、`desktop-light-tags-preview.png`、`desktop-light-tags-chips.png`（1440 浅：弹层已点 chip ✓ 已加上 禁用 + 未点 chip 可点、背景卡片与 toast 撤销）、`desktop-dark-tags.png`（1440 深）。
- 自评：① 预览与理由条都在原列表语义内、克制不抢正文，头部徽标 / 模型名 / 切回按钮一行可读；② 标签弹层摘录 + 提示 + chip + 可展开出站内容层次清楚，已点状态与 toast 撤销呼应；③ 390 宽相关栏入口保留、弹层与面板不溢屏，深色对比与浅色一致。

## 实际改动与偏差




- 实际规模：见 git 提交记录。
- 偏差 1（标签写入通道）：chip 点选复用既有 `onAddTagMany([id], name)` 与「已为 1 条笔记添加 #标签 · 撤销」toast，不开独立撤销栈；面板打开时冻结输入快照，点 chip 不触发重请求。
- 偏差 2（窄屏入口）：窄屏相关栏原隐藏整个头部，会一并藏掉相关挑选入口；改为仅隐藏标题、保留右对齐的入口行（移动端截图已补）。
- 偏差 3（Esc 与校样台）：标签弹层 Esc 用 window capture 监听避免点 chip 后焦点落到 body；校样台标签候选先收集再排除主笔记自身标签，确保样例下出现非空候选。
相关挑选 + 标签建议落地：相关右栏可让大模型从 top 8 挑 ≤3 条并附理由（缓存 note.related.ai.v1.*，可切回本机排序），卡片「…」可建议已有标签、点 chip 才经既有加标签通道写入并可撤销（不缓存）；verify:full 全绿。偏差：窄屏相关栏仅隐藏标题保留入口；标签弹层冻结输入、Esc window capture；校样台标签候选排除主笔记。此前整体验收：M104-09 已通过。
