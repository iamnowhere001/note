# M42-01 · 每周回顾「一页周记」体验改版

何时读我：改每周回顾（`#/weekly`）版式、周记首句、周签、节律柱或选周浮层时。上游：`docs/design/visual-system.md` §5.9 / §5.14、`docs/product/invariants.md` E3/E4/E5/E8/E9；依赖：M6-05、M22-01。

## 目标
把每周回顾从「4 张统计卡 + 热力面板 + 标签面板」的仪表盘式页面，改版成一张安静、有编辑感的「周记扉页」：一眼看见这一周的呼吸，数据之外给一句人话；把复杂度（聚合、比例、跨月周签、确定性选卡说明）留给纯函数，界面只呈现简单与温度。

## 非目标
不改协议/服务端/SQLite 迁移；不改周范围、统计口径与确定性抽 3 张算法；不引入 AI/连续打卡/焦虑指标；不新增运行时依赖；保留 `#/weekly/<日期>` 深链与已有可用性语义（按钮名称、菜单角色与键盘操作）。

## 验收标准（可测）
- [x] `weekly.test.ts`：`weekSlip`（同月/跨月/跨年）、`weeklyDayBar`（0/满值/比例/最小 12%）、`weeklyElapsedDays`（本周截止今天、过去周恒 7）
- [x] `copy.test.ts`：`weeklyStory`（满勤/单日/多日/无峰值）、`weeklyRestNote`、`weeklySlipMonth`、`weeklySlipEnd`；新增 COPY 键进必需键快照
- [x] `WeeklyView`：周记扉页（周签 + 首句 + 留白提示 + 常写印章）→ 四格数字（保留 `.weekly-stat-card` ×4）→ 七日柱状节律（保留日格按钮可访问名称）→ 活跃标签（首个高亮）→ 重读三张（保留分段切换与 `.memo-item`）
- [x] 选周面板改为锚定浮层并带张数进度条；`↑↓` / `Home` / `End` / `Esc` 与焦点归还保持
- [x] 空周保留原 `.weekly-empty .empty-state` 文案与跳转按钮；移动端 ≤639px 布局与 44px 触控目标
- [x] `e2e/weekly.spec.ts` 2 例、`e2e/a11y.spec.ts` 每周回顾 axe 0 serious/critical；`pnpm verify` 全绿
- [x] 1440×900 浅/深与 390×844 截图核对（3 张与 54 张两种数据密度）

## 涉及文件（预期）
`apps/web/src/views/WeeklyView.tsx`、`apps/web/src/styles/views.css`、`apps/web/src/domain/review/weekly.ts`（+测试）、`apps/web/src/design/{copy.ts,copyTemplates.ts,copy.test.ts}`、`docs/design/visual-system.md`、`CHANGELOG.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：选周浮层在窄屏溢出、柱状图对比度与触控目标、旧 E2E 对统计卡与菜单文本的依赖（已全部保留并通过）。

## 实际改动与偏差

完成：每周回顾改版为「一页周记」：`.weekly-folio` 周报纸（周签日历撕页 + `weeklyStory` 人话首句 + 温和留白提示 + 「常写」金印章）、四格数字并入页脚批注、七日柱状节律（`weeklyDayBar` 等比 + 错峰入场 + 峰值/今天强调）、活跃标签首个轻强调、重读三张下补「同一周每次来，都是这三张。」、选周改为锚定浮层并带近几周张数进度条、空周虚线纸页；`≤639px` 重排保持 44px 触控目标。偏差：统计口径/抽卡算法/协议与路由未变；未改 E2E 断言（原语义全部保留）。验证：weekly/copy 单测、`e2e/weekly.spec.ts` 2 例、`e2e/a11y.spec.ts` 2 例、`pnpm verify`（JS 181.6/200KB、CSS 14.7/15KB）全绿；浅/深/移动与 54 张满周、选周浮层、空周截图目检通过。