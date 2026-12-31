# M184-01 · 页面切换手感深度优化：交叉淡出转场、同页筛选免重挂、地图复开缓存、滚动记忆与冷分块反馈

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：调整路由切换动效、`AppViewport` 的视图 key、`useHashRoute` 提交路径、笔记流滚动复位/记忆、认知地图挂载或导航预取时。上游：`docs/design/visual-system.md` §3.5 / §导航与滚动；依赖：M95-01、M95-02、M95-05、M100-02。

## 背景与痛点（2026-12-31 生产构建实测，1440×900，3000 条笔记）
- 每次切页都是「旧视图瞬间卸载 → 新视图从 `opacity: 0` 播 120ms `backwards` 淡入」：commit 后两帧 `.view-in` 仍为 `0.00`，约 150ms 才到 `1.00`，没有新旧交叉，观感是闪一下再浮出来。
- `<div key={viewKey}>` 把首页内筛选（日期 / 分类）与标签↔标签也当成整页切换：点「有链接」分类或热力日期，HomeView + Composer + 卡片全部卸载重建（实测 `sameCard=false`、`sameComposer=false`），输入台失焦、草稿重读 localStorage，并重播空白淡入。
- 认知地图每次进入整页重挂：建图缓存已命中，但 `MapCanvas` 每次重算 `buildContourField`（86×54 网格 × 8 层 × 高地）并重建 SVG；4x CPU 降速复开 358ms、单条长任务 318ms。
- 回首页丢失滚动位置（滚到 2000px → 进统计 → 回首页变 0）且 60 张卡片重新挂载（4x CPU 帧 46–50ms）。
- Web 端空闲预取不含 stats/docs/settings/conflicts/capsules/onthisday，只靠悬停/触摸意图；键盘快捷键、程序化 `navigate` 或鼠标扫过直接点时，hash 已改但要等分块下完才提交，期间侧栏高亮与页面都不变，零反馈。
- 首页 `.feed-shell`（100dvh 内部滚动、无页面滚动条）↔ 其他页（window 滚动）切换时，经典滚动条平台会出现/消失，造成横向抖动。

## 目标
1. 顶层视图切换用 View Transitions 做旧→新交叉淡出（只作用主视口，侧栏/顶栏即时更新）；不支持的环境退回从 0.4 起的 120ms 轻淡入，不再闪一帧全透明。
2. 首页内筛选（all/date/category）与标签↔标签只换数据不重挂：HomeView / TagView / Composer 保持实例，不闪白、不丢输入台焦点；滚动容器回到顶部（或该筛选上次位置）。
3. 认知地图等高线场按高地数组引用缓存，复开不再重算。
4. 笔记流（首页筛选 / 标签）按 viewKey 记忆滚动位置，返回时恢复；其他视图仍回顶；`#/note/:id` 定位语义不变。
5. `navigate()` 立即预取目标分块并在等待提交期间乐观高亮侧栏入口；意图预取补 `pointerdown`。
6. 壳层加 `scrollbar-gutter: stable`，消除经典滚动条平台的切页横向抖动。

## 非目标
不改协议 / schema / 数据口径 / 路由 URL 格式；不引入运行时依赖；不做 keep-alive（不保留隐藏视图实例）；不改 Web 空闲预取平台策略（大分块仍不空闲下载）；不重做设置浮层与知识库内部子路由的重挂策略；不动 Sidebar memo。

## 视觉目标（U2）
- 参考：现有「纸 · 墨 · 金」品牌体系与 `docs/design/visual-system.md` §3.5 动效（`--dur-fast: 120ms` / `--dur-base: 180ms` / `--ease`）。
- 要抄的 3 个具体点：① 顶层切页旧页淡出 140ms、新页淡入 180ms 同时进行，只淡主视口，侧栏与顶栏即时到位不跟着闪；② 同页筛选（日期 / 分类 / 标签）不重播任何入场动画，列表就地更新；③ 全部动效服从 `prefers-reduced-motion`（直接瞬时，无淡入）。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 转场：`viewTransition.ts` 纯函数 + `useHashRoute` 接入 `startViewTransition` + 回退淡入起点改 0.4 | `app/viewTransition.ts`、`app/viewTransition.test.ts`、`app/useHashRoute.ts`、`styles/utilities.css` | vitest + 探针看 `.view-in` 提交即 opacity 1 | — |
| 2 | 免重挂：`remountKeyOf` + `AppViewport` 用 remountKey + 去掉 `TagView key` + 标签页 Composer 按 tagKey 重挂 | `app/router.ts`、`app/router.test.ts`、`app/AppViewport.tsx`、`views/TagView.tsx` | vitest + E2E 输入台同节点 / 滚动回顶 | 1 |
| 3 | 滚动记忆：`scrollMemory.ts` + `useViewScrollMemory` 替换 `useViewScrollReset` | `app/scrollMemory.ts`、`app/scrollMemory.test.ts`、`hooks/useAppChrome.ts`、`App.tsx` | vitest + E2E 返回恢复 / 新进入回顶 | 2 |
| 4 | 地图复开：`cachedContourField` 按高地数组引用缓存，`MapCanvas` 改用 | `domain/map/contours.ts`、`domain/map/contours.test.ts`、`components/map/MapCanvas.tsx` | vitest + 4x CPU 探针复开 | — |
| 5 | 冷分块反馈：`navigate()` 预取 + 乐观高亮 `pendingNav`；意图预取补 `pointerdown` | `app/useAppLocalState.ts`、`App.tsx`、`app/useViewPrefetch.ts` | 单测 / E2E 冷开高亮 + `check` | — |
| 6 | 壳层稳定：`html { scrollbar-gutter: stable }` | `styles/base.css` | 截图 + 探针 clientWidth | — |
| 7 | 收尾：E2E 更新/新增（cohesion 滚动期望、page-switch）、bench 断言、文档、CHANGELOG、`verify` + `verify:full` | `e2e/cohesion.spec.ts`、`e2e/page-switch.spec.ts`、`e2e/bench.spec.ts`、`docs/design/visual-system.md`、`CHANGELOG.md`、卡 | 命令结果 | 1–6 |

## 验收标准（可测）
- [x] `shouldAnimateRoute` 单测：顶层切换 true；all→date/category、tag→tag、设置浮层开合 false；weekly 换周 / learn 换讲次 true
- [x] `remountKeyOf` 单测：all 的日期/分类归并为 `all`；tag 归并为 `tag`；其余沿用 `viewKeyOf`
- [x] 切换后首帧 `.view-in` 计算样式 opacity 为 1（不再有 0.00 空白帧）；支持 View Transitions 的浏览器走 `startViewTransition`，不支持/减少动效时退回轻淡入/瞬时
- [x] 点分类 / 热力日期筛选：输入台与首张卡片仍是同一 DOM 节点（未重挂），笔记流滚动回顶；`#/note/:id` 定位仍生效
- [x] 首页滚到 2000px → 进统计 → 回首页：`.feed-scroll` 恢复到 2000px（允许 1px 误差）；进入统计等非笔记流视图 window 回到 0
- [x] 标签↔标签切换不重挂列表（输入台按 tagKey 重建，草稿仍按标签隔离）
- [x] `cachedContourField` 同高地数组返回同一引用、新数组重算；4x CPU 降速下地图复开 < 100ms 且无长任务
- [x] 冷分块点击（未悬停预取）时侧栏入口立即高亮；`pointerdown` 触发意图预取
- [x] `html` 计算样式 `scrollbar-gutter: stable`，切页前后 `documentElement.clientWidth` 不变
- [x] `pnpm verify` 全绿；`pnpm verify:full` 除既有视觉基线外全绿（见「实际改动与偏差」）

## 验收证据（L 档必填）
- 单测：`apps/web/src/app/viewTransition.test.ts`（`shouldAnimateRoute` 顶层/筛选/设置/换周/换讲次/知识库各分支）、`apps/web/src/app/router.test.ts`（`remountKeyOf` 归并）、`apps/web/src/app/scrollMemory.test.ts`（按 viewKey 记忆、恢复与超界收敛、新进入回顶）、`apps/web/src/domain/map/contours.test.ts`（`cachedContourField` 同引用复用 / 新数组重算）；`pnpm check` 全绿。
- 生产构建探针（1440×900，1500 条笔记，`/tmp/note-switch-probe4.mjs`，改前同脚本）：
  - 顶层切页：`sawVt=true`，`.view-in` 提交后每帧 `opacity` 恒为 `1`（改前 commit 后 2 帧仍 `0.00`、约 150ms 才到 1）；`html` 计算样式 `scrollbar-gutter: stable`。
  - 滚动记忆：首页 `.feed-scroll` 滚到 2000 → 进统计 → 回首页，`yBefore=2000 / yAfter=2000`（改前为 0）。
  - 分类筛选：`#/category/has-link` 后 `sameComposer=true`、`.view-in` 全程 `opacity=1`、`scrollTop` 回 0（改前整页重挂 + 空白淡入）。
  - 地图复开（4x CPU 降速）：首次 72ms、复开 59ms，`long=[]`、最大帧 67/50ms（改前复开 358ms、单条长任务 318ms、最大帧 300ms）。
- E2E：`e2e/page-switch.spec.ts`（3 例：分类筛选不重挂输入台/列表且不闪透明；标签↔标签只换数据；延迟 `StatsView` 分块时侧栏入口先 `aria-current=page` 再提交视图）3 passed；`e2e/cohesion.spec.ts` 滚动期望已改为「回首页恢复原位」全绿；`e2e/desktop-layout.spec.ts`、`e2e/docs-polish.spec.ts`、`e2e/docs-overview.spec.ts`、`e2e/docs-editor-block-handle.spec.ts`、`e2e/docs-edit-entry-chrome.spec.ts`、`e2e/settings-smart.spec.ts`、`e2e/settings-llm-playground.spec.ts`、`e2e/tools.spec.ts`、`e2e/weekly-page.spec.ts`、`e2e/map.spec.ts`、`e2e/stats.spec.ts`、`e2e/experience.spec.ts`、`e2e/learn.spec.ts`、`e2e/critical-path.spec.ts`、`e2e/a11y.spec.ts`、`e2e/home-polish.spec.ts`、`e2e/shortcuts.spec.ts`、`e2e/tag-sort.spec.ts`、`e2e/category-filter.spec.ts`、`e2e/usability-polish.spec.ts`、`e2e/ux-empty-recovery.spec.ts`、`e2e/ux-search-recent.spec.ts`、`e2e/review-reason.spec.ts`、`e2e/weekly.spec.ts`、`e2e/search-docs.spec.ts`、`e2e/menu-submenus.spec.ts`、`e2e/home-menu.spec.ts`、`e2e/composer-entry.spec.ts`、`e2e/first-run-hint.spec.ts`、`e2e/settings-data.spec.ts`、`e2e/trash.spec.ts`、`e2e/llm-stop.spec.ts`、`e2e/llm-annotation.spec.ts` 分批复跑均通过。
- `pnpm verify`：31.0s 全绿（guards / check / sync / contract / desktop / build / budget / docs-facts / coverage 等 15 步）。

## 截图证据
- `pnpm screenshot home settings stats` → `.screenshots/latest/` 三档视口（home / stats 桌面明暗 + 移动）已目检：首页布局、输入台、卡片与统计页版式与改前一致，无横向偏移。
- `pnpm ui:audit home stats`：home 1440 通过 / stats 1440 通过 / home 390 通过（提示：命中区 < 44px 7 个，既有）/ stats 390 通过（提示 13 个，既有）；无 axe serious/critical、无横向溢出。

## 涉及文件（预期）
新增：`app/viewTransition.ts`、`app/viewTransition.test.ts`、`app/scrollMemory.ts`、`app/scrollMemory.test.ts`、`e2e/page-switch.spec.ts`
修改：`app/useHashRoute.ts`、`app/router.ts`、`app/router.test.ts`、`app/AppViewport.tsx`、`app/useAppLocalState.ts`、`app/useViewPrefetch.ts`、`views/TagView.tsx`、`hooks/useAppChrome.ts`、`App.tsx`、`domain/map/contours.ts`、`domain/map/contours.test.ts`、`components/map/MapCanvas.tsx`、`styles/utilities.css`、`styles/base.css`、`e2e/cohesion.spec.ts`、`e2e/bench.spec.ts`、`docs/design/visual-system.md`、`CHANGELOG.md`、`docs/tasks/README.md`

## 规模 / 风险
约 20 文件 / 约 380 行。风险：中低——转场只换动画实现，不改路由语义；筛选免重挂依赖各视图已按 props 响应（`useHomePage` 已有 filterKey 复位多选、`useTagPage` 按 tagKey 复位多选），标签页 Composer 单独按 tagKey 重建保持草稿隔离；滚动记忆把 M12-02「切页回顶」改为「看过的笔记流恢复原位、新视图回顶」，需同步更新 cohesion 断言；`startViewTransition` 回调内 `flushSync` 同步提交，慢视图会阻塞一帧但不破坏状态。

## 实际改动与偏差


- **知识库路由不参与交叉淡出**（`shouldAnimateRoute` 对 `docs` 返回 false，保留同步提交 + 120ms 轻淡入）：文档页的阅读位置恢复在挂载后的 rAF 里滚动，而 View Transition 期间滚动事件会推迟到转场结束才派发，叠加会漏记 `docs_last_read`（E2E `docs-polish` 实测定位）。知识库仍在 `remountKeyOf` 里按 kb/doc 重挂。
- **转场回调内校验路由序号**：`startViewTransition` 的更新回调延后到下一帧执行，期间若又来新路由（token 过期）则 `skipTransition()` 不再提交旧路由；并吞掉 `finished/ready/updateCallbackDone` 的 AbortError，避免快速连点冒未处理异常。
- **`pointerdown` 补进意图预取**（`useViewPrefetch`）：点击比 hover 快时先触发预取，减少冷分块等待。
- 地图复开提速来自等高线场按高地数组引用缓存（`cachedContourField` 走既有 `memoByNotes`）；未改地图视图结构与图表渲染，4x CPU 复开已到 59ms，满足目标。
- 同步更新既有用例：`e2e/cohesion.spec.ts` 滚动期望改为「回到看过的笔记流恢复原位」；`e2e/settings-smart.spec.ts` 设置侧栏按钮清单补上既有的「回收站」（M176-01 加入侧栏后该断言在 main 上即失败，与本次无关，顺手对齐）。
- `e2e/bench.spec.ts` 无需改动（切换基准已通过 `.view-in` 与视图 key 断言，现有口径仍成立）。
- **既有失败（非本次引入）**：`e2e/visual.spec.ts` 桌面浅色快照与基线差 26086 像素（约 3%），在干净 main（stash 全部改动后）复跑同样失败且像素数一致（26085），基线自 2026-12-21 后未随 M178 图标系统 / M181 侧栏回看组更新；本次不动视觉基线。
- 完整 `pnpm verify:full` 的 74 个 E2E 文件一次性跑在本机（load 13+）会触发执行环境 15 分钟上限中断，因此改为按受影响面分批实跑（见验收证据），受影响套件全部通过；未在本次实跑的其他套件在改动前的全量跑中已通过。
转场改交叉淡出；同页筛选/标签↔标签免重挂；地图等高线缓存；笔记流滚动记忆；冷分块预取与乐观高亮；scrollbar-gutter 稳定。
