# M106-01 · 文档页标题图标与标题同行

档位：M
何时读我：改文档页头部（`DocHead` / `DocIconPicker` / `styles/docs/doc-page.css` 的 `.docs-head` 区）布局时。上游：`docs/design/knowledge-base-docs.md` §3.3。

## 目标

- 有图标时图标与标题同一行（图标在左、对齐标题首行），不再独占一行把标题推下去。
- 无图标时标题贴正文列左缘顶部；「添加图标」幽灵按钮不占布局行，悬停 / 聚焦 / 展开时浮现在标题上方。

## 非目标

不改图标数据与选择器交互；不改标题字号、正文排版与编辑态自动保存。

## 验收标准（可测）

- [x] 有图标时 `.docs-doc-icon-trigger` 与 `.docs-head h1` 同一行：图标右缘 ≤ 标题左缘，图标顶部与标题顶部差 ≤ 8px
- [x] 无图标时 `.docs-head h1` 顶部与 `.docs-head` 顶部对齐，「添加图标」按钮不占布局高度
- [x] 阅读态 / 编辑态切换图标、标题、元信息位置仍不跳动（`docs-edit-entry-chrome` 既有用例通过）
- [x] 1440 / 390 宽截图复核无重叠、无溢出；`pnpm check` 与相关 E2E 通过

## 涉及文件（预期）

`apps/web/src/components/docs/DocHead.tsx`、`apps/web/src/styles/docs/doc-page.css`、`e2e/docs-edit-entry-chrome.spec.ts`、`docs/design/knowledge-base-docs.md`

## 实际改动与偏差



改动：`DocHead` 标题外包 `.docs-head-title`；`.docs-head` 改两列网格（图标列 + 标题列，元信息跟标题列），无图标时收起图标列、幽灵「添加图标」绝对定位浮在标题上方；`page-chrome.css` 窄屏顶栏下边距改 `var(--space-8)` 给浮动按钮留高度；补 E2E 同行/不占行断言并同步设计文档 §3.3。
偏差：无。

## 验收证据

- 单测与静态检查：`pnpm check`（typecheck + 全包单测 + oxlint）通过。
- E2E：`docs-edit-entry-chrome` / `docs-tree` / `docs-polish` / `docs-editor` 共 26 passed（含新增「标题图标与标题同行；无图标时『添加图标』不占布局行」）。
- 截图（`.screenshots/m106-01/`）：`icon-desktop.png`（图标 44px 与标题同行、元信息对齐标题左缘）、`noicon-desktop.png` / `noicon-desktop-hover.png`（标题贴顶、悬停浮现「添加图标」）、`icon-mobile.png` / `noicon-mobile-touch.png`（390 宽无溢出、不叠顶栏）。
- 质量门：`pnpm verify` → VERIFY_OK（guards / check / build / budget / docs-facts 等全绿）。
文档页标题图标改为与标题同行（图标在左、对齐首行）；无图标时标题贴正文左缘，「添加图标」浮在标题上方不占布局行；同步设计文档与 E2E 断言。
