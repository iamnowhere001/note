# M138-01 · 认知地图总览版式重排（地形为主、旁白收口、一览通栏）

档位：L
何时读我：调整认知地图总览 / 高地详情版式、面板滚动或高地一览布局时。上游：`docs/design/visual-system.md`、`docs/design/design-system.md`、`docs/design/ui-checklist.md`。

## 目标

- 总览态形成「地形为主、旁白收口、一览通栏」的稳定骨架：地图舞台与右侧解读并排等高，高地一览移到下方通栏多列索引。
- 去掉窄栏内的四层重复信息与面板内嵌滚动：统计改一行发丝数据条，地形之最改 2×2 紧凑格，面板高度与地图舞台接近。
- 选高地后详情自然滚动（桌面保留地图吸附），窄屏落点从详情顶部（返回按钮）开始。

## 非目标

不改建图 / 牵引 / 解读 / 导出算法与数据口径；不改文案与功能入口；不改协议 / schema / 依赖；不动首屏预算。

## 视觉目标（参考图 + 3 个具体点）

参考：现有「周报纸 / 今日签」Editorial Paper 纸面（无需外部图）。
1. **一张地图舞台压住左列**：暗色地形画布 + 顶部栏 + 图例保持原样，右栏不高于舞台，不再出现左列大片空白。
2. **右栏是旁白**：地形解读（左金线）→ 四格发丝数据条（衬线数字 + 单位换行）→ 地形之最 2×2 紧凑格；整栏无内嵌滚动。
3. **一览是索引**：`panel` 通栏纸面置于舞台下方，高地行按 `auto-fill minmax(17rem, 1fr)` 排 3–4 列，每行名称 + 近 30 天/荒高地 + 条数占比 + 细金条。

## 拆解与依赖（L 档必填）

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 拆出 `MapRegionList` 通栏索引，总览面板去掉列表与 kicker | `components/map/MapRegionList.tsx`、`MapDetail.tsx` | `pnpm --filter @note/web typecheck` | — |
| 2 | 总览面板重构：统计发丝条、地形之最 2×2；返回焦点兼容面板外触发项 | `components/map/MapDetail.tsx`、`views/CognitiveMapView.tsx` | `e2e/map.spec.ts` | 1 |
| 3 | 样式重排：拆出 `map-layout.css`，面板 sticky/详情静态、发丝数据条、2×2 地形之最、通栏索引与移动端 scroll-margin；守住行数/零散 px 棘轮 | `styles/map.css`、`styles/map-layout.css`（新） | `pnpm verify:guards` + `pnpm screenshot map map-detail` | 2 |
| 4 | 截图自评、相关 E2E、`pnpm verify` 与收尾证据 | 本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify`、`e2e/map*.spec.ts`、`verify:full` | 3 |

## 验收标准（可测）

- [x] 总览态 `.map-layout` 内高地一览在舞台下方通栏（`grid-column: 1 / -1`），总览面板内不再有 `.map-region-list`
- [x] `.map-stats` 为 4 列单行发丝数据条；`.map-highlights` 为 2 列网格；面板无内嵌滚动且高度与舞台接近
- [x] 详情态 `.map-panel.is-detail` 不吸顶内滚；返回总览时焦点回到原触发项（含面板外的高地行）
- [x] 窄屏选高地后详情顶部（`.map-back`）在视口内；390 宽无横向溢出
- [x] `pnpm check` / `verify:guards` / `verify:docs-facts` / 相关 E2E 通过；`verify` 仅 `verify:budget` 240.9/240.0KB（入口闭包不含地图分块，属工作区既有改动），如实记录
- [x] 截图证据（1440 浅 / 深、390 浅、多高地压力场景）按清单逐条自评

## 验收证据（L 档必填）

- 版式度量（1440×900 多高地压力场景）：舞台 724×493、旁白面板 372×505（scrollHeight 503 = clientHeight 503，无内嵌滚动）、通栏索引 1116×215 / 3 列（`346px×3`）。
- E2E：`e2e/map.spec.ts` 4 passed（含新增断言：`.map-panel .map-region-list` 为 0、`.map-layout > .map-index` 可见；原焦点归还用例经面板外行触发通过）；`map-insight-next` 4 + `llm-stop` 3 + `settings-llm` 4 全过（共 15 passed）。
- 命令：`pnpm check`、`verify:guards`、`verify:docs-facts` 全绿；`pnpm verify` 除 `verify:budget`（首屏 JS 240.9/240.0KB，地图分块为 dynamic import，入口闭包仅 `index-*.js`）外全绿；`verify:full` 因同一预算门未进入 E2E 阶段，如实记录。

## 截图证据（UI / 样式卡必填）

- `pnpm screenshot map map-detail --out .screenshots/after-map`：1440 浅/深与 390 浅共 6 张。总览：地图舞台与旁白面板底边基本齐平（493/505），无左列大片空白与面板内滚；数据条 4 列一行、单位换行；地形之最 2×2 紧凑格；高地一览通栏 3 列金条索引，脚注紧跟其后；深色下纸面/发丝线对比正常；390 宽无溢出。
- `map-detail-mobile-light`：选高地后滚动落在详情顶部，「全部高地」返回按钮、标题与主按钮均在视口内；`map-detail-desktop-light`：主行动「从这里开始漫步」在首屏可见，详情面板自然滚动、舞台吸顶。
- 清单自评：主行动唯一、字阶 ≤3 级、区块间距一致、hover/focus 保留、无默认控件、圆角/描边统一、数字等宽、无重复说明（去掉「地形总览」眉题与重复卡片体量）。

## 涉及文件（预期）

`apps/web/src/components/map/MapDetail.tsx`、`MapRegionList.tsx`（新）、`apps/web/src/views/CognitiveMapView.tsx`、`apps/web/src/styles/map.css`、`apps/web/src/styles/map-layout.css`（新）

## 规模 / 风险

约 5 文件 / 250 行；风险：焦点归还跨面板、面板高度随文本行数浮动、样式棘轮（行数 / 零散 px）。

## 实际改动与偏差



- 新增 `MapRegionList` 通栏索引与 `styles/map-layout.css`（从 `map.css` 迁出面板/数据条/地形之最/高地行规则，`map.css` 1022 → 818 行、零散 px 189 → 151）；`MapDetail` 总览去掉眉题与列表、加 `is-detail`；`CognitiveMapView` 传入共享 `triggerRef` 并改窄屏滚动落点为详情顶部。
- 偏差：`pnpm verify` 的 `verify:budget` 首屏 JS 超 0.9KB（地图改动只在 lazy 分块，未改入口闭包，未调整阈值）；`pnpm verify:full` 未进入 E2E 阶段；E2E 用相关 4 个 spec 替代实跑。
认知地图总览重排：地图舞台与旁白面板并排齐平，数据条四格一行、地形之最 2×2，高地一览移到舞台下方通栏三列索引；详情态面板自然滚动、地图吸顶，窄屏落点回到返回按钮；新增 map-layout.css 并迁出规则。
