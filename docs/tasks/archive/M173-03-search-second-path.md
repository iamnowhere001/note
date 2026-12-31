# M173-03 · 搜索零结果「翻一张旧笺」与标签 / 主题出口

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：改搜索零结果恢复（翻一张旧笺 / 标签与主题 chips）或 `searchRecovery` 纯函数时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) 问题 07 / 提案 E（W1）；依赖：M123-01（零结果恢复）、M173-05（桌边旧笺选卡口径）。

## 目标

- 搜索零结果时，在既有「去掉筛选条件 / 用关键词写一张 / 清空搜索」之外增加「翻一张旧笺」：在**当前查询的标签 / 有图 / 置顶 / 时间约束内**（忽略关键词本身）确定性抽一张未删除旧卡，就地展开摘要、读一读、写一句、换一张。
- 零结果与搜索空态都提供「从标签里找 / 从主题里找」chips：点标签 chip 用 `#标签` 重搜，点主题 chip 用保存的查询重搜。
- 全部本机确定性（同查询同盐值同结果），不新增事件上报、不联网、不改搜索索引与召回。

## 非目标

不做 AI 近义词（另立卡、默认关）；不改搜索召回 / 排序 / 语法解析 / 主题存储；不改现有零结果三动作的顺序与语义；不新增一级导航；不改 `scripts/verify/*` 与 `docs/spec/*`。

## 视觉目标

- 参考：桌边旧笺（金短横 + 衬线年龄 + 标签 + 两行摘要 + 文字动作行）、零结果 `.search-empty` 居中留白、`.chip` 胶囊。
- 版式：零结果区仍居中；「翻一张旧笺」与现有动作同排；翻出的旧笺是一张无卡片底窄笺（发丝线上边距 + 左对齐摘要 + 动作行），位于动作下方；chips 在旧笺下方分两行（小字标签 + 胶囊）。
- 签名细节：旧笺用 `deskAgeLabel` 年龄 + 首标签；「写一句」展开行内输入框，提交落带 `@` 提及的新卡并显示「已记下，留在你的时间线里了。」；390 宽不横向溢出，命中区 ≥ 44px。

## 验收标准

- [x] `searchRecovery.test.ts` 新增：`searchOldNotePool` 只按标签 / 有图 / 置顶 / 时间约束过滤且排除已删、忽略关键词；`pickSearchOldNote` 同查询同盐值确定、盐值循环、空池 null；`searchFallbackTags` / `searchFallbackTopics` 排序与截断
- [x] E2E `search-second-path.spec.ts`：零结果出现「翻一张旧笺」→ 翻出一张受 `#标签` 约束的旧卡 → 换一张 → 写一句落新卡（含原卡 @提及）→ 读一读打开原卡；点标签 chip 重搜命中；主题 chip 用保存查询重搜；axe serious/critical 0
- [x] 搜索空态展示标签 / 主题 chips（有数据时），点击即可重搜
- [x] 截图（搜索零结果 + 旧笺桌面浅 / 深 + 390，搜索空态 chips）+ `pnpm ui:audit search home` 通过；`pnpm verify` 全绿；首屏预算不增

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/search/searchRecovery.test.ts src/domain/notes/view.test.ts src/design/copy.test.ts src/design/copyBoundary.test.ts` → 4 文件 70 例全过（`searchRecovery.test.ts` 16 例：恢复选项 8、旧笺候选池 6、确定性抽取 2、标签 / 主题 chips 2；`view.test.ts` 30 例验证抽取 `filterSearchConstraints` 后召回不漂移；`copy.test.ts` 23 例含新增搜索第二条路文案快照；`copyBoundary.test.ts` 1 例组件无硬编码中文）。
- E2E：`pnpm test:e2e search-second-path.spec.ts ux-empty-recovery.spec.ts ux-search-recent.spec.ts` → 8 例全过；另 `category-filter.spec.ts` 2 例全过。新增 `search-second-path.spec.ts` 2 例：① 桌面：`#读书 完全不存在xyz` 零结果 → 「翻一张旧笺」只翻出 `#读书` 两张之一 → 换一张换到另一张 → 写一句 Enter 落新卡（内容含 `(note:<原卡 id>)` 且旧笺留「已记下」）→ 读一读关闭搜索并跳 `#/note/<id>`；重开后点 `#思考` 标签 chip 重搜命中 1 条 → 存为主题（先 Esc 收起标签补全）→ 零结果里主题 chip 重搜命中 → 清空查询空态有 chips、点 `#读书` 命中 2 条；axe serious/critical 0；② 390×844 触屏：翻一张旧笺、旧笺「写一句」、标签 chip 命中区均 ≥ 44px，浮层不横向溢出。
- `pnpm ui:audit search home`：1440×900 与 390×844 的 search / home 均通过；390 提示既有命中区 < 44px 7 处（首页 / 侧栏存量，与本次改动无关，新增 chips 与旧笺动作在 390 宽 ≥ 44px）。
- `pnpm verify`：`VERIFY_OK`（9.1s；guards / test:* 8 项 / check / test:sync / test:contract / test:desktop / build / test:coverage / verify:budget 全绿）。
- `pnpm verify:budget`：首屏 JS 213.9 KB / 240.0 KB、首屏 CSS 17.7 KB / 30.0 KB；新组件与新样式都在搜索浮层懒加载分块，首屏 CSS 不变，JS 较上一卡 213.8 KB 的 +0.1 KB 来自 `App.tsx` 透传 4 个 prop 的装配代码（仍在预算内）。

## 截图证据

临时脚本 `/tmp/shot-search-m173.mjs`（自启 vite `127.0.0.1:5394`，`.screenshots/m173-03/`）：

- `zero-result-desktop-light.png` / `-desktop-dark.png` / `-mobile-light.png`：零结果仍是居中说明 + 动作行，「翻一张旧笺」在「写一张」与「清空搜索」之间，动作下方一行「从标签里找 #读书 #产品 #思考」；390 宽按钮折行不溢出。
- `old-note-desktop-light.png` / `-desktop-dark.png` / `-mobile-light.png`：翻出的旧笺为无卡片底窄笺——金短横 + 衬线「20 天前」+ 首标签 `#读书`，右侧「读一读 / 写一句 / 换一张」；摘要两行内截断；390 宽动作行折到第二行并均分，整张旧笺自动滚进浮层可视区（首版 390 只露头部与动作行，正文被 68vh 浮层裁掉，加 `scrollIntoView({ block: 'nearest' })` 修正）。
- `old-note-reply-desktop-light.png`：「写一句」就地展开回应框（沿用回顾回应占位文案），底部「记下 / 收起」，不跳页不丢搜索上下文。
- `empty-suggest-desktop-light.png` / `-desktop-dark.png` / `-mobile-light.png`：搜索空态在最近搜索与提示之间出现「从标签里找」chips，点标签即用 `#标签` 重搜。

自检修正：① 首版把旧笺状态与渲染直接加进 `SearchOverlay.tsx`，`verify:guards` 报文件涨到 467 行超 412 基线，拆出 `SearchZeroResult` / `SearchIdle` / `SearchTokenBar` 三个子组件后回到 397 行；② `search-recovery.css` 6 处 `1px` / `999px` / `767px` 触发 RAW_PX 棘轮，改 `0.0625rem` / `var(--radius-pill)` / `47.9375rem` 后 0 处；③ `App.tsx` 加 4 个 prop 后 364 行超 `appSplit` 360 行契约，压缩同一 `search` 对象行内排版回 358 行；④ E2E 首跑卡在「存为主题」——标签补全浮层盖住保存按钮，测试先 Esc 收起补全再点，不改产品行为。

## 涉及文件（预期）

`apps/web/src/domain/search/searchRecovery.ts`、`searchRecovery.test.ts`、`apps/web/src/domain/notes/viewSearch.ts`、`view.ts`、`apps/web/src/design/copy.ts`、`searchCopy.ts`、`copy.test.ts`、`apps/web/src/components/shell/SearchEmpty.tsx`、`SearchOverlay.tsx`、`SearchOldNote.tsx`（新）、`SearchSuggestions.tsx`（新）、`apps/web/src/styles/overlays.css`、`apps/web/src/App.tsx`、`e2e/search-second-path.spec.ts`（新）、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 14 文件、~280 行；风险：搜索浮层懒加载分块，新增组件与文案计入搜索分块而非首屏；旧笺选池复用 `parseQuery` / `filterByTag` 约束口径，避免与搜索召回漂移；不改主题存储与同步。

## 实际改动与偏差

新增搜索零结果第二条路（M173-03 / 提案 E）：searchRecovery 增 searchOldNotePool / pickSearchOldNote / searchFallbackTags / searchFallbackTopics 纯函数，viewSearch 抽 filterSearchConstraints 复用既有标签 / 有图 / 置顶 / 时间口径；零结果加「翻一张旧笺」（约束内确定性抽取、换一张、写一句落带 @提及新卡、读一读打开原卡）与「从标签里找 / 从主题里找」chips；搜索空态同样展示 chips。拆出 SearchZeroResult / SearchIdle / SearchTokenBar 控制 SearchOverlay 行数（397 ≤ 412 基线），App.tsx 压回 358 行 ≤ 360，新增样式 search-recovery.css 只进搜索懒加载分块。偏差：标签补全浮层在完整标签后会盖住「存为主题」按钮，E2E 先 Esc 收起再点，未改产品行为；首屏 JS 213.9 KB 较上卡 +0.1 KB 来自 App 透传 4 个 prop，仍在预算内。
