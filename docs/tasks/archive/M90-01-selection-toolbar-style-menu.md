# M90-01 · 文档选区浮条：正文样式下拉可点击并按飞书文档风格重绘

档位：M
何时读我：修改文档编辑态选区工具条（`SelectionToolbar` / `EditorOverlays`）的样式下拉、浮条外观或选区保持逻辑时。上游：[文档主方案](../../design/knowledge-base-docs.md) §3.4 / §8.3；依赖：M88-02、M88-06。

## 目标
选区浮条里的「正文」文本样式下拉当前是原生 `<select>`，父级 `onMouseDown.preventDefault()` 让它点不开；把原生 select 换成自绘下拉（触发按钮 + 弹出菜单，参考飞书文档选区工具条的扁平触发与白色浮层菜单），点击可展开、点选后保留选区并切换块样式，浮条整体改为白底细描边轻阴影与中性悬停态。

## 非目标
不改块命令语义 / Markdown 输出 / 工具条按钮集合；不改斜杠菜单、查找、链接浮层；不改顶栏；不新增运行时依赖。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 选区浮条「正文」下拉改为自绘 menu：触发按钮（当前样式 + 下箭头）、Portal 菜单（正文 / H1–H5，激活项勾选），复用 `useMenuPopover` 定位翻转 / 键盘 / 外点关闭；点击不丢选区，切样式走既有 `onBlock` | `EditorOverlays.tsx`、`WysiwygOverlays.tsx`、`WysiwygEditor.tsx`、`styles/docs.css` | 单测 + E2E：点开菜单、选二级标题得 `h2` 且触发文案回显 | — |
| 2 | 选区保持与 Esc 顺序：编辑器失焦到浮条/菜单时不隐藏浮条；浮条外 pointerdown / focusin 收起；样式菜单打开计入 overlay，Esc 只关菜单并回编辑，不退出编辑 | `WysiwygEditor.tsx`、`WysiwygOverlays.tsx`、`EditorOverlays.tsx` | E2E：打开菜单后 Esc 只关菜单；点击浮条外收起 | 1 |
| 3 | 外观对齐飞书文档截图：浮条白底细边轻阴影、控件圆角与 30px 行高、扁平触发与中性悬停、分隔线；浅深主题与 390 无溢出 | `styles/docs.css` | 截图（1440 浅/深、390）+ axe | 1 |
| 4 | 文案 / 单测 / E2E 回归、设计文档与 CHANGELOG、`pnpm verify` | `docs/design/knowledge-base-docs.md`、`e2e/docs-editor.spec.ts` | `pnpm verify` + 相关 E2E | 1–3 |

## 验收标准（可测）
- [x] 点击选区浮条「正文」能展开样式菜单，选 H2 后选区变二级标题且触发按钮回显「二级标题」（E2E）
- [x] 菜单打开时按 Esc 只关菜单、仍处于编辑态；点浮条外收起浮条（E2E）
- [x] 浮条为白底细描边轻阴影、触发无边框带下箭头、悬停中性灰；1440 浅/深与 390 无遮挡或溢出（截图）
- [x] 既有 `docs-editor` / `docs-editor-polish` / `docs-editor-refs` E2E 与 `pnpm check` 全绿；`pnpm verify` 通过

## 涉及文件（预期）
`apps/web/src/components/docs/editor/{EditorOverlays.tsx,WysiwygOverlays.tsx,WysiwygEditor.tsx,useSelectionBar.ts,useEditorOverlays.ts}`、`apps/web/src/design/docsCopy.ts(+test)`、`apps/web/src/styles/docs.css`、`e2e/docs-editor.spec.ts`、`docs/design/knowledge-base-docs.md`、`CHANGELOG.md`

## 规模 / 风险
约 9 文件 / 200–300 行。风险：自绘菜单焦点移动会触发编辑器 blur，须确保选区状态不丢且不误隐藏浮条；Esc 需沿用全局键盘的 overlay 顺序，避免误退出编辑。

## 实际改动与偏差



改动：选区浮条原生 `<select>` 改为自绘「当前样式 + 下箭头」触发按钮与 Portal 菜单（正文 / 一级–五级标题、勾选态，复用 `useMenuPopover` 定位翻转与键盘导航）；`WysiwygEditor` 拆出 `useSelectionBar`（选区定位、隐藏、浮条/菜单交互期间失焦保留、外点与焦点移出收起）与 `useEditorOverlays`（斜杠 / 块柄 / 样式菜单开合合并上报，Esc 只关菜单并回编辑）；浮条改白底细描边轻阴影与中性灰悬停，`docsCopy` 补 `docsToolbarStyleButton` 让可访问名称包含可见文案（axe label-content-name-mismatch）。
偏差：无；只动选区浮条与样式菜单，块命令与 Markdown 输出不变；`WysiwygEditor.tsx` 抽出两个 hook 以守住 400 行守卫。

验收证据：单测 `pnpm --filter @note/web exec vitest run src/components/docs/editor/selectionBar.test.ts src/design/docsCopy.test.ts` → 6 passed；E2E `pnpm test:e2e e2e/docs-editor.spec.ts e2e/docs-editor-polish.spec.ts e2e/docs-editor-refs.spec.ts` → 19 passed（含样式菜单切 H2、Esc 只关菜单、外点收起、axe 0 serious/critical）；截图 `/tmp/m90-light-1440.png`、`/tmp/m90-menu-light-1440.png`、`/tmp/m90-menu-dark-1440.png`、`/tmp/m90-menu-light-390.png`（390 浮条 x 78.5–311.5、菜单 x 83.5–213.5，无横向溢出）；`pnpm check` 与 `pnpm verify` 全绿。
改动：选区浮条文本样式改自绘菜单与扁平触发（修复下拉点不开），浮条改白底细边轻阴影；抽出 useSelectionBar / useEditorOverlays 守住行数，菜单 Esc 只关菜单不退出编辑；docsCopy 补可访问名称。验证：单测 6 passed、E2E 19 passed（docs-editor / polish / refs）与 pnpm verify 全绿；截图 /tmp/m90-*.png。偏差：无。
