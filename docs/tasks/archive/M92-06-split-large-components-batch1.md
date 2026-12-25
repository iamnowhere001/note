# M92-06 · 大文件收敛第一批：更新提示 / 侧栏 / 笔记卡片按职责拆分

何时读我：改 `shell/UpdateIndicator.tsx`、`shell/Sidebar.tsx` 或 `notes/MemoCard.tsx` 及其新拆子模块时。

## 背景与痛点
- 行数棘轮基线里三张界面卡超 400 行：`shell/UpdateIndicator.tsx` 570、`shell/Sidebar.tsx` 579、`notes/MemoCard.tsx` 540，样式表、子面板、热力组件、列表区与卡片主体混在一个文件，改一处要通读整文件。
- 这三张文件均在 `scripts/verify/line-budget-allow.json` 里占额度（只许减不许增），每次加功能都被迫先拆别处。

## 目标
1. `UpdateIndicator.tsx` 拆出内联样式表 `updateIndicatorStyles.ts` 与浮层面板 `UpdatePanels.tsx`（`PopHead` / `NotesList` / `UpdateStatePanel` / `InstalledPanel`）。
2. `Sidebar.tsx` 拆出 `SidebarHeat.tsx`（`MiniHeatmap` / `Stat`）与 `SidebarTopics.tsx`（主题列表 + 回收站入口）。
3. `MemoCard.tsx` 拆出 `MemoCardBody.tsx`（标签/正文折叠/线索/附件/定位/批注区）与 `useMemoCardController.ts`（编辑锚定/溢出测量/菜单与批注状态/复制计时等交互状态机，卡片 JSX 留在 `MemoCard.tsx`）。
4. 三个既有文件都降到 400 行以下并从 `line-budget-allow.json` 删除三条目；所有新文件 ≤400 行。
5. DOM 结构、class、aria 属性、交互与文案完全不变。

## 非目标
不改 CSS/样式表（样式像素不变）、不改交互行为与文案、不新增依赖、不拆 `icons/Icon.tsx`（图标集合）与 `App.tsx`。

## 验收标准（可测）
- [x] 三个既有文件 `lines.length ≤ 400` 且在 `line-budget-allow.json` 中无条目；新文件均 ≤400 行
- [x] `pnpm check`（typecheck + 单测 + oxlint）通过
- [x] `pnpm verify:guards` 与 `pnpm verify` 输出 `VERIFY_OK`（无 `NEW_FILE_TOO_LONG` / `FILE_GREW_OVER_BUDGET`）
- [x] 定向 E2E：`desktop-update`、`home-polish`、`related-dialog`、`trash`、`home-menu` 通过
- [x] 复核拆分后 DOM 不变：`MemoCard` 仍输出 `li.memo-item` 与同一批 class/aria，`Sidebar` 仍输出 `aside.sidebar` 与同一批列表/弹窗

## 涉及文件（预期）
- 修改：`components/shell/UpdateIndicator.tsx`、`components/shell/Sidebar.tsx`、`components/notes/MemoCard.tsx`、`scripts/verify/line-budget-allow.json`、`docs/tasks/README.md`
- 新增：`components/shell/updateIndicatorStyles.ts`、`components/shell/UpdatePanels.tsx`、`components/shell/SidebarHeat.tsx`、`components/shell/SidebarTopics.tsx`、`components/notes/MemoCardBody.tsx`、`components/notes/useMemoCardController.ts`、`docs/tasks/M92-06-split-large-components-batch1.md`

## 规模 / 风险
约 10 文件 / 净增少量拆分样板；风险：中（DOM 或状态归属漏传会打破 E2E 的焦点/菜单/折叠断言，靠定向 E2E 与既有单测兜底）。

## 验收证据
- 行数（wc -l）：`UpdateIndicator.tsx` 249 / `updateIndicatorStyles.ts` 140 / `UpdatePanels.tsx` 210；`Sidebar.tsx` 380 / `SidebarHeat.tsx` 158 / `SidebarTopics.tsx` 79；`MemoCard.tsx` 362 / `MemoCardBody.tsx` 132 / `useMemoCardController.ts` 199；全部 ≤400 行
- 基线：`scripts/verify/line-budget-allow.json` 删除 `notes/MemoCard.tsx`、`shell/Sidebar.tsx`、`shell/UpdateIndicator.tsx` 三条目；`pnpm verify:guards` → `GUARDS_OK`
- 质量门：`pnpm check`（12 tasks successful，oxlint 0 warnings/0 errors）；`pnpm verify` → `VERIFY_OK`（16.8s）
- 定向 E2E：`pnpm test:e2e desktop-update home-polish related-dialog trash home-menu` 31 passed
- 偏差：`MemoCard` 原计划的 `MemoCardActions.tsx` 改为 `useMemoCardController.ts`（状态/副作用集中），避免把 30+ 回调 props 横传；DOM 与 class/aria 未变

## 实际改动与偏差

UpdateIndicator/Sidebar/MemoCard 三个 400+ 行界面组件按职责拆成 6 个子模块，三文件均降到 <400 行并移出行数基线
