# M106-01 · 文档页标题图标与标题同行

档位：M
何时读我：改文档页头部（`DocHead` / `DocIconPicker` / `styles/docs/doc-page.css` 的 `.docs-head` 区）布局时。上游：`docs/design/knowledge-base-docs.md` §3.3。

## 目标

- 有图标时图标与标题同一行（图标在左、对齐标题首行），不再独占一行把标题推下去。
- 无图标时标题贴正文列左缘顶部；「添加图标」幽灵按钮不占布局行，悬停 / 聚焦 / 展开时浮现在标题上方。

## 非目标

不改图标数据与选择器交互；不改标题字号、正文排版与编辑态自动保存。

## 验收标准（可测）

- [ ] 有图标时 `.docs-doc-icon-trigger` 与 `.docs-head h1` 同一行：图标右缘 ≤ 标题左缘，图标顶部与标题顶部差 ≤ 8px
- [ ] 无图标时 `.docs-head h1` 顶部与 `.docs-head` 顶部对齐，「添加图标」按钮不占布局高度
- [ ] 阅读态 / 编辑态切换图标、标题、元信息位置仍不跳动（`docs-edit-entry-chrome` 既有用例通过）
- [ ] 1440 / 390 宽截图复核无重叠、无溢出；`pnpm check` 与相关 E2E 通过

## 涉及文件（预期）

`apps/web/src/components/docs/DocHead.tsx`、`apps/web/src/styles/docs/doc-page.css`、`e2e/docs-edit-entry-chrome.spec.ts`、`docs/design/knowledge-base-docs.md`

## 实际改动与偏差

（收尾时补）
