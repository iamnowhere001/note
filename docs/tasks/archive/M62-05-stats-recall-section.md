# M62-05 · 统计页「回看」分区（R9）

> 状态（2026-12-24）：已完成。上游：`docs/design/recall-loop-review.md` §5 R9、ADR-0043；依赖：M62-01（回看事件账本）。

何时读我：实现或验收统计页回看指标时。

## 目标
把本机回看事件账本变成可读的「本周 / 本月」回看量，让统计页不只量写了多少，也量看了多少。

## 非目标
不做任何上报或排行；不新增协议 / schema / Worker 改动；不做 R10 语义联想。

## 验收标准（可测）
- [x] `domain/recall/recallReport.ts` + `recallReport.test.ts`：周/月起点、五项指标聚合、跳过不计、异常步数按 0。
- [x] `components/stats/StatsRecallSection.tsx`：本周 / 本月两列五项，空态与「只记在本机」说明；文案来自 `statsCopy.ts`。
- [x] `StatsView.tsx` 插入分区且行数不超过基线（487）；样式在 `styles/stats.css`。
- [x] `pnpm verify` 全绿。

## 实际改动与偏差


按范围完成。指标全部由事件复算，未新增任何存储键。

## 涉及文件
`domain/recall/recallReport.ts(+test)`、`components/stats/StatsRecallSection.tsx`、`views/StatsView.tsx`、`design/statsCopy.ts`、`styles/stats.css`、`docs/adr/0043-*.md`、本卡与索引。
统计页新增回看分区：从本机回看事件复算本周/本月的回顾天数、重读张数、回应、漫步步数与练习次数
