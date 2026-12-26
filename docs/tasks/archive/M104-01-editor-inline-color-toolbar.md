# M104-01 · 编辑态选区浮条对齐飞书：下划线、字体颜色、背景颜色与清除格式

档位：L
何时读我：改文档选区浮条（`EditorOverlays` / `selectionBar` / `toolbarState` / `editor-blocks.css`）或行内格式 Markdown 词法（`inlineMarks` / `remarkInlineMarks` / `editorSupport` / `parse` / `paste` / `clipboard`）时。上游：[ADR-0057](../../adr/0057-inline-format-whitelist.md)、[知识库文档主方案](../../design/knowledge-base-docs.md) §3.4 / §8.3；依赖：M93-01、M90-01。参考截图：飞书文档选区浮条（T ▾ | B S I U 链接 `</>` A ▾ | 清除格式）+ 配色面板（字体颜色 / 背景颜色 / 我的配色 / 恢复默认）。

## 目标
选区浮条补齐飞书式行内能力：下划线（⌘U）、字体颜色、背景颜色（含配色面板：字体颜色 8 项、背景浅/深各 7 色、自定义取色、我的配色、恢复默认）与清除格式；格式写入 Markdown 白名单内联 HTML（`<u>` / `<span style="color:#…">` / `<span style="background-color:#…">`），阅读、编辑、粘贴、复制、导出全链路一致，旧文档零影响。

## 非目标
不做段落对齐、字号、行内公式；不做评论（ADR-0049 永久不做）；不做浮条上的插入 / 更多 / 评论假按钮（E4）；不改协议 / 数据库 / 同步 / 服务端；不新增运行时依赖；不改阅读态排版结构。

## 视觉目标
- 参考图：用户提供的飞书文档选区浮条与配色面板截图。
  1. 浮条白底细边轻阴影：`T ▾ | B S I U 链接 </> A ▾ | 清除格式`，分隔线分组、按钮 30px 高，激活态浅底主题色，选中文字底色与当前颜色色条回显。
  2. 配色面板 272px 宽：分组标题小字（字体颜色 / 背景颜色 / 我的配色）→ 等距 26px 圆角方块（选中项描边环）→ 自定义 `+` 取色；底部通栏圆角「恢复默认」按钮；字体颜色第一格为「默认 A」。
  3. 390 窄屏浮条不溢出视口，面板视口钳制并可滚动；浅 / 深主题可读（`color-mix` 与 `--ink`/`--surface` 混合）。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 词法与共享插件：hex / CSS 颜色归一、白名单标签解析、成对 mdast 转换与 toMarkdown 处理器 | `domain/docs/inlineMarks.ts`、`domain/docs/remarkInlineMarks.ts`（+ 测试） | 单测：严格解析、脏 HTML 不放行、嵌套 / 未闭合回退、往返 | ADR-0057 |
| 2 | 阅读与支持门：mdast 新节点渲染（`u` / 着色 `span`）、`editorSupport` 放行白名单、复制/粘贴/导出链路 | `components/docs/{parse.ts,MarkdownInline.tsx,clipboard.ts}`、`domain/docs/{editorSupport,paste-inline,paste}.ts`（+ 测试）、`styles/docs/*.css` | 单测：parse / clipboard / paste / editorSupport；阅读态样式 | 1 |
| 3 | 编辑器 marks 与命令：`underline` / `textColor` / `textBg` schema、remark 插件接入、⌘U、设置颜色 / 恢复默认 / 清除格式、toolbar 激活态 | `components/docs/editor/{inlineMarkSchema,inlineMarkCommands,toolbarState,WysiwygEditor,WysiwygOverlays}.ts(x)`、`domain/docs/toolbar.ts`（+ 测试） | 单测：toolbar 激活派生；E2E：DOM 与保存 Markdown | 1 |
| 4 | 浮条 UI 与配色面板：U / 颜色按钮 / 清除格式、配色面板（字体色、背景浅深色、自定义取色、我的配色 localStorage、恢复默认）、docsCopy、样式与暗色 | `EditorOverlays.tsx`、`EditorIcons.tsx`、`ColorPanel.tsx`、`useSelectionBar.ts`、`selectionBar.ts`、`domain/docs/inlineColorPrefs.ts`、`design/{docsCopy,docsEditorColors}.ts`、`styles/docs/editor-blocks.css` | 单测：选项与色板、候选持久化；E2E：面板交互、恢复默认、清除格式、axe | 3 |
| 5 | 文档、E2E 与质量门：设计文档 §3.4/§8.3、三管线语料、E2E 截图（1440 浅/深 + 390）、CHANGELOG 与 `close-card` | 设计文档、`domain/text/pipelineFixtures.ts`、`app/textPipeline.test.ts`、`e2e/docs-editor*.spec.ts`、`CHANGELOG.md`、任务卡与索引 | `pnpm verify`、相关 E2E、`pnpm verify:full`、截图自评 | 1–4 |

## 验收标准（可测）
- [x] 词法与插件：白名单标签严格解析、非法 / 不完整 HTML 保持原样；阅读 mdast 与 Markdown 往返稳定（`inlineMarks.test.ts`、`remarkInlineMarks.test.ts`）
- [x] 支持门：仅白名单内联标签放行，`<div>` / 其它 style 仍强制源码模式（`editorSupport.test.ts`）
- [x] 阅读 / 粘贴 / 复制：`<u>`、颜色与背景色在阅读态渲染、粘贴保留（hex / rgb / `<font color>` / `text-decoration` / `<mark>`）、复制 `text/html` 带样式（`clipboard.test.ts`、`paste.test.ts`）
- [x] 浮条与面板：选中文字可切换下划线（含 ⌘U）、字体颜色、背景颜色、恢复默认、清除格式；面板含我的配色与自定义取色；激活态回显当前颜色（E2E）
- [x] 持久化：保存后的 Markdown 为白名单 HTML 且阅读态生效；旧文档与非法 HTML 行为不变（E2E + 单测）
- [x] 1440 浅 / 深与 390 截图自评通过，axe 0 serious/critical；`pnpm verify` 全绿

## 验收证据（L 档必填）
- 词法 / 插件 / 颜色偏好 / 工具栏 / 支持门 / 粘贴 / 剪贴板单测：`inlineMarks.test.ts`（5）、`remarkInlineMarks.test.ts`（6，位于 `components/docs/`）、`inlineColorPrefs.test.ts`、`toolbar.test.ts`、`editorSupport.test.ts`、`paste.test.ts`、`clipboard.test.ts`、`selectionBar.test.ts`、`docsCopy.test.ts`、`textPipeline.test.ts` 全通过；`pnpm check` 12/12 任务通过（typecheck + 单测 + oxlint 0 错误）。
- 新增 E2E：`e2e/docs-editor-inline-format.spec.ts` 3 条全通过——① 浮条含 U / 颜色 / 清除格式按钮，字体色 `#c23a30`、背景色 `#fff3c4`（浅色行）应用与 `aria-pressed` 回显，「恢复默认」只清颜色保留下划线，源码模式写出 `<u>` + `color:#c23a30` + `background-color:#fff3c4`，退出编辑后阅读态渲染且 `color-mix` 实际渲染色非原始 hex、背景非透明，刷新后仍在，编辑态面板打开时 axe 0 serious/critical；② 自定义取色 `#336699` 写入我的配色（`localStorage` 键 `note.docs.myColors`）刷新后点击复用，清除格式移除加粗 / 下划线 / 颜色，`⌘U` 切换下划线，Esc 只关面板；③ 390 视口浮条与面板 boundingBox 均在视口内。
- 回归：`pnpm verify` → `VERIFY_OK`（guards / 全部单测 / sync / contract / build / budget / docs-facts 均通过）；`pnpm verify:full` → `VERIFY_FULL_OK`（215 passed / 5 skipped，含全部 E2E、axe、视觉快照）。

## 截图证据（UI / 样式卡必填）
- 截图（`.screenshots/m104-01/`，本机忽略目录）：`1440-light-panel.png` / `1440-light-panel-zoom.png`、`1440-dark-panel.png` / `1440-dark-panel-zoom.png`、`390-light-panel.png`。
- 按视觉目标自评：① 浮条顺序 `T ▾ | B S I U | 链接 </> | A ▾ | 清除格式`，分组分隔线、U 激活态浅底、颜色按钮 A + 当前色条 + 背景预览可见；② 面板 8 列等距圆角色块，字体颜色第一格「默认 A」+ 7 色 + 下方自定义 `+`，背景颜色「无（红斜线）」+ 浅 7 + 深 7 + 自定义 `+`，我的配色按字体 / 背景角色复用，底部通栏「恢复默认」与飞书截图结构一致；③ 深色面板表面 / 文字 / 图标反色正常，390 浮条与面板单列贴边钳制不溢出。修复了自定义 `+` 色块因 `.docs-color-tools` 未限宽撑成大方块的问题（已并入 8 列网格）。

## 涉及文件（预期）
`apps/web/src/domain/docs/{inlineMarks,remarkInlineMarks,inlineColorPrefs,editorSupport,paste-inline,paste,toolbar}.ts`、`apps/web/src/domain/text/pipelineFixtures.ts`、`apps/web/src/app/textPipeline.test.ts`、`apps/web/src/components/docs/{parse.ts,MarkdownInline.tsx,clipboard.ts}`、`apps/web/src/components/docs/editor/{inlineMarkSchema,inlineMarkCommands,ColorPanel,EditorOverlays,EditorIcons,selectionBar,useSelectionBar,toolbarState,WysiwygEditor,WysiwygOverlays}.ts(x)`、`apps/web/src/design/{docsCopy,docsEditorColors}.ts`、`apps/web/src/styles/docs/*.css`、`e2e/docs-editor*.spec.ts`、`docs/design/knowledge-base-docs.md`、`CHANGELOG.md`

## 规模 / 风险
约 26 文件 / 900–1300 行（含测试与 E2E）。风险：Markdown ↔ Milkdown 往返（自定义 mark 的序列化排序与 `preserveSource`）；选区点击面板失焦丢选区（沿用浮条 `mousedown` 阻止 + `.docs-color-panel` 计入选区 chrome）；暗色下自定义颜色的可读性（`color-mix` 混合 + 截图自评）。

## 实际改动与偏差


- 实际：新增 `domain/docs/{inlineMarks,inlineColorPrefs}.ts`、`components/docs/{remarkInlineMarks,parse,MarkdownInline,clipboard}`、`components/docs/editor/{inlineMarkSchema,inlineMarkCommands,inlineMarkKit,inlineMarkActions,ColorPanel,EditorOverlays,WysiwygEditor,WysiwygOverlays,toolbarState}`、`design/{docsCopy,docsEditorColors}.ts`、`styles/docs/editor-inline.css` 与对应单测 / `e2e/docs-editor-inline-format.spec.ts`。
- 偏差：remark 插件需 import `mdast`/`unified`，按 WEB_LAYER 守卫从 `domain/docs/` 移到 `components/docs/`（词法纯函数 `inlineMarks` 仍在 domain）；为守住 400 行上限从 `WysiwygEditor` 拆出 `inlineMarkKit.ts` 与 `inlineMarkActions.ts`（392 行）；自定义取色用无头测试原生 `input[type=color]` 输入事件驱动；未做对齐 / 字号 / 公式 / 评论 / 插入菜单，范围按 ADR-0057 收敛为行内格式全套。
- 剩余：颜色主题按 `color-mix` 与 `--ink` / `--surface` 混合以保证默认组合可读，用户同时自选字体色 + 背景深色的自由度组合不做对比度兜底。
编辑态选区浮条补齐下划线（⌘U）、字体颜色、背景颜色、配色面板（自定义取色 / 我的配色 / 恢复默认）与清除格式；以白名单内联 HTML 持久化并贯通阅读 / 编辑 / 粘贴 / 复制。
按分层守卫将 remark 插件放 components/docs；WysiwygEditor 拆出 inlineMarkKit / inlineMarkActions 保持 392 行。
验证：pnpm check、新增 E2E 3 条、pnpm verify、pnpm verify:full（215 passed）全绿。
