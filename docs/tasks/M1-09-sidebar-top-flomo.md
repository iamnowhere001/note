# M1-09 · 侧栏顶部参考 flomo 优化（统计 / 记录节奏热力）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md` §4、体验不变量 E3/E4/E8；依赖：M1-05、M1-08。

## 目标

把侧栏顶部从「小号统计 + 6px 小点热力 + 发丝线分隔」改为更接近 flomo 的呼吸感：三格统计放大为衬线大数字 + 小标签并去掉竖线；热力改为 12 个自然周的大圆角方格（周一起，今天在最后一列对应星期），按档位用琥珀混色区分，今天描金边，列下标月份；各区块只用留白分隔。

## 非目标

不改色板不变量色值/对比度阈值、不改数据模型与路由、不引入依赖、不新增 Toast；不重做导航/标签树结构。

## 验收标准（可测）

- [x] `heatWeeks` 单测：近 12 个自然周、周一开头、今天在最后一列对应星期、未来格为 null、列内含 1 日标该月（10月/11月/12月）、无记录补 0 档、空输入返回 `[]`。
- [x] 侧栏顶部：统计 26px 衬线数字 + 11px 标签、无竖分隔线；热力 12 列自适应方格、0 档 `--line` 淡底、1–4 档 `--accent` 混色、今日 1.5px 金边、月份标签；区块间去发丝线只留白。
- [x] 热力块 `role="img"` + `sideHeatSummary` 中文摘要；每格 `title` 为 `heatCellTitle`；颜色只走 CSS 变量。
- [x] `heatmap`/`heatLevel`/`heatWeeks` 拆至 `apps/web/src/domain/notes/heat.ts`，`view.ts` ≤ 400 行；`copy.ts` 新增 `sideHeatSummary`/`heatCellTitle`。
- [x] headless Chromium 核对浅/深色与移动端抽屉，无控制台报错（除未启动 Worker 的 401）；`pnpm verify:ux`、`verify:budget`、Web 单测与构建全绿。

## 涉及文件（预期）

`apps/web/src/components/Sidebar.tsx`、`apps/web/src/domain/notes/heat.ts`、`apps/web/src/domain/notes/view.ts`、`apps/web/src/domain/notes/view.test.ts`、`apps/web/src/design/copy.ts`、`apps/web/src/styles.css`、`App.tsx`、`views/StatsView.tsx`、`docs/design/visual-system.md`、`apps/web/AGENTS.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 实际改动与偏差

- 热力计算独立为 `heat.ts`（79 行），`view.ts` 335 行；`App.tsx`/`StatsView.tsx`/`Sidebar.tsx`/`view.test.ts` 改从 `heat.ts` 引入。
- 首屏 CSS 8.7KB（预算 15KB）、JS 177.5KB（预算 200KB）；Web 单测 78 项全绿。
- 追加：移除侧栏顶部重复的 ⌘K 按钮，改为品牌右侧「立即同步」（`IconSync`，同步中转圈，未登录/离线/桌面本地模式禁用并以 `title` 说明原因）与「设置」（滑杆图标，当前页 `is-active` 高亮）；侧栏底部只保留回收站。`App.tsx` 向 `Sidebar` 传 `onSync`/`syncing`/`syncDisabled`/`syncHint`，移除 `onSearch`。
- 完整 `pnpm verify` 被工作区并行改动阻塞：`packages/sync/src/engine.ts` 410 行（守卫）与 `apps/web/src/domain/transfer/backup.test.ts` 未使用变量（typecheck），均不在本卡范围。
