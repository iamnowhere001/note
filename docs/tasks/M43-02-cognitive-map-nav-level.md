# M43-02 · 认知地图导航层级：与每日回顾平级的一级入口

何时读我：改侧栏主导航（`SideNav`）、认知地图路由（`app/router.ts`）或地图页头时。上游：ADR-0028、`docs/design/visual-system.md` §5.15、体验不变量 E3/E9；依赖：M43-01。

## 目标

把认知地图从「随机漫步」子项提升为侧栏一级入口，与每日回顾 / 每周回顾 / 随机漫步 / 学习 / 统计平级；导航渲染收敛为单一数据驱动列表，去掉特判分支与子项样式；地图使用独立路由 `#/map`，旧 `#/random/map` 深链保持兼容。

## 非目标

不改地图建图 / 布局 / 解读算法；不改协议 / schema / 同步 / Worker；不新增运行时依赖；不改随机漫步双步法与回顾模块。

## 验收标准（可测）

- [ ] 侧栏六个入口平级：每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 学习 / 统计；认知地图不再使用 `.nav-children` / `.nav-item-sub` 缩进样式。
- [ ] `SideNav` 用单一 `NAV_ITEMS` 数据驱动渲染，无 `key === 'random'` 特判；地图图标与其他入口同为 16px。
- [ ] `#/map` 进入地图视图；`#/random/map` 旧深链仍解析到地图；`#/random` 仍为随机漫步；`router.test.ts` 覆盖三者。
- [ ] 随机漫步页头入口指向 `#/map`；地图页头不再带「随机漫步 ·」前缀。
- [ ] `e2e/map.spec.ts` 从侧栏一级入口与随机漫步页头两路进入地图，URL 断言统一用 `#/map`。
- [ ] `pnpm check` / `pnpm verify` 全绿；截图目检侧栏一级导航与地图页。

## 涉及文件（预期）

`apps/web/src/components/SideNav.tsx`、`app/router.ts`、`app/router.test.ts`、`App.tsx`、`views/CognitiveMapView.tsx`、`styles/sidebar.css`、`e2e/map.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0028-cognitive-map.md`、`docs/design/visual-system.md`、`docs/tasks/M43-01-cognitive-map.md`、本卡、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：工作区有并行同步改动，勿覆盖无关文件；e2e 侧栏选择器需限定主导航 `nav`，避免与随机漫步页头入口同名歧义。

## 实际改动与偏差

认知地图从「随机漫步」子项提升为侧栏一级入口（与每日回顾等平级），SideNav 收敛为 NAV_ITEMS 单一数据驱动并移除特判与子项样式；规范路由 #/map，旧 #/random/map 保留兼容；页头去掉「随机漫步 ·」前缀，router/e2e/截图脚本与 ADR/visual-system 同步。
验证：`pnpm check`、map e2e 3 例、`pnpm verify:ux`、`pnpm build`、`pnpm verify:budget` 全绿；home/map 浅色截图目检通过。偏差：`pnpm verify` 全量未绿——工作区并行的回收站任务把 `apps/web/src/design/copy.ts` 推到 607 行，触发单文件 ≤600 行红线；该文案改动不属本卡范围，未越界拆分，待对应任务拆模块后复跑。
