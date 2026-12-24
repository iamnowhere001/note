# M62-04 · 漫步旧程回看与续走（R6 收尾一）

> 状态（2026-12-24）：已完成。上游：`docs/design/recall-loop-review.md` §5 R6、ADR-0042；依赖：M62-03（漫步留痕）。

何时读我：实现或验收收步页最近几程列表、从旧程续走时。

## 目标
让 ADR-0041 记下的最近 10 程真正可见、可点按回到那一程继续走。

## 非目标
不做「把这一问带回回顾 / 写一张」、批注缓存边线索；不做地图荒高地与回顾范围（另一卡）。

## 验收标准（可测）
- [x] `trailFromRecord(record, pool)`：过滤缺失笔记、首步 `start` 其余 `drift`、有效少于两张返回空；`trails.test.ts` 覆盖。
- [x] `WalkSummary` 列出最近 5 程（时间、首张摘录、步数），点按触发 `onOpenTrail`。
- [x] `RandomView` 收步后刷新 `recentTrails`；`openTrail` 还原足迹并退出收步页；不可还原时保持原状。
- [x] 文案全部来自 `design/walkCopy.ts`；样式在 `styles/walk.css`；`pnpm verify` 全绿。

## 实际改动与偏差


与方案一致。续走采用 `driftStep` 还原，不恢复当时的循迹分数与线索。

## 涉及文件
`domain/walk/trails.ts(+test)`、`components/walk/WalkSummary.tsx`、`views/RandomView.tsx`、`design/walkCopy.ts`、`styles/walk.css`、`docs/adr/0042-*.md`、本卡与索引。
收步页列出最近 5 程，可点按回到旧程继续走；留痕还原过滤缺失笔记
