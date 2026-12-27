# M140-01 · 板块脉络「左图右读」重做

档位：L
何时读我：实现/评审板块脉络页左图右读、接线与自检时。上游：`docs/design/thinking-tools-atlas-optimization.md`；依赖：M139-02。

## 目标

把九板块脉络页重做为「左图右读」：左侧「骨架」按层展示节点与层间交接、可切层概览；右侧同步呈现选中讲的读法、推翻的默认、容易读偏、怎么用与下一层，并可去读原文；「接线」页给出基石托举、板块互接与卷首尾声关联。移动端改为横向层条 + 层内列表。

## 非目标

不改讲次正文与静态目录，不改阅读页结构（由 M142-01 负责），不引入新依赖。

## 视觉目标

- 参考：`docs/design/mockups/thinking-tools/03-section-atlas.png`（纸墨金 editorial，左栏 sticky 骨架、右栏读法卡片）。
- 要点：① 左栏固定宽度骨架 + 右栏宽读法，头图引文与统计胶囊克制；② 节点选中用金色浅底 + 左轨道圆点，不以重描边争夺注意力；③ 移动端层条横向可滑，选中层在层概览与层内节点间切换。

## 拆解与依赖（L 档必填）

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 骨架左栏与 tab 常驻 DOM（hidden 切换）、节点选择 replaceState、层概览与自检跳转 | `SectionAtlas.tsx` | `pnpm --filter @note/web exec tsc --noEmit` | — |
| 2 | 右栏读法卡片、层概览与下一层抽成独立模块 | `SectionAtlasReading.tsx` | 单测 + E2E | 1 |
| 3 | 接线页：01 托举八板块、02–09 基石/互接/书挡三类区块与可点目标 | `AtlasConnections.tsx` | `e2e/tools.spec.ts` › 01 / 02–09 脉络用例 | 1 |
| 4 | 左图右读、接线与移动层条样式重写；对比度与无障碍修正 | `styles/section-atlas.css`、`styles/atlas-wiring.css` | `pnpm verify:guards` + axe + 截图 | 1–3 |
| 5 | 端到端与截图验收、收尾 | `e2e/tools.spec.ts`、本卡 | `pnpm test:e2e e2e/tools.spec.ts` | 4 |

## 验收标准（可测）

- [x] 02 成长战略 `#/learn/deep/growth`：4 组 `.sa-group`、15 个 `.sa-node`，默认选中 017 安全感；点 018 右栏切换且地址变为 `#/learn/deep/growth/018`
- [x] 01 `#/learn/deep/worldview`：3 组 6 节点，默认 001，读法含 `.sa-overturns`、3 段 `.sa-reading p`、2 项 `.sa-fact`；点击层标题出现 `.sa-layer-overview` 并回到板块脉络地址
- [x] 接线：01 为 `.sa-wire-block`×2 + `.sa-wire-section`×8 + `.sa-wire-stone`×24 + `.sa-wire-bookend`×2；成长战略为 3 区块、6 行（4 基石 + 2 书挡）、4 对互接；点基石/板块/书挡到达对应目标
- [x] 自检 6 问可点并定位右栏；去读原文后返回文案为「返回板块脉络」并回原脉络定位，显示 `.sa-read-mark`
- [x] 各板块深链与数据规模一致：decision 4/16、learning 4/10、money 4/10、society 4/14、leader 4/10、evolution 3/8、meta 4/10
- [x] 移动端显示 `.sa-mobile-bar`、4 条 `.sa-mobile-layer` 与 `.sa-mobile-pager`；层概览与层内切换可用
- [x] `pnpm test:e2e e2e/tools.spec.ts` 与 axe（浅/深）无 serious/critical；`pnpm check`、`pnpm verify:guards` 通过

## 验收证据

- E2E：`e2e/tools.spec.ts` 11 passed ›「01 基本世界观并入脉络…」与「板块脉络 02–09…」覆盖默认选中、节点切换、层概览、自检、接线三类、旧 diji 兼容与各板块深链；「移动端…」覆盖层条与层概览；axe 用例覆盖 `worldview/006`、`growth/009` 等浅/深色。
- 截图：`.screenshots/atlas-check/03-growth-atlas.png`（1440 浅）、`03b-growth-wiring.png`（接线 tab）、`03c-worldview-atlas.png`、`08-growth-mobile.png`（390 浅）；左侧层链、右侧读法三块对齐，移动层条可滑、层编号不换行。
- 视觉修正记录：对照截图修正层编号「第1层」纵向换行（`.sa-layer-no` 改 `min-width` + `nowrap`）与引文署名统一「板块脉络」。
- 无障碍修正：Axe 检出 `.sa-count` / 非激活 `.sa-tab` / `.sa-card-no` 对比度与 `#sa-node-039` 标签不匹配，已改为 `--accent-hover` / `--ink-muted-strong` 并移除冗余 `aria-label`；复查各板块脉络页为 0。
- 命令：`pnpm --filter @note/web exec tsc --noEmit` 0 错误；`pnpm check` 通过；`pnpm verify:guards` GUARDS_OK（1181 文件 / 359 文档）。

## 截图证据

- 1440 浅（`03-growth-atlas.png`）：左栏骨架与层间交接卡紧凑、右栏读法卡片层级清楚，选中节点金底 + 金点不抢字；`03b-growth-wiring.png` 接线三区块分隔清晰。
- 390 浅（`08-growth-mobile.png`）：顶部层条横向滑动、下方内容单列，无横向溢出。
- 结论：符合纸墨金视觉令牌与 UI 清单（单一主行动、字阶 ≤3、间距同台阶、无裸控件）。

## 涉及文件（预期）

`apps/web/src/components/tools/{SectionAtlas,SectionAtlasReading,AtlasConnections}.tsx`、`styles/section-atlas.css`、`styles/atlas-wiring.css`。

## 规模 / 风险

约 5 文件 / 1500 行（样式占大头）；风险：tabpanel 常驻 DOM 的 aria 关联、移动端层条与层概览切换、对比度阈值。

## 实际改动与偏差



- 拆出 `SectionAtlasReading.tsx` 控制组件行数；两个 tabpanel 改为常驻 DOM + `hidden` 以满足 `aria-controls`；`section-atlas.css` 整体替换旧样式（837 行）。
- 拆出 SectionAtlasReading.tsx 控制组件行数；两个 tabpanel 改为常驻 DOM + hidden 以满足 aria-controls；section-atlas.css 整体替换旧样式（837 行）。
