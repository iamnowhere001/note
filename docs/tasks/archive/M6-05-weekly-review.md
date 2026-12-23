# M6-05 · 每周回顾：确定性周报页

何时读我：实现/评审此卡时。上游：ROADMAP M6-05、v3.0 §3.6/§3.7；依赖：M3-01、M5-07。

## 目标
新增「每周回顾」页（`#/weekly`）：按本地自然周（周一至周日）展示本周写下的卡片数、活跃天数、7 天热力片段、活跃标签，并确定性抽取 3 张本周卡片重读；同一周同一用户同一批卡片结果稳定，无 AI、无连续天数惩罚。

## 非目标
不改协议/服务端与 SQLite 迁移；不做周报分享或导出；不做跨周切换与历史周报归档；不引入聊天式总结或连续打卡指标。

## 验收标准（可测）
- [ ] `weekly.test.ts`：周范围按本地周一零点起算、跨年/跨月标签与 7 天热力片段；只统计本周未删除卡片；活跃标签按次数排序；抽 3 张确定性且与输入顺序无关、只取本周卡片
- [ ] `router.test.ts`：`#/weekly` 识别为 weekly 视图
- [ ] 侧栏新增「每周回顾」入口；`WeeklyView` 展示本周卡片数/活跃天数/热力片段/活跃标签（可跳标签页）/重读三张；空周显示空态文案
- [ ] 文案全部来自 `copy.ts`
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/domain/review/weekly.ts`（+测试）、`apps/web/src/views/WeeklyView.tsx`、`apps/web/src/app/router.ts`（+测试）、`apps/web/src/components/Sidebar.tsx`、`apps/web/src/components/Icon.tsx`、`apps/web/src/App.tsx`、`apps/web/src/design/copy.ts`、`apps/web/src/styles.css`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：侧栏新增主导航会改变首页视觉快照，需重跑 E2E 基线；周范围要按本地日历回退避免夏令时偏差。

## 实际改动与偏差

完成：新增每周回顾页 #/weekly（侧栏独立入口）：按本地自然周（周一起）确定性聚合本周卡片数、活跃天数、7 天热力片段与活跃标签，并确定性抽 3 张本周卡片重读；空周显示空态，无连续天数惩罚。\n构建：首屏 JS 158.5KB / CSS 13.2KB，pnpm verify、E2E 视觉快照与无障碍/关键路径通过；服务端与 SQLite 迁移未改。
