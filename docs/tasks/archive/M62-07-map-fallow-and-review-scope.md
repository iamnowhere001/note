# M62-07 · 地图荒高地标记与设为今天的回顾范围（R7 收尾）

> 状态（2026-12-24）：已完成。上游：`docs/design/recall-loop-review.md` §5 R7、ADR-0045；依赖：M62-03。

何时读我：验收认知地图的荒高地小签、详情面板「把这片当今天的回顾范围」或拆分后的 `MapRegionPanel` 时。

## 目标
让地图一眼看出哪些高地近 30 天荒了；把一片标签高地一键设为今天的每日回顾范围，让鸟瞰接回利用。

## 非目标
不改建图算法与时间窗口径；不改同步；不做 R8/R10。

## 验收标准（可测）
- [x] 总览一览行对 `recentCount === 0` 显示「荒高地」小签；详情事实行加徽标与中性一句说明。
- [x] 标签高地详情操作区「把这片当今天的回顾范围」写入本机 `scopeTag`（标签 key）并就地确认（无 Toast）；新增 `withScopeTag` 带单测。
- [x] 先把 `RegionPanel` 拆到 `components/map/MapRegionPanel.tsx`，`MapDetail.tsx` 不超存量基线；文案进 `mapCopy.ts`、颜色只用 `map.css` token。
- [x] `pnpm verify` 全绿。

## 实际改动与偏差


`MapDetail.tsx` 494 → 358 行，新增 `MapRegionPanel.tsx` 162 行；`CognitiveMapView.tsx` 仅加 `scopeNotice` 会话态与 `setScope`。未加组件级 DOM 测试（样式/交互卡）。

## 涉及文件
`components/map/{MapDetail.tsx,MapRegionPanel.tsx}`、`views/CognitiveMapView.tsx`、`design/mapCopy.ts`、`styles/map.css`、`domain/review/reviewPrefs.ts(+test)`、`docs/adr/0045-*.md`、本卡与索引。
总览对近 30 天无新增的高地标荒高地，详情可设今天的回顾范围并只写本机偏好；RegionPanel 拆出新文件保行数基线
