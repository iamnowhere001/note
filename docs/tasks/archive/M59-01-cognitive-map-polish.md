# M59-01 · 认知地图体验深度优化：命名干净、地形可探索、面板可达、地形可保存

何时读我：改认知地图（`#/map`）的建图命名、画布手势/缩放、右侧面板、`domain/map/mapExport.ts`、`styles/map.css` 或 `e2e/map.spec.ts` 时。上游：ADR-0028、`docs/design/visual-system.md` §5.15、体验不变量 E3/E4/E5/E8/E9；依赖：M43-01、M43-02、ADR-0032。

## 目标

把认知地图从「能看」推进到「好用、可信、可带走」：高地命名不被正文里的原始 ID / URL / 长串污染并保证互不重名与长度上限；硬性守住总高地数量上限并让标签、内容簇、零星随记的取舍确定可解释；修复地形解读在最强牵引不涉及最大高地时的误报，并在总览补上「牵引最紧」；画布支持触屏拖拽与双指缩放、缩放时节点与标签不放大失真、选中高地自动可见、底部节点标签翻到上方不被裁切；面板切换保留总览滚动位置并正确归还焦点；新增「保存地形图」把当前地形导出为可分享的独立 SVG（本机生成，零新增依赖）。

## 非目标

不改协议 / schema / 同步 / Worker；不新增运行时依赖；不改变随机漫步双步法与回顾模块；不做云端地图快照或任何默认联网请求；不修改 `styles/tokens.css` 的 11 个不变量色。

## 验收标准（可测）

- [x] 高地命名：正文以原始 ID / URL / 长 hex 开头不成为高地名；名称 ≤ 12 字素；同图高地互不重名；线索词过滤长随机 token；单测覆盖。
- [x] 线索词：3 张以上的高地优先只用反复出现的词，减少一次性跨词碎片；无复现词再回落低频词。
- [x] 高地上限：`maxRegions` 为硬上限（默认 12 = 7 标签 + 4 内容簇 + 1 零星随记），超出时最小内容簇并入零星随记且不丢任何卡片；单测覆盖默认与自定义上限。
- [x] 解读修复：最强牵引不涉及最大高地时如实写两片高地名称与百分比；总览「地形之最」新增「牵引最紧」可点选。
- [x] 总览高地一览显示近 30 天新增 `+N`；块级 aria-label 说明完整数量与新增。
- [x] 画布：`mapView.ts` 纯函数覆盖夹取/以点缩放/双指缩放/把选中点滚入视野；触屏单指平移（放大后）与双指缩放；`touch-action` 随缩放切换；节点随缩放反向补偿，标签不巨大化且超长省略；底部节点标签放上方。
- [x] 面板：总览 ↔ 详情切换重置/恢复面板滚动且归还焦点到触发项；从画布点选不抢焦点；代表卡片 / 相近高地 / 开始漫步按钮补齐可读 aria-label。
- [x] 保存地形图：页头「保存地形图」导出 `note-map-YYYYMMDD.svg`，独立 SVG 含标题、等高线、星点、牵引边、节点名、日期与说明；文案来自 `design/mapCopy.ts`；`mapExport.test.ts` + e2e 下载断言通过。
- [x] `pnpm verify` 全绿；`e2e/map.spec.ts` 通过；`pnpm screenshot map map-detail` 浅/深/移动目检无标签裁切与溢出。

## 涉及文件（预期）

`apps/web/src/domain/map/{mapNames,mapView,mapExport,mapLayout,mapTypes,mapTerms,cognitiveMap,mapInsight}.ts` + 单测、`design/mapCopy.ts`、`views/CognitiveMapView.tsx`、`components/map/{MapCanvas,MapDetail}.tsx`、`styles/map.css`、`e2e/map.spec.ts`、`docs/{adr/0028-cognitive-map.md,design/visual-system.md,spec/Note-产品与技术方案-v3.0.md,architecture/overview.md,tasks/README.md}`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`MapCanvas` 指针手势状态复杂（多指、取消、点击清除）需仔细回收；SVG 导出需避免注入与裸色值（颜色由 `getComputedStyle` 读 `--map-*`）；`copy.ts` 贴近 600 行红线，新增文案全部放 `mapCopy.ts`；截图场景画布尺寸需复核标签省略与图例避让。

## 实际改动与偏差

命名清洗与去重（原始 ID/链接不成名、≤12 字素、线索词优先复现词）；总高地硬上限 12 且裁剪最小内容簇并入零星随记不丢卡片；修复最强牵引不涉及最大高地时的解读误报，总览补「牵引最紧」与近 30 天 +N。画布抽出 mapView 支持触屏单指平移/双指缩放、缩放反向补偿与标签限宽省略、选中自动回到视野；面板切换恢复滚动并归还焦点；新增「保存地形图」经 mapExport 导出独立 SVG（颜色读 --map-*，不联网）。验证：pnpm verify 全绿；map 域单测 39 例、e2e/map.spec.ts 4 例、浅/深/移动截图目检通过；偏差：新增 mapNames/mapView/mapExport 模块与单测。
