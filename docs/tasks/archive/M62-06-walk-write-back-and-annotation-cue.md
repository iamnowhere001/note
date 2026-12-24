# M62-06 · 收步写卡与单卡批注并入边线索（R6 收尾二）

> 状态（2026-12-24）：已完成。上游：`docs/design/recall-loop-review.md` §5 R6、ADR-0044；依赖：M62-03/04。

何时读我：实现或验收收步页「写一张 / 把这一问带回回顾」与漫步批注缓存键时。

## 目标
让漫步里的收获能一键写成带原卡提及的新笔记；让同一张卡在不同来路下批注互不串页。

## 非目标
不改回顾选卡与同步协议；不做 R7 地图荒高地与回顾范围；不做 R8/R10。

## 验收标准（可测）
- [x] `domain/walk/walkNote.ts` + `walkNote.test.ts`：`buildWalkNote` 与 `walkNoteContent`（write/ask、缺卡返回空）。
- [x] `WalkSummary` 新增「写一张」「把这一问带回回顾」入口；`RandomView` 接收可选 `onCreate`，`App` 传 `createNote`；文案来自 `walkCopy.ts`。
- [x] `domain/ai/annotationKeys.ts`：单卡键并入 `sharedTags`/`sharedClues` 摘要，cue 为空保持旧键；`annotation.test.ts` 覆盖不同来路不串。
- [x] `pnpm verify` 全绿。

## 实际改动与偏差


为过守卫，批注键函数从 `annotation.ts` 拆到 `annotationKeys.ts` 再导出；`RandomView` 的写卡逻辑抽成 `walkNoteContent` 保持 383 行。

## 涉及文件
`domain/walk/walkNote.ts(+test)`、`domain/walk/trails.ts`（未改）、`components/walk/WalkSummary.tsx`、`views/RandomView.tsx`、`App.tsx`、`design/walkCopy.ts`、`domain/ai/annotationKeys.ts`、`domain/ai/annotation.ts(+test)`、`docs/adr/0044-*.md`、本卡与索引。
收步页新增写一张与把这一问带回回顾，生成本机新笔记并提及原卡；单卡批注缓存键并入漫步边线索
