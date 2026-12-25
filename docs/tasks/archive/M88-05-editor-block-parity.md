# M88-05 · 编辑态块级对齐：提示块、代码块与表格
档位：L
何时读我：实现编辑态提示块 / 代码块 / 表格渲染或其降级判定时。上游：[文档主方案](../../design/knowledge-base-docs.md) §3.3 / §3.4 / §8.2；依赖：M67-01、M67-03、M88-01。

## 目标
编辑态的 `> [!NOTE]` 等提示块、围栏代码块与表格，与阅读态保持同观感、同能力（类型标签、语言标签与复制、窄屏横向滚动），并把提示块从 `analyzeWysiwygSupport` 的强制降级清单中移出，相关文档不再默认落源码模式。

## 非目标
不合并阅读 / 编辑两态；不做颜色 / 字号 / 对齐模型；不做表格行列增删菜单（另立卡）；不重写阅读渲染器；不改协议与同步。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 提示块：编辑态识别 GFM 提示块（`NOTE/TIP/IMPORTANT/WARNING/CAUTION`），样式、类型标签与阅读态 `extractCallout` 一致；编辑文本与源 Markdown 不变 | `WysiwygEditor.tsx`、`blockquoteCallout.ts`（新插件/NodeView）、`domain/docs/callout.ts`（从 `MarkdownBlocks.extractCallout` 抽共用）、`styles/docs.css` | 单测：提示块识别与阅读态对拍；E2E：编辑态显示与保存往返 | — |
| 2 | 降级收窄：`analyzeWysiwygSupport` 移除 `callout` 判定，保真语料（`FIDELITY_CORPUS_SUPPORTED/UNSUPPORTED`）与 golden 测试同步，打开含提示块的文档默认所见即所得 | `domain/docs/editorSupport.ts(+test)`、`editorSupport.test.ts`、`domain/docs/markdown.test.ts` | 单测：不再强制源码；打开即所见即所得（E2E） | 1 |
| 3 | 代码块：编辑态显示语言标签与复制按钮（与 `CodeBlock` 对齐），复制按钮点击不抢焦点、不产生编辑，复制内容为纯代码；无语言时省略标签 | `WysiwygEditor.tsx`、新 `CodeBlockView.ts`、`CodeBlock.tsx`（可抽复制 helper）、`styles/docs.css` | E2E：代码块标签/复制可用，`⌘⇧V` 与代码块内粘贴纯文本回归 | — |
| 4 | 表格：编辑态表格窄屏横向滚动不撑破版心，表头、对齐与阅读态 `.docs-table` 样式对齐；键盘进入/离开单元格与撤销回归 | `WysiwygEditor.tsx`、`styles/docs.css` | E2E：390 无页面横向溢出、表格可编辑可撤销 | — |
| 5 | 混排回归：同一文档同时含提示块、代码块、表格、任务列表时编辑↔保存↔阅读一致；既有粘贴/复制 MIME 不回归 | `pasteController.ts`、`e2e/docs-editor*.spec.ts` | E2E + 截图（1440 浅/深、390） | 1–4 |
| 6 | 文案、单测、E2E、设计文档 §3.4 / §8.2 同步、CHANGELOG、`pnpm verify` | `docsCopy.ts`、设计文档 | `pnpm verify` + 相关 E2E | 1–5 |

## 验收标准（可测）
- [x] 含 `> [!NOTE]` 的文档不再被强制进源码模式，编辑态显示类型标签与对应样式（单测 + E2E + 截图）
- [x] 提示块编辑后保存，阅读态仍渲染为提示块，无关字节不变（E2E + golden 单测）
- [x] 编辑态代码块显示语言标签与复制按钮，复制得纯代码且不触发编辑（E2E）
- [x] 390 视口下编辑态表格可横向滚动、页面 `scrollWidth` 不超视口，样式与阅读态一致（E2E + 截图）
- [x] 混排文档编辑保存往返一致，粘贴/复制 MIME 回归通过（E2E + 单测）
- [x] axe 0 serious/critical；`pnpm verify` 全绿且相关 E2E 通过

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/callout.test.ts src/domain/docs/editorSupport.test.ts src/components/docs/Markdown.test.ts` → 3 文件全部通过（提示块 marker/extractCallout/序列化还原 `\[!NOTE]`、`analyzeWysiwygSupport` 不再判定 callout、阅读渲染回归不变）；`pnpm verify` → VERIFY_OK。
- E2E：`pnpm test:e2e e2e/docs-editor-block-parity.spec.ts` → 4 passed；既有 `docs-editor` / `docs-editor-polish` / `docs-editor-block-handle` / `docs-editor-refs` / `docs-writing` 回归 → 合共 31 passed。覆盖含提示块文档默认 `data-mode="wysiwyg"`、类型标签/样式与阅读态一致、首行 marker 隐藏且编辑保存后源 `> [!NOTE]` 保留；代码块语言标签与纯代码复制、无语言省略标签、复制不抢焦点/不改内容；390 表格横向滚动且页面 `scrollWidth ≤ 390`、表头/对齐一致、Tab 进入下一单元格与 ⌘Z 撤销；混排文档编辑往返保留提示块/代码围栏/表格/任务列表无关源字节。
- 无障碍：提示块编辑态与混排编辑态用例 axe 0 serious/critical；同步调整 `.docs-callout-label` / `.docs-code-head` 对比度与 `--ink-muted-strong`。
- 截图：`/tmp/m88-05-light-1440.png`、`/tmp/m88-05-dark-1440.png`、`/tmp/m88-05-light-390.png`（提示块类型标签、代码块语言/复制、表格对齐与窄屏滚动）。
- 粘贴/复制 MIME 回归随 `docs-editor-polish` 剪贴板用例通过。

## 涉及文件（预期）
`apps/web/src/components/docs/editor/{WysiwygEditor.tsx,blockquoteCallout.ts,CodeBlockView.ts}`、`apps/web/src/components/docs/{CodeBlock.tsx,MarkdownBlocks.tsx}`、`apps/web/src/domain/docs/{editorSupport.ts,editorSupport.test.ts,callout.ts}`、`apps/web/src/design/docsCopy.ts`、`apps/web/src/styles/docs.css`、`e2e/docs-editor*.spec.ts`、`docs/design/knowledge-base-docs.md`、`CHANGELOG.md`

## 规模 / 风险
约 12 文件 / 450–700 行（含测试与 E2E）。风险：提示块/代码块需用 ProseMirror NodeView 或装饰实现，不能破坏 `preserveSource` 与源码往返；表格滚动容器要避免影响单元格编辑与选区；`editorSupport` 收窄后需用 golden 语料确认不会把未支持语法误放行。

## 实际改动与偏差

改动：抽 `domain/docs/callout` 供阅读与编辑共用，`editorSupport` 移出 callout 降级并把提示块加入支持语料；新增 `blockquoteCallout`（NodeView + marker 隐藏装饰 + 序列化还原转义 marker）、`CodeBlockView`（语言标签/纯代码复制/无语言省略标签）、`tableNodeView`（滚动容器 + `.docs-table` 对齐样式）与 `editorNodeViews` 统一注册；同步对比度与设计文档 §3.4/§8.2。
偏差：marker 隐藏仅用装饰不改源文本，编辑保存时把 Markdown 转义的 `\[!NOTE]` 还原；表格单元格最小宽度 64px 使窄屏可横向滚动。
