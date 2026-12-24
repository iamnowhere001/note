# M62-01 · 回看回路第 1 波：口径对齐、回看事件账本与每日回顾反馈（R1–R3）

> 状态（2026-12-24）：已完成（收尾时见归档）。上游：`docs/design/recall-loop-review.md` §5 第 1 波、ADR-0039；依赖：无（在现有 M7/M14 回顾与统计之上增量）。

何时读我：实现或验收「回看事件账本」、每日回顾的「跳过 / 写一句回应 / 已回顾语义」以及统计连续记录口径对齐时。

## 目标
把每日回顾从「翻到即算看过」改成明确的回看动作：用户按下一张、或写一句回应才算已回顾，跳过不算；所有回看动作（回顾、漫步、学习练习）写入一张本机的回看事件账本，为后续波次（周重读覆盖、统计回看分区、问句台账）提供共同事实。同时把 §3.6 / §3.8 与实现对齐，去掉「续到 N 天」的损失框架文案。

## 非目标
不改选卡算法与「换一批」；不改同步协议、数据库、Worker；不做统计页的「回看」分区（R9）；不做每周重读改造（R4）；不新增依赖。

## 验收标准（可测）
- [x] `domain/recall/events.ts` + `events.test.ts`：类型白名单、非法输入丢弃、上限 2000 截断、清空、按时间筛选与计数聚合（含被看过笔记去重与活跃天数）。
- [x] 每日回顾：打开页面不再 `markReviewDone` / `recordReviewed`；按「下一条 / 看完了」或提交回应时才记录当前卡的已回顾日期、`review_seen` 事件与今日已回顾标记；「跳过这张」只记 `review_skip` 并翻页，不计入已回顾。
- [x] 卡片「写一句回应」：就地输入并创建带 `@[摘要](note:id)` 提及的笔记（`buildReviewReply` 单测），记录 `review_seen + review_reply`，随后翻到下一张或完成。
- [x] 完成页「为今天这批写一句」：创建一条普通笔记并记 `review_reply`（无 `noteId`），提交后显示已记下状态。
- [x] 漫步收步记录 `walk_done`（带步数与步法）；学习标记「练过」记录 `lesson_practice`（带讲次 id）；二者均只写本机账本。
- [x] 口径对齐：v3.0 §3.6 如实说明「节律默认开启、设备本地、跨设备可能不同；关闭节律回到跨设备一致」与「已看过 / 跳过的语义」；§3.8 说明连续记录只作温和展示、不惩罚不推送不排行；`statsTodayBody` / `statsStreakText` 去掉损失框架与纪录差距文案，并更新 `statsCopy.test.ts`。
- [x] 新增文案均来自 `design/copy.ts`（无组件硬编码中文）；`pnpm verify` 全绿。

## 涉及文件（预期）
`apps/web/src/domain/recall/events.ts(+test)`、`domain/review/reviewSession.ts(+test)`、`views/ReviewView.tsx`、`components/ReviewStage.tsx`、`views/RandomView.tsx`、`views/LearnView.tsx`、`design/copy.ts`、`design/statsCopy.ts(+test)`、`styles/views.css`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/adr/0039-*.md`、`docs/architecture/overview.md`、`docs/README.md`、本卡与索引。

## 实际改动与偏差


- 与方案一致。额外补了 `statsCopy.test.ts` 的断言（未写时不再显示「续到 N 天」、连续记录文案中性化）与 `README`/`overview`/`ROADMAP` 的 ADR 计数同步。
- `review_seen` 只写本机账本，不进同步；`markReviewDone` 仍保留为今日是否已回顾的标记，打开页面不再自动置位。
- 第 2 波（R4–R5，ADR-0040 / M62-02）另卡交付，不在本卡范围。

## 估时 / 风险
≤ 1 个 Agent 工作轮。风险：`Verify` 文案快照与 E2E 若依赖旧文案需同步更新；事件账本只在浏览器有 `localStorage` 时写入，无存储环境自动忽略。
每日回顾改为明确的看过/跳过/写一句回应，新增本机回看事件账本；统计连续记录文案去掉损失框架
