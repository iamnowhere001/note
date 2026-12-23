# M22-01 · 每周回顾体验深度优化（跨周回看）

何时读我：改每周回顾的周范围、统计口径、热力交互或选周入口时。上游：M6-05、M15-01、M21-01、`docs/design/visual-system.md`、`docs/product/invariants.md`。

## 目标
把「每周回顾」从只看本周的静态周报升级成可回看的完整回顾页：页头可前后翻周、回到本周，并从「选择周」面板直接挑有记录的周；选址支持深链 `#/weekly/<日期>`（任意日期归一化到该周周一）；空周给出明确空态与最近有记录周的跳转。统计补上字数与一行上下文提示（上周张数、平均每条字数、最多的一天、最常用标签），活跃标签数改用去重总数；热力日格按钮化，可点按跳到当天时间线（未来日期不可点）；重读区在卡片超过 3 张时提供「重读三张 / 全部 N 张」切换。

## 非目标
不改同步协议、schema、数据模型；不新增后端或运行时依赖；不引入连续天数/逾期等焦虑指标；不做周报分享或导出；不改变「确定性抽 3 张」算法与已有 `#/weekly` 入口。

## 验收标准（可测）
- [x] `weekly.test.ts`：日期键归一化到周一、非法/未来周回落、`weeksFromCurrent`/`shiftWeekKey`；`buildWeeklyReview` 支持指定过去周，新增 `totalChars`/`avgChars`/`peakDay`/`previousNoteCount`/`tagTotal`；`weeklyWeekOptions` 倒序列出有记录的周与本周；`adjacentActiveWeek` 找最近有记录周
- [x] `router.test.ts`：`#/weekly` 与 `#/weekly/2026-12-17` 解析，非法日期回落本周；`weeklyHash` 生成链接
- [x] `copy.test.ts`：新增文案键存在，周标签/提示/热力/选周模板输出正确
- [x] `WeeklyView`：周导航（上一周 / 选择周 / 下一周 / 回到本周）、边界禁用、选周面板键盘可达（↑↓/Esc/点击外部）、4 张统计卡含提示、热力按天可点按跳日期、标签区显示总数、重读/全部切换、空周空态与跳转按钮
- [x] 样式落 `styles/views.css`（懒加载，无裸色值）；文案全部来自 `copy.ts` / `copyTemplates.ts`
- [x] 新增 `e2e/weekly.spec.ts`：跨周切换与选周、热力日期跳转、重读/全部切换；`pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/domain/review/weekly.ts`（+测试）、`apps/web/src/app/router.ts`（+测试）、`apps/web/src/views/WeeklyView.tsx`、`apps/web/src/App.tsx`、`apps/web/src/design/copy.ts`、`apps/web/src/design/copyTemplates.ts`、`apps/web/src/design/copy.test.ts`、`apps/web/src/styles/views.css`、`e2e/weekly.spec.ts`、`scripts/screenshot.mjs`、`docs/design/visual-system.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：新增文案与热力日格按钮会改变周回顾 DOM，需核对浅/深/移动截图与 axe；选周面板在周数很多时需限制高度并保持可滚动；不触碰首屏 CSS 预算（样式随视图懒加载）。

## 实际改动与偏差

每周回顾支持跨周回看：页头前后翻周/回到本周、选择周面板（有记录的周+本周，带张数与相对周，↑↓/Esc/焦点管理）、#/weekly/<日期> 深链归一化到周一；4 张统计卡（卡片/字数/活跃天数/活跃标签）补上下文提示并修复活跃标签计数上限为去重总数；热力日格改为可点按按钮跳当天时间线（今天金环、未来虚线禁用）；超过 3 张时提供重读三张/全部 N 张切换；空周区分本周与过去周并给出最近有记录周跳转。新增 weekly/router/copy 单测与 e2e/weekly.spec.ts、每周回顾 axe 扫描，screenshot 增加 weekly 场景。新增文案键与模板、样式落 views.css（懒加载），同步更新视觉系统 §5.9 与架构总览。
