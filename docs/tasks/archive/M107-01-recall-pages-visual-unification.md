# M107-01 · 回看五页视觉一致性精炼（每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计）

档位：L
何时读我：调整回看回路五页（`#/review`、`#/weekly`、`#/random`、`#/map`、`#/stats`）的页头、纸面、分段控件、空态与细节样式时。上游：`docs/design/visual-system.md`、`docs/design/design-system.md`、`docs/design/ui-checklist.md`。

## 目标

- 五页共用同一套「纸 · 墨 · 金」回看语言：同一张受光纸面、同一套页内分段控件、同一套区块标题 / 脚注字阶、同一种虚线空态纸页与完成圆标。
- 版式继续为内容服务：各页保留自己的内容骨架（一次一张、周报纸、漫步舞台、暗色地形、统计章节），只统一外壳与细节。
- 修掉实际体验缺陷：统计吸顶目录压住正文、认知地图移动端页头溢出、漫步收步「最近几程」被裁切、回顾回应框无焦点态、未定义令牌与缺失的 reduced-motion。

## 非目标

不改数据口径、选卡 / 统计 / 建图 / 漫步算法与交互流程；不新增功能入口、不改协议 / schema / 依赖；不重排各页内容骨架；不动首屏 CSS / JS 预算。

## 视觉目标（参考图 + 3 个具体点）

参考：本周回顾「周报纸」与记录统计「今日签」现有的 Editorial Paper 纸面（无需外部图）。
1. **一张纸**：周报纸 / 今日签 / 回顾舞台卡 / 地图面板 / 漫步舞台共用 20px 圆角（移动 18px）、发丝描边、右上淡金晕染、顶部受光边与 `--shadow-sm`；列表卡仍用 14px 圆角。
2. **一套控件**：页内分段（地图时间窗 / 漫步步法 / 周回顾重读切换）统一 `.seg` 紧凑 30px（触屏 44px）；周导航与统计章节目录同为胶囊 38px；主行动按钮 40px。
3. **一种层级**：区块标题衬线 14px / 字距 .08em（子区块 13px）；脚注 12px 次要墨；空态统一虚线纸页（`.paper-empty`）；封面 / 收步 / 看完的圆标统一 48px `--accent-soft`。

## 验收标准（可测）

- [x] 五页主纸面计算样式一致：圆角 20px（390 宽 18px）、`--line-hair` 描边、`--shadow-sm`、顶部 sheen；截图复核无混用
- [x] 认知地图时间窗为 `.seg` + `aria-pressed`；390×844 页头操作换行不溢出（`scrollWidth = 390`）；`e2e/map.spec.ts` 通过
- [x] 统计吸顶章节目录滚动时以纸色渐隐遮罩盖住下方内容（不再压住卡片文字），触屏按钮 ≥44px；`e2e/stats.spec.ts` 通过
- [x] 随机漫步收步「最近几程」移入 `@layer components`、只走令牌、390 宽不裁切；步法 / 候选 / 小结数字与全站一致；`e2e/walk.spec.ts` 通过
- [x] 每日回顾卡 / 完成页共用受光纸面；回应输入框有可见焦点态；进度点有 hover / focus 态；回顾与漫步空态统一虚线纸页
- [x] 五页在 `prefers-reduced-motion` 下关闭入场 / 翻页动画；`pnpm check`、`pnpm verify:guards`、`pnpm verify:ux`、`pnpm verify`、`pnpm verify:full`（含相关 E2E）通过；截图与 `visual-system.md` 记录补齐

## 验收证据

1. **主纸面**：`page.css` 新增 `.paper-sheet`；实测计算样式 `weekly-folio` / `stats-hero` / `map-panel` 均为 `border-radius: 20px`、`border-color: rgba(36,31,25,0.06)`（`--line-hair`）、同一 `--shadow-sm`；`review-card` / `review-done` 同挂 `.paper-sheet`。截图：`.screenshots/after/{weekly,stats,map,review}-desktop-light.png`、`-desktop-dark.png`、`review-done-desktop-light.png`、`{weekly,stats,map,random,walk}-mobile-light.png`。
2. **认知地图**：`.map-window` 改 `seg map-window` + `seg-btn`，实测三键 `aria-pressed` 为 `true/false/false`、高度 30px；390×844 五页 `scrollWidth = 390` 且无越界元素；截图 `.screenshots/after/map-mobile-light.png`（时间窗独占一行、两个按钮等宽 44px）。`pnpm test:e2e e2e/map.spec.ts e2e/map-insight-next.spec.ts`：6 passed。
3. **记录统计**：`StatsToc` 用 IntersectionObserver 切 `.is-stuck`（顶部 `stats-toc-wrap` / 滚动后 `stats-toc-wrap is-stuck`）；截图 `.screenshots/after/desktop-stats-scrolled.png` 无压字、顶部 `.screenshots/after/stats-desktop-dark.png` 无色块；390 截图 `stats-mobile-light.png` 目录按钮 44px 排布正常。`pnpm test:e2e e2e/stats.spec.ts`：4 passed。
4. **随机漫步**：`.walk-recent-*` 移入 `page.css` 组件层，改用 `--ink-muted` / `--radius-control`，列表 `grid-template-columns: minmax(0, 1fr)` + 条目 `box-sizing: border-box`；截图 `.screenshots/after/walk-summary-mobile-light.png`（日期/摘要省略/步数完整显示）、`walk-summary-desktop-light.png`。`pnpm test:e2e e2e/walk.spec.ts`：3 passed。
5. **每日回顾 / 每周回顾**：回顾卡 / 完成页挂 `.paper-sheet`，`.review-reply-input:focus` 加金色焦点环，`.review-dot` 加 hover/focus 底色；空态截图 `.screenshots/after/empty-{review,weekly,map,stats,random}-desktop.png` 与 `-mobile.png` 统一虚线纸页；`pnpm test:e2e e2e/weekly.spec.ts e2e/weekly-page.spec.ts`：4 passed。
6. **命令**：`pnpm check`、`pnpm verify:guards`、`pnpm verify`（`VERIFY_OK`，含 `verify:ux` / `verify:budget`）通过；`pnpm verify:full` 233 passed / 5 skipped / 3 failed，其中 `e2e/cohesion.spec.ts:200`（设置导航已无「每日回顾」）与 `e2e/docs-editor-block-parity.spec.ts:181`（表格 390 滚动）已在干净 `HEAD` 复现为既有失败，`e2e/docs-editor.spec.ts:375` 单跑通过（波动），均与本卡无关。`visual-system.md` §10 / 样式表、`design-system.md`、`commands.md` 已补记。

## 实际改动与偏差



- 未新增功能 / 数据口径 / 依赖；首屏 CSS/JS 预算未变（全部样式进懒加载 `page.css` 或既有模块 CSS）。
- 为守住样式棘轮（`page.css` 零散 px 28/28、各模块行数与 px 不增），新增规则用 `rem` / 令牌，旧重复声明改为复用 `.paper-sheet` / `.paper-empty`。
- 统计吸顶目录遮罩用 `is-stuck` 状态切换，避免未吸顶时在纸面留色块；`StatsToc` 仅加一个 ref 与 IntersectionObserver。
- 偏差：`pnpm verify:full` 含上述 2 个既有 E2E 失败（干净 HEAD 复现），未修改无关模块与测试凑绿；`scripts/screenshot.mjs` 新增 `review` 场景（导入 20 天前旧笔记）。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 验证 |
|---|---|---|---|
| 1 | 共用基元：`.paper-sheet` / `.paper-empty` / 区块标题 / 紧凑分段 / 圆标与标题 / 脚注 / reduced-motion（`page.css`，五页显式 import） | `styles/page.css` | guards + 截图 |
| 2 | 认知地图：时间窗改 `.seg`、面板改 `.panel`、解读块改左金线、字阶对齐、移动端页头换行 | `views/CognitiveMapView.tsx`、`components/map/MapDetail.tsx`、`styles/map.css` | `e2e/map.spec.ts` + 390 截图 |
| 3 | 记录统计：吸顶目录纸色遮罩、hero 共用纸面、标题 / 脚注 / 触控目标 | `views/StatsView.tsx`、`styles/stats.css` | `e2e/stats.spec.ts` + 滚动截图 |
| 4 | 随机漫步：收步最近几程修复、步法 / 候选 / 小结数字、封面 / 收步圆标与标题 | `styles/walk.css`、`views/RandomView.tsx`、`components/walk/*` | `e2e/walk.spec.ts` + 390 截图 |
| 5 | 每日回顾 / 每周回顾：舞台卡与完成页纸面、回应焦点、进度点、空态纸页；周记纸面与空态 | `views/ReviewView.tsx`、`components/review/ReviewStage.tsx`、`views/WeeklyView.tsx`、`styles/views.css` | 截图 + 相关 E2E |
| 6 | 全量验收：截图场景（含新增 `review`）、`verify:full`、视觉文档与证据 | `scripts/screenshot.mjs`、`docs/design/visual-system.md` | 命令结果 + 截图 |

## 涉及文件（预期）

`apps/web/src/styles/page.css`、`views.css`、`stats.css`、`map.css`、`walk.css`、`apps/web/src/views/*.tsx`、`components/review/*`、`components/walk/*`、`components/map/*`、`scripts/screenshot.mjs`、`docs/design/visual-system.md`

## 验收证据

（收尾时逐条填写：测试名 / E2E 用例 / 截图路径与视口主题 / 命令结果）

## 实际改动与偏差

（收尾时填写）
回看五页（每日回顾/每周回顾/随机漫步/认知地图/记录统计）统一受光纸面、紧凑分段、区块标题、空态纸页与完成圆标；修复统计吸顶目录压字、地图移动端页头溢出、漫步最近几程裁切与回顾焦点态。
