# M14-01 · 每日回顾体验升级：一次一张的回顾舞台

何时读我：实现/评审每日回顾界面改动时。上游：v3.0 §3.6、ADR-0009、`docs/design/visual-system.md`、体验不变量 E3/E4/E5/E8/E9；依赖：M3-01、M7-02、M9-02。

## 目标

把「每日回顾」从首页同款的卡片列表，升级为一次只读一张的安静仪式：单张纸卡舞台（写于 N 天前 + 日期 + 字数 + 标签 + 正文全文）、进度点与「上一张 / 下一张」、键盘 ←/→ 与触屏滑动翻看、看完后的完成页（张数/字数/最早天数/标签汇总 + 换一批/再看一遍）、带等待天数的空态引导；保留确定性选卡、按日盐值换一批、节律加权与「看到即已回顾」（改为逐张记录）。

## 非目标

- 不改 `selectDailyReview` / `selectRhythmicReview` 选卡算法、不改回顾偏好结构、不改提醒逻辑、不做跨设备已回顾记录。
- 不做连续天数、逾期、打卡等焦虑指标；不做 AI 摘要、批注/回应卡片、分享。
- 不新增运行时依赖、不改 11 个不变量色值、不改 `scripts/verify/*` 阈值。

## 验收标准（可测）

- [x] `reviewSession.test.ts`：`reviewAgeDays` 按天向下取整且不为负；`summarizeReview` 汇总张数/正文字数（不计富文本标记）/最早天数/标签计数（每张去重、按次数与名称排序）；`reviewEmptyInfo` 无卡片返回等待 null、最早卡片未满年龄返回向上取整的等待天数、已满足返回 null。
- [x] `ReviewView` 一次只显示一张卡；顶部进度「1 / 5」与进度点，点击进度点/上一张/下一张/键盘 ←→/触屏左右滑动可切换，最后一张主按钮为「看完了」。
- [x] 看完进入完成页：展示张数、总字数、最早一张写于 N 天前与标签汇总（标签可点进标签页）；「再看一遍」回到第一张、「换一批」盐值 +1 并回到第一张；候选不多于选中张数时隐藏「换一批」。
- [x] 空态：无卡片/标签下无卡片给出对应引导；有卡片但未满最短年龄给出「再等 N 天」；保留 `COPY.reviewEmpty` 作为标题。
- [x] 逐张记录已回顾（`recordReviewed(date, [当前卡 id])`），打开有卡片的回顾页即 `markReviewDone(date)`；`hash#/review` 的标题仍为「今天的回顾」。
- [x] 新增文案全部进 `copy.ts` / `copyTemplates.ts`，纳入 `copy.test.ts`；浅/深色与 390px 无横向溢出。
- [x] `pnpm verify` 全绿（含构建与首屏预算）。

## 涉及文件（预期）

`apps/web/src/domain/review/reviewSession.ts`（新）+ `.test.ts`、`apps/web/src/components/ReviewStage.tsx`（新）、`apps/web/src/views/ReviewView.tsx`、`apps/web/src/design/copy.ts`、`copyTemplates.ts`、`copy.test.ts`、`apps/web/src/styles/views.css`、`docs/design/visual-system.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算（当前约 14.4KB / 15KB，新增样式需克制并用 gzip 实测）；`ReviewView` 单文件行数与键盘监听在设置弹窗打开时的隔离。

## 实际改动与偏差

每日回顾升级为一次一张的回顾舞台：写于 N 天前/日期/字数/标签/全文、进度与可点进度点、上一张/下一张/看完了、←→ 键盘与触屏左右滑动、完成页汇总与标签计数、空态等待天数引导、逐张记录已回顾；新增 reviewSession 纯函数与 5 例单测，文案进 copy.ts/copyTemplates.ts。；偏差：复用 .panel/.btn-text 与已有原子类守住首屏 CSS 预算（14.9KB / 15.0KB，JS 196.9KB / 200KB）；未改选卡算法/偏好结构/提醒逻辑；e2e critical-path/visual 4 例通过，a11y 首页侧栏对比度失败为既有问题，headless 核对浅/深色、390px、完成页、空态、滑动与 axe 0 违规。
