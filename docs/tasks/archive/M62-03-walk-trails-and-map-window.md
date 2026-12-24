# M62-03 · 回看回路第 3 波：漫步留痕与认知地图时间窗（R6–R7 起步）

> 状态（2026-12-24）：已完成。上游：`docs/design/recall-loop-review.md` §5（R6、R7）、ADR-0041；依赖：M62-01（回看事件账本）。

何时读我：实现或验收漫步留痕、地图时间窗、地图解读缓存版本时。

## 目标
让每一程漫步留下可回看的本机记录；让认知地图能按时间切片并保证改提示词后旧解读不复用。

## 非目标
不做收步页旧程列表与续走 UI、收步页写卡入口、批注缓存边线索（R6 余项）；不做荒高地标记与「设为回顾范围」（R7 余项）；不改同步协议、数据库、Worker。

## 验收标准（可测）
- [x] `domain/walk/trails.ts` + `trails.test.ts`：本机键 `note.walk.trails`、上限 10、校验归一、倒序读取、坏数据丢弃。
- [x] `RandomView.tsx`：收步（`trail.length ≥ 2`）写入留痕（起止时间、模式、步数、途经笔记与标签）。
- [x] `domain/map/mapWindow.ts` + `mapWindow.test.ts`：全部 / 近 90 天 / 今年切片。
- [x] `CognitiveMapView.tsx`：页头时间窗分段，切换只筛笔记子集后建图；文案来自 `mapCopy.ts`。
- [x] `mapInsight.ts`：`MAP_PROMPT_VERSION` 并入 `mapAiCacheKey`；`mapInsight.test.ts` 同步断言；`pnpm verify` 全绿。

## 实际改动与偏差


按范围完成，R6/R7 各只做了前半（见 ADR-0041「尚未完成」）；时间窗选择未持久化到跨会话。

## 涉及文件
`domain/walk/trails.ts(+test)`、`domain/map/mapWindow.ts(+test)`、`domain/map/mapInsight.ts(+test)`、`views/RandomView.tsx`、`views/CognitiveMapView.tsx`、`design/mapCopy.ts`、`styles/map.css`、`docs/adr/0041-*.md`、本卡与索引。
新增漫步留痕（本机最近 10 程）与认知地图时间窗分段；地图解读缓存键并入提示词版本
