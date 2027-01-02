# 0043 · 统计页「回看」分区（R9）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §5 R9；依赖：ADR-0039（回看事件账本）、ADR-0041/0042（漫步留痕）；任务卡 `M62-05`

## 背景

统计页只量「写了多少」，没有量「看了多少」：回看事件账本已经在本机记下回顾、回应、漫步与练习，但这些数据没有任何出口，ROADMAP 里「回看意愿」也无从填写。

## 决策

1. **聚合口径**（`domain/recall/recallReport.ts`）：`weekStart(now)` 为本地周一 00:00（周日归上一周），`monthStart(now)` 为本地 1 日 00:00；`summarizeRecall(events, since)` 只统计 `at ≥ since` 的事件：
   - `reviewDays`：有 `review_seen` 或 `review_reply` 的不同 `date` 数（`review_skip` 不算）；
   - `reviewedNotes`：`review_seen` 与带 `noteId` 的 `review_reply` 涉及的不同笔记数；
   - `replies`：`review_reply` 条数（含批次回应）；`walkSteps`：`walk_done.meta.steps` 累加（非有限或负数按 0）；`practices`：`lesson_practice` 条数。
   - `buildRecallReport(events, now)` 返回 `{ week, month }`；`isRecallSliceEmpty` 判定全零。纯函数、不读存储、不上报。
2. **展示**（`components/stats/StatsRecallSection.tsx`）：统计页热力图之后插入「回看」分区，两列（本周 / 本月）× 五项（回顾天数、重读张数、写下的回应、漫步步数、练过的次数），顶部注明「只记在本机，不上报、不排行」；本月与本周都为空时只显示空态文案。
3. **文案与样式**：新增键放 `design/statsCopy.ts` 的 `STATS_COPY`（随 `copy.ts` 并入 `COPY`）；样式追加到 `styles/stats.css`。`StatsView.tsx` 只插入一行组件并折叠两个空行，行数保持 487，不触碰「只许减不许增」守卫。

## 兼容性与回滚

- 只读本机 `localStorage` 的回看事件，不写库、不发请求、不改同步协议与 schema。
- 回滚：移除 `StatsView` 中的 `<StatsRecallSection />` 与新增组件即可，账本数据不受影响。

## 验收

- `recallReport.test.ts`：周/月边界（含周日归本周）、跳过不计天数、回应与漫步步数累加、月度含更早事件、异常步数按 0。
- `pnpm verify` 全绿（VERIFY_OK）。
