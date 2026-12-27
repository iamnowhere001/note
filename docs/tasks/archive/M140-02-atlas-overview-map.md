# M140-02 · 九板块总图

档位：L
何时读我：实现/评审 `#/learn/atlas` 九板块总图、SVG 关系线与右栏详情时。上游：`docs/design/thinking-tools-atlas-optimization.md`；依赖：M139-02。

## 目标

新增 `#/learn/atlas` 九板块总图：8 个方法板块按 4×2 排布，01 基本世界观作为基座承载 6 块基石，卷首与尾声作为两扇门；选中任一对象高亮相关曲线/托举虚线，右栏展示其层链、基石、互接与书挡关联，并可直接进入板块脉络、读原文或书挡拆解；移动端降级为竖向谱系列表。

## 非目标

不引入图形库（纯 SVG + CSS 坐标）；不把总图数据写入存储或协议。

## 视觉目标

- 参考：`docs/design/mockups/thinking-tools/02-atlas-overview.png`。
- 要点：① 点纸底纹舞台衬白节点，选中节点暖金描边、无关节点降噪，关系线分为实线互接与虚线托举；② 基座横向纸面含 6 个基石按钮，卷首/尾声门放在舞台对角；③ 右栏 320–360 宽，标题—说明—事实—层链/列表—CTAs 顺序固定。

## 拆解与依赖（L 档必填）

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 总图路由 `atlasRoutes.ts`（`#/learn/atlas`、书挡拆解 hash）接入 `LearnView` | `domain/tools/atlasRoutes.ts`、`views/LearnView.tsx` | `tsc --noEmit` | M139-02 |
| 2 | 总图舞台：8 节点 + 基座 6 基石 + 两书挡门 + SVG 关系/托举曲线 | `components/tools/AtlasOverview.tsx` | E2E › 九板块总图 | 1 |
| 3 | 右栏 `AtlasSidePanel`：默认预览、板块层链/基石/互接、基石托举、书挡关联 9 板块与 CTA | `components/tools/AtlasSidePanel.tsx` | E2E + 单测 | 2 |
| 4 | 总图样式与响应式、移动端竖向谱系 | `styles/atlas-graph.css` | `pnpm verify:guards` + 截图 | 2–3 |
| 5 | 端到端、axe、截图与收尾 | `e2e/tools.spec.ts`、本卡 | `pnpm test:e2e e2e/tools.spec.ts` | 4 |

## 验收标准（可测）

- [x] `#/learn/atlas` 渲染 `.atlas-node`×8、`.atlas-stone`×6、`.atlas-gate`×2，基座名称为「基本世界观」；默认右栏标题「九板块总图」
- [x] 点成长战略节点 → `.atlas-node--growth[aria-pressed="true"]`，右栏标题成长战略、含「踩 4 块基石」与互接区，主按钮进入 `#/learn/deep/growth`
- [x] 点基石「内核」→ 右栏含「读这一讲 · 006 内核 →」与返回 01 脉络按钮，按钮进入 `#/learn/deep/worldview/006` 并定位 `#sa-card-006`
- [x] 点卷首门 → 右栏列出 9 个关联板块，主按钮进入 `#/learn/atlas/preface`
- [x] 移动端 390 宽 `.atlas-stage` 隐藏、`.atlas-mobile-list` 可见，`.atlas-mobile-item`×11、`.atlas-mobile-stone`×6，点尾声项进入拆解页
- [x] 首页三栏带与移动列表入口可达总图；axe（浅/深）无 serious/critical

## 验收证据

- E2E：`e2e/tools.spec.ts` ›「九板块总图：8 板块 + 基座 6 基石 + 卷首尾声门…」与「移动端：总图竖向谱系…」全部通过；首页用例验证「打开总图 →」进入 `#/learn/atlas`。
- 截图：`.screenshots/atlas-check/02b-atlas-growth.png`（1440 浅，选中成长战略）、`07-atlas-mobile.png`（390 浅，竖向谱系）。
- 视觉自检：舞台 4×2 节点间距均匀、选中成长节点金边与 4 条实线互接 + 托举虚线可见、右栏层次清楚；移动端卷首/基座/9 板块/尾声顺序完整，无横向溢出。
- 修正记录：右栏书挡关联列表由 8 项改为 `allAtlasSections()` 9 项（覆盖 01 基本世界观）；桌面节点移除冗余 `aria-label` 以避免与可见文本顺序不一致。
- 命令：`pnpm test:e2e e2e/tools.spec.ts` 11 passed；`pnpm check`、`pnpm verify:guards` 通过。

## 截图证据

- 1440 浅（`02b-atlas-growth.png`）：点纸舞台 + 白节点 + 金色选中，右栏「成长战略」含层链、4 基石、4 对互接；视觉符合 mockup 02。
- 390 浅（`07-atlas-mobile.png`）：总图退化为竖向列表，基座 6 基石为可点 chips；底部内容可继续滚动，无横向滚动条。

## 涉及文件（预期）

`apps/web/src/components/tools/{AtlasOverview,AtlasSidePanel}.tsx`、`domain/tools/atlasRoutes.ts`、`styles/atlas-graph.css`、`views/LearnView.tsx`（路由分支）。

## 规模 / 风险

约 5 文件 / 1300 行；风险：SVG 曲线终点与基座坐标对齐、桌面/移动切换、右栏高度与滚动。

## 实际改动与偏差



- 拆出 `AtlasSidePanel.tsx` 控制行数；SVG 托举路径终点调至基座上方（y=540、控制点 420）；右栏书挡关联补齐 01 共 9 板块。
- 拆出 AtlasSidePanel.tsx 控制行数；SVG 托举路径终点调至基座上方（y=540、控制点 420）；右栏书挡关联补齐 01 共 9 板块。
