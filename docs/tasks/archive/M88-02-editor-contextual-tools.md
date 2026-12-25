# M88-02 · 编辑态上下文工具：撤掉置顶常驻工具栏，选区浮条与顶栏承接命令
档位：L
何时读我：改编辑态工具入口（`DocEditor` / `EditorToolbar` / `EditorOverlays` / `DocToolbar`）或编辑态顶栏布局时。上游：[优化方案](../../design/knowledge-base-optimization.md) §2 P0-5（本卡取代其中「编辑态常驻格式工具条」）、[文档主方案](../../design/knowledge-base-docs.md) §3.4 / §8.3；依赖：M88-01。

## 目标
编辑态正文顶部不再吸一排常驻格式工具条：行内格式走选区浮条（补文本样式下拉：正文 / H1–H5），块操作走斜杠菜单与快捷键，文档级操作（完成编辑、源码切换、查找、更多）收进顶栏并在编辑态一直可见。保留所有现有命令至少一条可发现路径，1440 与 390 均无溢出。

## 非目标
不合并阅读态与编辑态；不改阅读渲染器与 Markdown 源；不改自动保存、同步与协议；不新增颜色 / 字号 / 对齐等格式模型；不做块首手柄与块拖拽（M88-03）。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 顶栏编辑态操作：`DocToolbar` 在编辑态显示 完成编辑 / 源码切换 / 查找 / 更多（专注、打字机、快捷键、复制链接、移动到…、删除）；`DocEditor` 通过回调或 ref 暴露 flush 与模式切换 | `DocToolbar.tsx`、`DocPage.tsx`、`DocEditor.tsx`、`docsCopy.ts` | E2E：编辑态顶栏按钮可见可用 | — |
| 2 | 选区浮条补文本样式下拉（正文 / 一级–五级标题），按当前块显示激活项；B / I / S / 行内代码 / 链接保留 | `EditorOverlays.tsx`、`WysiwygEditor.tsx`、`selectionBar.ts`、`toolbarState.ts` | 单测：选项与 `STYLE_OPTIONS` 同源；E2E：选中段切换 H2 得 `##` | — |
| 3 | 撤掉 `EditorToolbar` 与 `.docs-editor-toolbar` 粘性样式，重排 `.docs-editor` 间距；占位文案保持「输入正文，或键入 / 唤起插入菜单」 | `DocEditor.tsx`、`EditorToolbar.tsx`（删/收）、`styles/docs.css` | E2E：编辑态不存在吸顶格式工具条 | 1、2 |
| 4 | 命令可达性对账：撤销/重做、缩进/反缩进、列表/引用/代码块/分割线/表格/图片改走斜杠菜单、快捷键（Tab、`⌘Z` 等）或顶栏「更多」，无死角 | `EditorToolbar.tsx`、`DocToolbar.tsx`、`useSlashMenu.ts`、`docsSlashItems.ts` | E2E：逐类命令至少一条路径可用，产出的 Markdown 与旧工具条一致 | 3 |
| 5 | 窄屏与移动端：1440 / 390 无横向溢出，选区浮条与顶栏「完成编辑」不遮挡、可触达；浅深主题与 axe | `styles/docs.css`、`selectionBar.ts` | E2E + 截图（1440 浅/深、390） | 2–4 |
| 6 | 文案、单测、既有 E2E 更新、设计文档 §3.4 / §8.3 与优化方案 P0-5 同步、CHANGELOG 与 `pnpm verify` | `docsCopy.ts`、`docsCopy.test.ts`、`e2e/docs-editor*.spec.ts`、设计文档 | `pnpm verify`；相关 E2E 通过 | 1–5 |

## 验收标准（可测）
- [x] 编辑态不渲染粘性格式工具条（无 `.docs-editor-toolbar` 吸顶；1440/390 截图与 E2E 断言）
- [x] 选区浮条含文本样式下拉，选中段落后切正文 / H1–H5 落对应 Markdown，阅读态映射一致（E2E）
- [x] 编辑态顶栏始终可见「完成编辑」、源码/所见切换与「更多」，1440 与 390 均不溢出（E2E）
- [x] 撤销重做、缩进、列表、引用、代码块、分割线、表格、图片、链接、查找、专注/打字机各有至少一条入口（E2E 对账）
- [x] `⌘Z` / `⌘⇧Z` / Tab / `⌘K` / `⌘F` / `⌘Enter` / Esc 行为不回归；IME 组合输入不误触发（E2E）
- [x] 浅 / 深 / 390 截图无遮挡，axe 0 serious/critical；`pnpm verify` 全绿且相关 E2E 通过

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/components/docs/editor/selectionBar.test.ts` → 2 passed（样式下拉选项与 docsCopy 同源；390 视口 x 夹取不溢出、空选区返回 null）。
- E2E：`pnpm test:e2e e2e/docs-editor.spec.ts e2e/docs-editor-polish.spec.ts` → 15 passed（编辑态无 `.docs-editor-toolbar`、选区浮条切 H2、斜杠菜单插入列表/引用/分割线/代码块/表格、顶栏完成编辑/查找/更多菜单、⌘Z/⌘⇧Z、Tab/Shift+Tab、IME 组字期间 Tab 不缩进且不丢焦点、390 顶栏操作不溢出）。
- 无障碍：`docs-editor.spec.ts` 新增 axe 用例，1440 与 390 编辑态（含选区浮条）0 serious/critical；同步修复 ProseMirror `aria-label`、`.kbd` 对比度与知识库切换器可访问名称。
- 截图：`/tmp/m88-02-light-1440.png`、`/tmp/m88-02-dark-1440.png`、`/tmp/m88-02-light-390.png`（顶栏编辑操作可见、选区浮条含样式下拉、390 无横向溢出）。
- `pnpm verify` → VERIFY_OK（guards / check / sync / contract / coverage / budget 全绿）。

## 涉及文件（预期）
`apps/web/src/components/docs/DocToolbar.tsx`、`apps/web/src/components/docs/DocPage.tsx`、`apps/web/src/components/docs/editor/{DocEditor,EditorToolbar,EditorOverlays,WysiwygEditor}.tsx`、`apps/web/src/components/docs/editor/{selectionBar.ts,toolbarState.ts,useSlashMenu.ts}`、`apps/web/src/domain/docs/toolbar.ts`、`apps/web/src/design/{docsCopy.ts,docsSlashItems.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-editor.spec.ts`、`e2e/docs-editor-polish.spec.ts`、`docs/design/knowledge-base-docs.md`、`docs/design/knowledge-base-optimization.md`、`CHANGELOG.md`

## 规模 / 风险
约 14 文件 / 400–650 行（含测试与 E2E）。风险：撤掉常驻工具条后撤销/缩进/源码切换的可发现性下降，需靠顶栏「更多」与快捷键对账补齐；`EditorToolbar` 删除会牵动 `docs-editor*.spec.ts` 中的工具条断言，须同步改写而不是删覆盖；选区浮条在窄屏需夹取宽度避免溢出。

## 实际改动与偏差

改动：撤掉编辑态吸顶 `EditorToolbar`，顶栏编辑态承接完成编辑 / 源码切换 / 查找 / 更多；选区浮条加文本样式下拉（正文 / H1–H5）并按当前块回显；块操作走斜杠菜单，列表 Tab / Shift+Tab 缩进，⌘Z / ⌘⇧Z 撤销重做；IME 组字期间 window 捕获拦截编辑器键盘。
偏差：保留选区浮条原有 B / I / S / 行内代码 / 链接；「更多」仍不含置顶 / 历史（按 M88-06 统一）；为过 axe 补 ProseMirror aria-label、kbd 对比度与切换器可访问名称。
