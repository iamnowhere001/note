# M62-02 · 回看回路第 2 波：每周重读覆盖优先、探索利用桥接语义召回与讲次标签（R4–R5）

> 状态（2026-12-24）：进行中。上游：`docs/design/recall-loop-review.md` §5 第 2 波、ADR-0040；依赖：M62-01（回看事件账本、讲次进度）。

何时读我：实现或验收每周回顾的「重读覆盖优先 / 本周回看足迹」、探索利用的语义桥接与练习卡讲次标签、下一讲推荐时。

## 目标
让每周回顾记住用户最近重看了什么，不再反复推回刚看过的卡片；让「回到你的笔记」在措辞不同但主题相近时也能把笔记找回来，关键词只作解释与排序微调；让练习卡带讲次标签、默认 7 天后自然进入每日回顾候选；让下一讲推荐参考最近一次体检的弱项。

## 非目标
不改每日回顾选卡算法与「换一批」；不做每周回顾的自定义时间窗；不改同步协议、数据库、Worker；不做漫步留痕与地图时间窗（R6、R7）。

## 验收标准（可测）
- [x] `weekly.ts`：`selectWeeklyPicks` / `buildWeeklyReview` 支持可选 `reviewed`，最近 3 周回顾过的笔记让位，缺省保持旧行为；`weekly.test.ts` 14 用例通过。
- [x] `WeeklyView.tsx`：传入 `readReviewedDates()`；非「看全部」且本周有回看时显示「本周你重新看回了 N 张笔记」（文案来自 `copyTemplates.weeklyReviewedLine`）。
- [x] `bridge.ts`：`lessonProfileText`、`BRIDGE_SEMANTIC_MIN = 0.12`、关键词小幅加分；`pickBridgeNotes` / `countBridgeMatches` 可选画像文本，不传保持旧行为；`bridge.test.ts` 新增语义召回用例（无关键词命中但主题相近入选、无关面馆笔记排除、高频关键词靠后、旧行为不变）。
- [x] `lessons.ts`：`lessonTagName` / `lessonTag`（`学习/<清洗后的讲名>`，限长 16，空回退 `学习`），`suggestLesson(read, practiced, weakLessonIds?)` 弱项优先；`lessons.test.ts` 覆盖标签清洗与弱项优先序。
- [x] `LearnLesson.tsx`：桥接传 `lessonProfileText(lesson)`，关键词为空时高亮行显示「主题相近」，写卡用 `#${lessonTag(lesson.title)}`；`LearnHome.tsx` 把最近体检弱项传给 `suggestLesson`。
- [x] `design/learnCopy.ts` 新增 `learnBridgeRelated`，调整 `learnWriteHint`；组件无硬编码中文；`pnpm verify` 全绿。

## 实际改动与偏差


功能与方案一致。为通过「文件只许减不许增」的守卫，另做了两处纯搬迁：每周回顾文案从 `design/copyTemplates.ts` 拆到 `design/weeklyCopy.ts`（经 `copy.ts` 统一再导出，测试导入同步）；周选择面板从 `WeeklyView.tsx` 拆到 `components/WeeklyPickerPanel.tsx`（行为不变）。`bridge.test.ts` 的语义样例按校准结果固定：认知负荷讲画像与「大脑一次只能装下几件事…」余弦 ≥ 0.12，与面馆笔记为负相关。

## 涉及文件
`domain/review/weekly.ts(+test)`、`views/WeeklyView.tsx`、`styles/views.css`、`design/copyTemplates.ts`、`domain/learn/bridge.ts(+test)`、`domain/learn/lessons.ts(+test)`、`components/learn/LearnLesson.tsx`、`components/learn/LearnHome.tsx`、`design/learnCopy.ts`、`docs/adr/0040-*.md`、本卡与索引。

## 估时 / 风险
约 1 个 Agent 工作轮。风险：语义召回阈值 0.12 依赖本机哈希向量（`@note/core`），更换向量实现时需重新校准；高频词加分封顶 0.15，不会把无关笔记拉进候选。
每周回顾对最近 3 周回顾过的笔记让位并显示本周回看足迹；探索利用桥接改为向量召回 + 关键词解释；练习卡带学习/讲名 标签，下一讲推荐参考体检弱项
