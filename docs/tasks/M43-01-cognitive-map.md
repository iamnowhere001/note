# M43-01 · 认知地图：等高线地形、金色高地、本机解读与大模型命名/解读接缝

何时读我：改认知地图（规范路由 `#/map`，旧 `#/random/map` 兼容）、`domain/map/*`、`styles/map.css` 或侧栏导航时（层级后续调整见 M43-02）。上游：ADR-0028、`docs/design/visual-system.md` §5.15、体验不变量 E3/E4/E5/E8/E9；依赖：M41-01。

## 目标

在「随机漫步」下新增「认知地图」：把全部卡片在本机即时汇成一片暗色等高线地形——标签成金色高地、未打标的相近卡片自成一丘、牵引曲线表示高地相近；配本机「地形解读」与高地详情（线索词、相连高地、代表卡片、看标签、从这里开始漫步）；为大模型预留命名与解读接缝（本版本零网络请求）。参考 flomo PRO 的「认知地图」观感，但保持 note 的本地优先与「纸 · 墨 · 金」语言。

## 非目标

不改协议、schema、同步与 Worker；不新增运行时依赖；不调用任何大模型/云端接口；不改随机漫步循迹/随缘算法与每日/每周回顾；不做云端同步的地图快照。

## 验收标准（可测）

- [x] `cognitiveMap.test.ts`：顶层标签成高地、未打标卡片归片/聚类/残留、代表卡片与起点、线索词、牵引边、空输入、确定性布局与 5000 张性能护栏。
- [x] `contours.test.ts`：等高线 8 档、坐标确定性、星点上限与单点稳定。
- [x] `mapInsight.test.ts`：本机总览/高地解读、年龄与缓存键、`readLlmMap` 合法性校验与回落、`buildMapPrompt` 约束。
- [x] 路由与导航：`#/random/map` 懒加载视图；侧栏「随机漫步」下挂「认知地图」子项（`SideNav`），随机漫步页头给出入口；`<main>` 在 map 视图放宽到 1180px。
- [x] 地形舞台：固定暗色画布（`--map-*` 令牌）、等高线/星点/金点光晕、牵引曲线（选中显示「牵引 N%」）、节点 `aria-pressed` 与 44px 命中区、滚轮缩放（1–2.4×）、拖动平移、+/−/复位、双击复位、点空白/Esc 退选、图例与缩放控件。
- [x] 面板总览：本机推演/大模型解读徽标、地形解读、2×2 数据（已汇入/认知高地/高地牵引/最早落笔）、地形之最、高地一览（占比条，点按选中）。
- [x] 高地详情：返回全部高地、类型眉题、衬线名称、事实行、本机解读、线索词、相连高地（百分比 + 共写/共享线索，点按切换）、代表卡片（点按进时间线该卡）、「从这里开始漫步」（写会话后跳 `#/random` 直接循迹第一步）、标签高地「看这个标签」。
- [x] 空态「地形还没有隆起」+「去写一张」；窄屏上下堆叠并自动把详情滚进视野；`prefers-reduced-motion` 关闭过渡；文案全部来自 `design/mapCopy.ts`，颜色只走令牌，无成功类 Toast。
- [x] `e2e/map.spec.ts` 3 例通过、axe 无 serious/critical；`pnpm screenshot map map-detail` 浅/深与 390×844 目检。
- [x] `pnpm verify` 全绿；首屏预算内（视图与 `styles/map.css` 懒加载）。

## 涉及文件（预期）

`apps/web/src/domain/map/{mapTypes,mapTerms,mapLayout,cognitiveMap,contours,mapInsight}.ts` + 单测、`design/mapCopy.ts`、`copy.ts`、`components/Icon.tsx`、`components/SideNav.tsx`、`components/Sidebar.tsx`、`components/map/{MapCanvas,MapDetail}.tsx`、`views/CognitiveMapView.tsx`、`views/RandomView.tsx`、`App.tsx`、`app/{router,lazyViews}.ts`、`domain/walk/walkSession.ts`、`styles/{tokens,map,sidebar}.css`、`e2e/map.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0028-*.md`、`docs/design/visual-system.md`、`docs/architecture/overview.md`、`docs/README.md`、`docs/tasks/README.md`、本卡、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`copy.ts`/`Sidebar.tsx`/`App.tsx` 贴近 600 行红线（mapCopy 独立并入、导航抽 `SideNav`、App 保持紧凑单行）；5000 张卡片建图性能（约 65ms，仅卡片集合变化时重建）；窄屏节点标签拥挤与固定暗色画布对比度（axe 校验）。

## 实际改动与偏差

在「随机漫步」下新增认知地图（#/random/map）：domain/map 建图/布局/牵引边/等高线/本机解读与大模型命名解读缓存接缝、mapCopy 文案、SideNav 侧栏子项与随机漫步页头入口、墨色等高线 SVG 舞台 + HTML 节点（缩放/平移/复位/Esc）、总览与高地详情面板（线索词/相连高地/代表卡片/看标签/从这里开始漫步）、懒加载 map.css 与 --map-* 固定暗色令牌。偏差：仅 map 视图放宽 <main> 到 1180px；本版本零网络请求。验证：map 单测 18 例 + e2e 3 例（axe 0 serious/critical）+ 浅/深/移动截图目检；pnpm verify 全绿（JS 185.2/200KB、CSS 14.9/15KB）。
后续调整（M43-02）：认知地图已提升为侧栏一级入口，规范路由改为 `#/map`（原 `#/random/map` 保留为兼容深链）；SideNav 改为数据驱动单一列表，页头去掉「随机漫步 ·」前缀。
