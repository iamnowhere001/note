# M88-01 · 文档编辑器极致打磨：缺陷修复与写作手感提升
档位：L
何时读我：修改文档编辑器（`components/docs/editor/*`）交互、排版、剪贴板、查找/链接浮层与自动保存时。上游：`docs/design/knowledge-base-docs.md` §3.4 / §8、`docs/design/knowledge-base-optimization.md` §2 P0-5；依赖：M68-02、M68-03、M68-04、M71-03、M87-01。

## 目标

把文档编辑器从「能用」打磨到「顺手」：修掉会误伤内容的缺陷（查找过期命中替换错位、斜杠菜单按 Esc 连编辑一起退出、链接浮层 Esc 关不掉、代码块与 ⌘⇧V 粘贴被富文本转换破坏、自动保存失败仍标记已保存、`#` 标题编辑态与阅读态不一致）；补齐剪贴板复制保真（Markdown 纯文本 + 语义 HTML）与滚动后查找/链接浮层跳顶问题；统一工具条单行、选区条跟随、斜杠菜单过滤与定位、移动端横向滚动，尊重现有令牌与 E1–E10。

## 非目标

不改协议 / schema / 路由 / 数据模型 / 同步；不引入运行时依赖；不改阅读态渲染器与知识库树；不做 P2 项（正则查找、首行缩进、打印样式）；不替换 Milkdown / CodeMirror。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 自动保存失败不吞字（`lastSaved` 仅成功后更新、失败保留待保存可重试） | `domain/docs/autosave.{ts,test.ts}`、`DocEditor.tsx` | vitest 新增失败/重试用例 | — |
| 2 | 纯函数：斜杠菜单查询过滤 + 定位夹取 | `domain/docs/slashMenu.{ts,test.ts}`、`EditorOverlays.tsx` | vitest 过滤/空查询/别名 | — |
| 3 | 编辑态标题排版对齐阅读态（h1–h6 字号/字重/段距映射） | `styles/docs.css` | E2E 断言字号 + 截图 | — |
| 4 | 工具条单行紧凑 + 窄屏横向滚动 + 完成编辑吸右 | `EditorToolbar.tsx`、`styles/docs.css` | 1440/390 boundingBox E2E | 3 |
| 5 | 粘贴修复：⌘⇧V 与代码块强制纯文本；复制写 Markdown/HTML/站内 JSON | `WysiwygEditor.tsx`、`useDocImages.ts`、`pasteController.ts` | E2E 剪贴板 + 单测 | — |
| 6 | 查找/链接浮层：不跳顶、粘性定位、过期命中重算、链接预填与 Esc/外点关闭 | `DocEditor.tsx`、`FindBar.tsx`、`LinkDialog.tsx`、`useEditorKeydown.ts`、`WysiwygEditor.tsx` | E2E 滚动查找/替换/链接 Esc | — |
| 7 | 斜杠菜单：过滤、空态、边界翻转、外点关闭、补表格/图片项、Esc 只关菜单 | `WysiwygEditor.tsx`、`EditorOverlays.tsx`、`DocEditor.tsx`、`styles/docs.css` | E2E 斜杠 Esc/过滤 | 2 |
| 8 | 选区工具条跟随滚动 + 视口夹取 + 失焦/代码块隐藏；源码模式查找面板粘性 + 提示文案 | `WysiwygEditor.tsx`、`SourceEditor.tsx`、`styles/docs.css` | E2E 滚动选区条 | — |
| 9 | 内容 80% 轻提示、超限/保存失败明确提示；标题超长粘贴不静默截断 | `DocEditor.tsx`、`docsCopy.ts`、`styles/docs.css` | E2E + 文案单测 | 1 |
| 10 | 文案、任务卡、CHANGELOG 与验证证据 | `design/docsCopy.ts`、`docs/tasks/*`、`CHANGELOG.md` | `pnpm verify` / 相关 E2E | 1–9 |

## 验收标准（可测）

- [x] 打开查找/链接浮层时页面不回到顶部；长文滚动后浮层仍在视口内（E2E 断言 scrollY 与 boundingBox）
- [x] 查找打开后在正文插入文字，再点替换只替换命中而不是旧偏移的文本（E2E）
- [x] 斜杠菜单按 Esc 只关闭菜单、不退出编辑；输入查询只显示匹配项、无匹配显示空态；底部附近向上翻转不溢出视口（E2E）
- [x] 链接浮层：Esc 先关闭浮层、再按才退出编辑；点击外部关闭；光标在链接内打开时预填原地址（E2E）
- [x] 编辑态 `#` 标题字号 20px / 600、`##` 17px，与阅读态映射一致；工具条在 1440 为单行且 390 不横向溢出页面、「完成编辑」可见（E2E + 截图）
- [x] ⌘⇧V 粘贴 HTML 得纯文本、代码块内粘贴 HTML 不破坏代码块；复制带格式选区时 `text/plain` 为 Markdown、`text/html` 保留语义标签、写入站内 JSON MIME（E2E）
- [x] 自动保存写入失败时不更新已保存基线、保留待保存内容并可重试成功（单测）
- [x] 正文超 80,000 字显示轻提示，超限保存失败显示明确提示不清空编辑缓冲（E2E/单测）
- [x] 选区工具条随页面滚动重新贴合选区，滚出视口或失焦后隐藏（E2E）
- [x] `pnpm verify` 全绿；`docs-editor` / `docs-editor-polish` / `docs-writing` E2E 通过

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/slashMenu.test.ts src/domain/docs/autosave.test.ts src/design/docsCopy.test.ts src/components/docs/clipboard.test.ts src/components/docs/editor/pasteController.test.ts` → 5 文件 38 passed（含斜杠过滤/定位 8 例、保存失败不推进基线 2 例、站内 JSON MIME 写出）。
- 新增 E2E：`pnpm test:e2e e2e/docs-editor-polish.spec.ts` → 8 passed，逐条覆盖验收 1–6 与 8–9：过期命中替换得 `ZZ X bb AA cc AA`、滚动 1500 后查找/链接浮层 y 在 76、滚动条不回到 0；链接预填/移除禁用切换/外点关闭/Esc 顺序；斜杠 `/表` 首项表格、空态、Esc 后继续输入不弹回、底部菜单 `top >= 0 && bottom <= innerHeight` 且位于光标上方；h1 20px/600、h2 17px/600、1440 工具条高 40 且 `scrollWidth == clientWidth`、390 `document.scrollWidth == 390` 且完成编辑在视口内；复制 `text/plain` 含 `**`、`text/html` 含 `<strong>`，⌘⇧V 与代码块粘贴均为纯文本且不破坏代码块；选区条滚动前后 `y - scrollY` 偏差 ≤ 4px、滚出视口后隐藏；源码模式 81,000 字显示轻提示、106,000 字显示超限 alert、删减后自动清除；源码长文滚动 1200 后查找面板 `y` 在视口内且页面不跳顶。
- 既有 E2E 回归：`pnpm test:e2e e2e/docs-editor.spec.ts e2e/docs-polish.spec.ts e2e/docs-writing.spec.ts e2e/docs-assets.spec.ts e2e/docs-history.spec.ts e2e/docs-tree.spec.ts e2e/docs-import.spec.ts` → 27 passed。
- 截图（1440 浅/深、390 移动端）：`/tmp/m88-light-1440.png`、`/tmp/m88-light-slash.png`、`/tmp/m88-light-find.png`、`/tmp/m88-dark-1440.png`、`/tmp/m88-mobile-390.png`；工具条单行、斜杠菜单贴合光标、移动端完成编辑可见且页面无横向溢出。
- `pnpm verify`：见交付记录（VERIFY_OK）。

## 涉及文件（预期）

`apps/web/src/components/docs/editor/{DocEditor,WysiwygEditor,EditorToolbar,EditorOverlays,FindBar,LinkDialog,SourceEditor,useDocImages,useEditorKeydown,writingAssist}.tsx`、`apps/web/src/domain/docs/{autosave,slashMenu}.ts`、`apps/web/src/design/docsCopy.ts`、`apps/web/src/styles/docs.css`、`e2e/docs-editor*.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险

约 15 文件 / 600–800 行（含测试）。风险：Milkdown / ProseMirror 事件顺序与剪贴板拦截可能影响既有 E2E；工具条压缩后须核对 1440/1280/390 无截断；查找重算需避免破坏选区与撤销栈。

## 实际改动与偏差



改动：新增 `slashMenu.ts` 过滤/定位纯函数并接入斜杠菜单（补表格、图片项、空态、外点关闭、Esc 只关菜单）；查找浮层与链接浮层改用粘性容器不再跳顶，链接支持预填/外点关闭/Esc 顺序；查找期间正文变化自动重算命中；⌘⇧V 与代码块内粘贴强制纯文本，复制带格式选区写 Markdown/HTML/站内 JSON；编辑态 h1–h6 排版对齐阅读态，工具条单行且窄屏横向滚动、完成编辑吸右；选区条随滚动重算与隐藏；自动保存失败不推进基线并明确提示 80%/超限；源码查找面板粘性定位与提示文案修正。
偏差：`EditorToolbar.tsx`、`SourceEditor.tsx` 本体未改（工具条布局与源码提示分别由 `docs.css`、`docsCopy.ts` 完成）；未对源码模式做内容接近上限的独立单测（E2E 已覆盖）；复制站内 JSON MIME 仅由 `clipboard.test.ts` 与 `pasteController.test.ts` 验证（浏览器异步剪贴板 API 不暴露自定义类型）。为守住 Web 单文件 400 行上限，编辑器主体拆出 `useSlashMenu.ts`/`proseFindSession.ts`/`selectionBar.ts`/`DocTitleField.tsx`/`DocEditorPopovers.tsx` 子模块，斜杠菜单项与关键词迁到 `design/docsSlashItems.ts`，行为不变（单测与 E2E 复跑通过）。
改动：修查找过期命中/斜杠与链接浮层 Esc 顺序/粘贴纯文本/自动保存失败不吞字/标题排版对齐；新增斜杠过滤定位纯函数、浮层粘性定位、选区条随滚动、限额提示。验证：单测 38、新 E2E 8、既有文档 E2E 27 通过。偏差：工具条布局与源码提示由 CSS/文案完成，EditorToolbar/SourceEditor 未改。
