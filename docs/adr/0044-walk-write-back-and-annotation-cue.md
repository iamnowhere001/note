# 0044 · 收步写卡与单卡批注并入边线索（R6 收尾二）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §5 R6；承接 ADR-0041/0042；任务卡 `M62-06`

## 背景

收步页只能回看或再走一程，这一程里想到的一句话、沿途一问没有出口；同一张笔记在漫步里从不同边（不同标签 / 线索词）走到时，单卡批注缓存键只看 `noteId + 正文哈希`，会把上一次来路的批注复用过来，造成「串页」。

## 决策

1. **收步写卡**（`domain/walk/walkNote.ts`）：`buildWalkNote(note, lead)` 生成「导语 + 空行 + 原卡提及（`mentionLabel` 16 字截断）」，空导语返回空串；`walkNoteContent(trail, poolById, now, kind, writeLead, askLead)` 取足迹最后一张在池中的笔记，`write` 用固定导语，`ask` 用 `localGuideLines` 的首条沿途一问（无则用兜底导语）；最后一张不在池中返回空串。
2. **收步页入口**（`WalkSummary` + `RandomView` + `App`）：`RandomView` 新增可选 `onCreate`（`App` 传入 `createNote`），`WalkSummary` 新增可选 `onWrite` / `onAsk`，分别调用 `walkNoteContent(…, 'write' | 'ask', …)` 后在时间线新建一张笔记；未传 `onCreate` 时不渲染入口。文案 `walkSummaryWrite`（写一张）、`walkSummaryAsk`（把这一问带回回顾）、`walkWriteLead`、`walkAskLead` 进 `design/walkCopy.ts`。
3. **单卡批注缓存键并入边线索**（`domain/ai/annotationKeys.ts`，由 `annotation.ts` 拆出并再导出）：`annotationEdgeCue(input)` 把 `sharedTags` 在前、`sharedClues` 在后用 `|` 连接；`annotationCacheKey(noteId, content, cue = '')` 在 cue 非空时追加 `.<hash(cue)>`，cue 为空时键形态与旧版完全一致；`annotationKeyFor` 单卡分支带入 cue；`writeAnnotationForInput` 带 cue 时只清理同一个完整键（不误删其他来路），无 cue 仍走原 `writeAnnotation`。为通过 400 行存量守卫，键函数与 `hashText` 从 `annotation.ts` 拆到 `annotationKeys.ts`，原模块再导出保持导入路径不变。

## 兼容性与回滚

- 纯客户端、本机缓存；`note.annot.v2.` 前缀不变，100 条上限与设置页清缓存沿用；旧的无 cue 键仍然命中（MemoCard 等非漫步入口不受影响）。
- 回滚：移除收步页两个入口与 `annotationEdgeCue` 调用即可，缓存数据自然过期。

## 验收

- `walkNote.test.ts`：提及截断、空导语、write/ask 内容与缺卡返回空。
- `annotation.test.ts` 新增：同卡不同来路键互不相同、读写不串、无来路保持旧键。
- `pnpm verify` 全绿（VERIFY_OK）。

## 尚未完成（R7 收尾）

- `recentCount = 0` 的荒高地标记、区域面板「把这片当今天的回顾范围」。
