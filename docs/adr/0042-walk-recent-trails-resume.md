# 0042 · 漫步旧程回看与续走（R6 收尾一）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §5 R6；承接 ADR-0041；任务卡 `M62-04`

## 背景

ADR-0041 已把每程漫步写入本机最近 10 条留痕，但收步页还不展示这些旧程，也无法从旧程回到漫步。留痕只存了 `noteIds` 等轻量字段，还原成可继续走的足迹需要一个明确、可测的映射规则。

## 决策

1. **旧程还原**（`domain/walk/trails.ts`）：新增 `trailFromRecord(record, pool)`：按 `noteIds` 顺序过滤出仍在当前笔记池中的笔记；有效笔记少于 2 张返回空数组（视为不可续走）；第一张为 `startStep`，其余为 `driftStep`（不伪造当时的相似度与线索，避免把旧线索当成本次推演的结果）。
2. **收步页最近几程**（`WalkSummary` + `RandomView`）：`RandomView` 维护 `recentTrails`（初始化 `readWalkTrails()`，收步写入后用返回值刷新）；`WalkSummary` 底部列出最近 5 程（结束时间、首张摘录、步数），点按调用 `openTrail` 还原足迹并回到漫步阶段；笔记缺失导致无法还原时保持当前页。
3. **文案**：`design/walkCopy.ts` 新增 `walkRecentTitle`、`walkRecentOpen` 与 `walkRecentSteps(steps)`；组件不硬编码中文。样式追加在 `styles/walk.css`。

## 兼容性与回滚

- 本机存储键与 ADR-0041 一致（`note.walk.trails`），不改已有记录结构；不涉及同步协议、D1/R2、Worker。
- 回滚：移除收步页列表、`openTrail` 与 `trailFromRecord` 即可，留痕数据仍兼容。

## 验收

- `trails.test.ts` 新增旧程还原用例：过滤缺失笔记、首步 `start` 其余 `drift`、有效不足两张返回空。
- `pnpm verify` 全绿（VERIFY_OK）。

## 尚未完成（R6/R7 余项）

- R6：收步页「把这一问带回回顾 / 写一张」、单卡批注缓存键并入边线索（`annotation.ts`）。
- R7：`recentCount = 0` 的荒高地标记、区域面板「把这片当今天的回顾范围」。
