# 0041 · 回看回路第 3 波：漫步留痕与认知地图时间窗（R6–R7 起步）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §5 第 2 波（R6、R7）；任务卡 `M62-03`

## 背景

漫步一收步就只剩眼前一屏，关掉标签页后上一程无法回看；认知地图始终铺全部笔记，旧笔记与近 90 天的新地形混在一起，也无法按时间切片；地图大模型解读的缓存键不含提示词版本，改提示词后旧解读仍会命中。

## 决策

1. **漫步留痕**（`domain/walk/trails.ts`）：本机键 `note.walk.trails`，`WALK_TRAIL_LIMIT = 10`；每条记录 `{ endedAt, mode, steps, noteIds, tags }`；`normalizeWalkTrail` 拒绝少于两张笔记或时间非法的输入，标签去重且 ≤16 个，`noteIds` ≤60；`recordWalkTrail` 最新在前、同 `endedAt` 覆盖、存储不可用不抛错；`readWalkTrails` 丢弃坏数据。`RandomView.openSummary` 在 `trail.length ≥ 2` 时同时写 `walk_done` 事件与留痕。
2. **地图时间窗**（`domain/map/mapWindow.ts`）：`MapWindow = 'all' | 'd90' | 'year'`；`d90` 按 `now − 90×24h`，`year` 按本地 1 月 1 日 00:00，`all` 返回原数组；`CognitiveMapView` 页头新增分段（全部 / 近 90 天 / 今年），只把筛后的笔记子集交给 `buildCognitiveMap`，布局仍是同一套确定性算法。文案走 `design/mapCopy.ts`（`mapWindowLabel/mapWindowAll/mapWindowD90/mapWindowYear`）。
3. **地图解读缓存键带提示词版本**（`domain/map/mapInsight.ts`）：新增 `MAP_PROMPT_VERSION = 'v1'`，`mapAiCacheKey(map, promptVersion = MAP_PROMPT_VERSION)` 返回 `note.map.ai.<version>.<hash>`；改提示词时递增版本，旧解读自然失效，无需清缓存。

## 兼容性与回滚

- 纯客户端、本机存储；不改同步协议、D1/R2、Worker。旧缓存键 `note.map.ai.<hash>` 不再命中，等价于一次性失效（无数据损失）。
- 回滚：移除分段与留痕写入即可，`trails.ts` / `mapWindow.ts` 为独立模块。

## 验收

- `trails.test.ts`：归一、最多 10 程、坏数据丢弃、同时间覆盖、非法提交不覆盖。
- `mapWindow.test.ts`：三种窗口下界与筛选结果；`mapInsight.test.ts` 断言新键形态与版本参数。
- `pnpm verify` 全绿。

## 尚未完成（留待后续迭代）

- R6 剩余：收步页列出最近 10 程并可「从任一步续走」、收步页「把这一问带回回顾 / 写一张」、单卡批注缓存键并入边线索（`annotation.ts`）。
- R7 剩余：`recentCount = 0` 的「荒高地」标记、面板「把这片当今天的回顾范围」并写入回顾设置。
