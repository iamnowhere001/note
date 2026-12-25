# M88-04 · 编辑态引用与内链：卡片引用 / 嵌入、文档内链与斜杠插入
档位：L
何时读我：实现编辑器内卡片引用、卡片嵌入、文档内链的展示与插入时。上游：[文档主方案](../../design/knowledge-base-docs.md) §3.3 / §3.4 / §8.2 / §8.3、[体验子方案](../../design/knowledge-base-docs-experience.md) §3；依赖：M67-02、M88-01。

## 目标
编辑态里 `[摘要](note:<id>)` 显示为卡片引用胶囊、`![标题](note:<id>)` 显示为卡片嵌入摘要、`[标题](doc:<id>)` 显示为文档内链，和阅读态同观感、同缺失降级；斜杠菜单可插入「引用卡片」「嵌入卡片」「文档链接」，Markdown 源与 `preserveSource` 保持不变。

## 非目标
不合并阅读 / 编辑两态（M88-06）；不改阅读渲染器与 `NoteEmbed` 的交互语义；不改协议 / schema / 同步；不引入新依赖；不做颜色等格式扩展。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 行内 `note:` 链接装饰与样式：编辑态按链接 mark + `note:` scheme 渲染胶囊（源文本不改），缺失卡片弱样式 | `WysiwygEditor.tsx`、`styles/docs.css`、`domain/docs/markdown.ts`（复用解析） | 单测 + E2E：编辑态视觉与阅读态一致 | — |
| 2 | 块级 `note:` 嵌入：图片节点视图按 `note:` 走只读卡片摘要（复用 `NoteEmbed` 内容，无跳转；点选块），已删卡片占位、不删源语法 | `attachmentImageView.ts`、`NoteEmbed.tsx`（可抽只读视图）、`DocEditor.tsx`、`DocPage.tsx`（传 notes / 回调） | E2E：嵌入卡片编辑/保存往返不丢 | — |
| 3 | `doc:` 内链展示：按 `docs` 列表解析标题、缺失弱样式；编辑态默认点选，`⌘/Ctrl+点击` 跳转（与阅读态口径一致） | `WysiwygEditor.tsx`、`DocEditor.tsx`、`DocPage.tsx`、`styles/docs.css` | E2E：内链展示、缺失降级与跳转 | 1 |
| 4 | 斜杠菜单新增「引用卡片」「嵌入卡片」「文档链接」：打开本机搜索选择器（最多 8 条、键盘可达），插入 `[摘要](note:…)` / `![标题](note:…)` / `[标题](doc:…)` | `docsSlashItems.ts`、`useSlashMenu.ts`、`EditorOverlays.tsx`、`DocEditor.tsx`、新 `DocRefPicker.tsx`、`docsCopy.ts` | 单测：插入源文本；E2E：搜索选择插入并保存 | 2、3 |
| 5 | 复制 / 粘贴与保真回归：含三种引用的文档编辑往返不改无关字节；复制写 Markdown / HTML / 站内 MIME 不回归 | `pasteController.ts`、`WysiwygEditor.tsx`、`editorSupport.ts` | 单测 golden + `pasteController.test.ts` | 1–4 |
| 6 | 文案、单测、E2E、截图、设计文档 §8.3 同步、CHANGELOG、`pnpm verify` | `docsCopy.ts`、`e2e/docs-editor*.spec.ts`、设计文档 | `pnpm verify` + 相关 E2E | 1–5 |

## 验收标准（可测）
- [x] 编辑态 `[摘要](note:<id>)` 显示卡片引用胶囊、`![标题](note:<id>)` 显示卡片摘要、缺失/已删卡片显示占位且源文本保留（E2E + 截图）
- [x] `[标题](doc:<id>)` 显示文档标题，失效目标弱样式；`⌘/Ctrl+点击` 跳转，普通点击不跳（E2E）
- [x] 斜杠菜单出现三项，选择器最多 8 条、键盘可选、Esc 关闭；插入后源文本正确（E2E + 单测）
- [x] 编辑往返不改无关字节；复制仍写 Markdown / HTML / 站内 JSON MIME（单测）
- [x] 浅/深主题与 390 截图无溢出，axe 0 serious/critical；`pnpm verify` 全绿且相关 E2E 通过

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/refPicker.test.ts src/components/docs/editor/pasteController.test.ts src/components/docs/NoteEmbed.test.ts src/design/docsCopy.test.ts src/design/docsSlashItems.test.ts` → 23 passed（搜索过滤/排除已删/最多 8 条、三种插入 Markdown 精确文本与标签转义；含三种引用的复制仍写 Markdown/HTML/站内 JSON 三 MIME；`pnpm verify` → VERIFY_OK）。
- E2E：`pnpm test:e2e e2e/docs-editor-refs.spec.ts` → 3 passed；`docs-editor` / `docs-editor-polish` / `docs-editor-block-handle` / `docs-writing` 回归 → 24 passed。覆盖胶囊/缺失弱态与已删提示、只读卡片嵌入与已删占位、点嵌入只选块且不弹选区条、失效内链弱态、普通点击不跳与 ⌘/Ctrl+点击跳转目标文档、斜杠三项选择器最多 8 条与过滤/↑↓ 激活/Enter 插入/Esc 关闭、编辑追加尾部后原引用源文本逐字保留且复制三 MIME 不回归。
- 无障碍：`docs-editor-refs.spec.ts` 编辑态引用用例 axe 0 serious/critical；同步把 `.docs-note-ref` 激活色与缺失胶囊 / 嵌入 footer / 已删占位改为 `--accent-hover` / `--ink-muted-strong` 以满足对比度。
- 截图：`/tmp/m88-04-light-1440.png`、`/tmp/m88-04-dark-1440.png`、`/tmp/m88-04-light-390.png`（引用胶囊、卡片嵌入、失效内链弱态、390 选择器打开无横向溢出）。
- `pnpm verify` → VERIFY_OK（guards / check / sync / contract / coverage / budget 全绿）。

## 涉及文件（预期）
`apps/web/src/components/docs/editor/{WysiwygEditor,DocEditor,EditorOverlays,attachmentImageView,useSlashMenu,pasteController}.tsx/ts`、新 `DocRefPicker.tsx`、`apps/web/src/components/docs/{DocPage,NoteEmbed}.tsx`、`apps/web/src/design/{docsCopy,docsSlashItems}.ts`、`apps/web/src/domain/docs/{markdown,editorSupport}.ts`、`apps/web/src/styles/docs.css`、`e2e/docs-editor*.spec.ts`、`docs/design/knowledge-base-docs.md`、`CHANGELOG.md`

## 规模 / 风险
约 14 文件 / 500–750 行（含测试与 E2E）。风险：Milkdown / ProseMirror 的链接 mark 与图片节点是无损往返的关键，装饰层不改源文本；选择器要避免与全局 `⌘K` 搜索冲突；卡片数据来自本地 notes 镜像，缺失与删除态需与阅读态一致。

## 实际改动与偏差

改动：新增 `domain/docs/refPicker` 搜索与插入源文本纯函数及测试；`proseLinkPlugin` 按 link mark 加胶囊/内链装饰与缺失提示，`handleClick` 处理 ⌘/Ctrl+点击；`attachmentImageView` 为 note: 图片节点渲染只读 `NoteEmbed` 并可点选块；斜杠/「+」菜单新增三项并复用 `DocRefPicker`（最多 8 条、键盘可达、Esc/外点关闭）；`DocEditor`/`DocPage` 经 `EditorRefLinks` 注入本机 notes/docs 解析器。
偏差：文档内链搜索匹配标题与正文；Edit 态的 note 引用仅 ⌘/Ctrl+点击跳转、普通点击选文本；为行数预算把 IME 守卫拆为 `useImeGuard` 并压缩编辑器空行。
