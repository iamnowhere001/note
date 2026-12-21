# M15-01 · 热力日期筛选与交互打磨

何时读我：实现/评审侧栏热力点击日期筛选时。上游：v3.0 §3.4、`docs/design/visual-system.md`、体验不变量 E3/E4/E5/E8/E9；依赖：M1-09、M9-02。

## 目标

让侧栏 12 周热力从「只读装饰」变成可用的日期入口：悬停 / 键盘聚焦显示定格日期与张数的浮层提示，点按某天按本地创建日期筛选时间线（再点一次或清筛选回到全部），顶栏面包屑同步显示「主页 / 日期」，主列给出筛选条与空态；热力格补齐悬停、按下、选中、今日与弱化非选中态的细节动效和方向键导航。

## 非目标

- 不改热力统计口径（仍为近 12 周自然周、未删除卡片）、不改其他视图（统计页/每周回顾）的热力。
- 不改卡片创建时间、服务端协议、数据模型、导出格式；不新增运行依赖与颜色令牌。
- 不做日期区间筛选、月历弹窗与「回到今天」快捷按钮。

## 验收标准（可测）

- [ ] `parseHash('#/date/2026-12-21')` 返回 `view: 'all' + dateKey: '2026-12-21'`；非法格式 / 不存在的日期回落到全部卡片；`notesOnDate` 只取未删除且本地日期匹配的卡片。
- [ ] 点按热力格：`#/date/<日期>`，主列只显示当天卡片，顶栏显示「主页 / 日期」；再点选中格或点「清除筛选」/ 主页图标回到全部卡片。
- [ ] 悬停 / 键盘聚焦显示 `YYYY-MM-DD · N 张卡片`（0 张为「没有记录」），选中格有独立金环，其余格弱化；支持 ←→（±7 天）与 ↑↓（±1 天）方向键移动焦点、Tab 只停一格。
- [ ] 当天无卡片时显示日期空态与「回到全部卡片」；筛选过去日期时隐藏输入台，筛选今天时保留输入台。
- [ ] 新文案全部进 `copy.ts` / `copyTemplates.ts`，纳入 `copy.test.ts`；浅/深色与 390px 无横向溢出；`pnpm verify` 全绿（含首屏 CSS 预算）。

## 涉及文件（预期）

`apps/web/src/app/router.ts`、`apps/web/src/domain/notes/heat.ts`、`view.ts`、`view.test.ts`、`apps/web/src/design/copy.ts`、`copyTemplates.ts`、`copy.test.ts`、`apps/web/src/components/Sidebar.tsx`、`DateFilterBar.tsx`（新）、`apps/web/src/App.tsx`、`apps/web/src/styles/sidebar.css`、`foundation.css`、`docs/design/visual-system.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算余量仅 65B（需压缩新增样式并按需注入冲突页样式）、App.tsx 行数接近 600 行红线。

## 实际改动与偏差

完成：侧栏热力格改为可点日期入口——悬浮/键盘聚焦显示定格日期与张数提示（顶部两行翻到下方）、悬停微放大/按下回弹/选中金环/其余格降透明、方向键 ←→±7 天与 ↑↓±1 天、roving tabindex；点按进入 #/date/YYYY-MM-DD 按本地创建日期筛选（再点或清除/主页返回），顶栏「主页 / 日期」面包屑、主列日期筛选条与空态，过去日期隐藏输入台、今天保留。；偏差：为守住首屏 CSS 预算（改动前余量仅 65B），conflicts.css 改为 ConflictView 打开时以 ?inline 注入并把 .nav-count 移入 sidebar.css；新增 notesOnDate / isDateKey / 日期文案与单测（router/view/copy），刷新 5 张视觉基线。；验证：pnpm verify 全绿（JS 198.6KB / CSS 14.9KB）；e2e critical-path/cohesion 8 例与 visual 3 例通过；headless 浅/深/390px 的点击、悬浮、键盘、空态与清除筛选核对全过。
