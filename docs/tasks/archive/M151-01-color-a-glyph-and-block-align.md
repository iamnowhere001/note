# M151-01 · 字体颜色 A 字形色块与段落对齐

档位：L
何时读我：改文档配色面板（`ColorPanel`）或块级对齐（`blockAlign*` / `remarkBlockAlign` / `EditorOverlays` / `MarkdownBlocks` / `toolbarState` / `keys`）时。上游：[ADR-0063](../../adr/0063-block-alignment.md)、[ADR-0057](../../adr/0057-inline-format-whitelist.md)；依赖：M104-01、M93-01。参考截图：用户提供的字体颜色 A 色块与对齐下拉菜单。

## 目标
配色面板的字体颜色色块改为白底描边 + 对应颜色的 A 字形（背景色仍为实心色块，我的配色按角色区分）；选区浮条新增对齐方式下拉（左对齐 / 居中对齐 / 右对齐 / 两端对齐），支持 `⌘⇧L/E/R/J`，以块尾隐藏标记 `<!--align:center|right|justify-->` 持久化并贯通阅读、编辑、粘贴与复制。

## 非目标
不做字号、行内公式、评论；不支持代码块 / 表格单元格对齐；不改协议 / 数据库 / 同步 / 服务端；不新增运行时依赖。

## 视觉目标
- 参考图：用户截图 2（字体颜色 A 色块）、截图 3（对齐下拉菜单）。
  1. 字体颜色组：白底细边圆角方块内居中显示对应颜色的 `A`（默认 A 保留），选中项主题色描边环；背景颜色组仍为实心色块。
  2. 浮条：`T ▾ | [对齐图标 ▾] | B S I U 链接 </> A ▾ | 清除格式`，对齐按钮显示当前块对齐图标与下箭头。
  3. 对齐菜单：四行（左 / 居中 / 右 / 两端），左侧对齐图标、中文标签、右侧平台键帽与当前项勾选；浅 / 深主题可读，窄屏视口钳制不溢出。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 对齐词法与共享 remark 插件：块尾标记解析 / 归一、mdast `blockAlign` 剥离与独立标记行转空段落 | `domain/docs/blockAlign.ts`、`components/docs/remarkBlockAlign.ts`（+ 测试）、`components/docs/parse.ts` | 单测：标记解析、非法标记保留、空段落、列表项、plainText 不含标记 | ADR-0063 |
| 2 | 阅读 / 粘贴 / 复制链路：段落与标题渲染 `text-align`、粘贴识别 `text-align` / `align`、复制 HTML 输出 `text-align` | `components/docs/MarkdownBlocks.tsx`、`clipboard.ts`、`domain/docs/paste.ts`、`domain/docs/paste-inline.ts`（+ 测试） | 单测：parse / paste / clipboard / editorSupport | 1 |
| 3 | 编辑器 schema 与命令：段落 / 标题 `align` 属性、序列化块尾标记、选区全部文本块设对齐、`⌘⇧L/E/R/J` 意图与目录 | `components/docs/editor/{blockAlignSchema,blockAlignCommands,blockAlignKit,WysiwygEditor,toolbarState,useEditorKeydown}.ts(x)`、`DocEditor.tsx`、`domain/docs/{blockAlign,keys,toolbar,toolbarHints}.ts`、`design/{docsCopy,settingsCopy}.ts`、`domain/shortcuts/catalogData.ts`（+ 测试） | 单测：toolbar / keys / catalog / hints；E2E：DOM 与保存 Markdown | 1 |
| 4 | 浮条 UI 与配色面板：对齐按钮 / 菜单 / 图标 / 样式、字体颜色 A 字形色块 | `components/docs/editor/{EditorOverlays,WysiwygOverlays,EditorIcons,ColorPanel}.tsx`、`styles/docs/{editor-blocks,editor-inline}.css` | E2E：菜单交互、快捷键、面板 A 字形、axe；截图自评 | 3 |
| 5 | 文档、E2E 与质量门：设计文档 §3.4 / §8.3、ADR 索引、任务卡与 CHANGELOG | `docs/design/knowledge-base-docs.md`、`docs/{README,architecture/overview}.md`、`e2e/docs-editor-*.spec.ts`、任务卡与索引 | `pnpm verify`、相关 E2E、`pnpm verify:full`、截图自评 | 1–4 |

## 验收标准（可测）
- [x] 字体颜色色板（含我的配色文字项）渲染为白底 A 字形、背景色仍为色块，默认 A 保留，激活态与可访问名不变（单测 / E2E）
- [x] 对齐标记词法与 remark 插件：合法块尾标记剥离为 `blockAlign`、非法 / 非末尾 / 左对齐标记原样保留、独立标记行解析为同对齐空段落（单测）
- [x] 阅读、粘贴、复制与支持门：阅读段落 / 标题带 `text-align`；粘贴 `text-align` / `align` 生成标记；复制 HTML 还原 `text-align`；编辑器支持门放行标记（单测）
- [x] 编辑器与快捷键：浮条对齐菜单四选项与当前勾选、`⌘⇧L/E/R/J` 生效、选区跨块全部生效、保存后源码模式含标记且阅读态生效、代码块不生效（单测 + E2E）
- [x] 截图（1440 浅 / 深 + 390）与 axe 0 serious/critical；`pnpm verify` 全绿

## 验收证据（L 档必填）
- **字体颜色 A 色板**：`ColorPanel.tsx` 的 `SwatchButton` 新增 `letter`（`.docs-color-swatch.is-letter` + `.docs-color-letter`，颜色经 `color-mix` 与 `--docs-inline-text-mix` 混合保证深浅可读），背景色组保持实心色块，我的配色按 `entry.kind === 'text'` 渲染 A 字形。E2E `docs-editor-align.spec.ts`「字体颜色色板渲染为 A 字形…」：`.docs-color-swatch.is-letter` 7 个且文本均为 `A`；默认 A 与红色为 A 字形；背景黄色无 `is-letter` 且文本为空；自定义取色 `#336699` 后「我的配色」文字项为 1 个 A 字形；axe 0 serious/critical。
- **对齐词法与 remark 插件**：`domain/docs/blockAlign.test.ts`（3 用例：归一、严格解析块尾标记、从 HTML style/align 提取）与 `components/docs/remarkBlockAlign.test.ts`（5 用例：段落 / 标题与列表项块尾剥离、与行内格式共存、独立标记行转同对齐空段落、非法 / 左对齐 / 非末尾标记原样保留）。`pnpm --filter @note/web exec vitest run src/domain/docs src/components/docs src/domain/shortcuts` → 48 文件 / 322 用例通过。
- **阅读 / 粘贴 / 复制 / 支持门**：`MarkdownBlocks.tsx` `alignStyleOf`、`clipboard.ts` `blockAlignAttr`、`domain/docs/paste.ts` `alignOfElement`；`paste.test.ts`（段落 / 标题 `text-align` 与 `align` 生成块尾标记）、`clipboard.test.ts`（复制还原为 `style="text-align:…"`，不泄漏 `<!--` 标记）、`editorSupport.test.ts`（对齐标记放行）、`pipelineFixtures.ts` 新增 `block-align` 语料。
- **编辑器与快捷键**：`toolbar.test.ts`（`resolveBlockAlign` 与 `sameToolbarState` 比较 `align`）、`keys.test.ts`（`⌘⇧L/E/R/J` 映射）、`toolbarHints.test.ts`（`toolbarHint('align','mac')`）、`catalog.test.ts`（`REQUIRED_DOC_INTENTS` 含 4 个对齐意图）。E2E `docs-editor-align.spec.ts`「对齐菜单与快捷键…」：四选项可见且默认左对齐勾选；菜单点击居中后 `p` 带 `text-align:center`；`Meta+Shift+J/R/L/E` 依次生效；菜单勾选回显；`Escape` 关闭；保存后源码含 `第一段居中对齐<!--align:center-->`；退出编辑与刷新后阅读态仍带 `text-align:center`；axe 0 serious/critical、errors 为空。回归 `docs-editor-inline-format.spec.ts`、`docs-editor-block-handle.spec.ts` 与 `docs-editor-align.spec.ts` 共 17 用例通过。
- **质量门**：`pnpm check` 14 tasks successful（oxlint 0 warnings / 0 errors）；`pnpm verify` VERIFY_OK（11.4s，含 `test:coverage` / `verify:budget`）；`pnpm verify:guards` GUARDS_OK。`pnpm verify:full`：verify 段 212 文件 / 1255 用例全通过，但覆盖率临时目录清理触发本机安全删除守卫（`SAFE_DELETE_BULK_CONFIRM_REQUIRED`，非用例失败）；全量 E2E 同样在累计清理 50 个临时产物后被该守卫中断（57 通过后其余报同一守卫错，非代码失败）。本卡相关 E2E 17 条与受影响的既有文档 E2E 定向复跑全通过。

## 截图证据（UI / 样式卡必填）
- 目录 `.screenshots/m151-01/`：
  - `1440-light-align-menu.png`：浅色 1440 编辑态选区浮条与对齐菜单（四项 + 平台键帽 `⌘⇧L/E/R/J` + 当前项勾选），浮条顺序 `T ▾ | 对齐 ▾ | B S I U 链接 </> A ▾ | 清除格式`。
  - `1440-dark-align-menu.png`：深色 1440 对齐菜单，文字 / 键帽 / 勾选可读，axe 0 serious/critical。
  - `1440-light-color-panel.png`：浅色 1440 配色面板，字体颜色 7 个白底 A 字形色块（默认 A 保留），背景颜色仍为实心色块。
  - `1440-dark-color-panel.png`：深色 1440 配色面板，白底 A 字形与深色表面协调，axe 0 serious/critical。
  - `390-light-align-menu.png`：390 窄屏浮条与对齐菜单均钳制在视口内（菜单 x 135–367）。
- 自评：字体颜色组与背景色组角色区分明显；对齐菜单图标 / 标签 / 键帽 / 勾选四列对齐，深浅主题对比度可读；窄屏菜单覆盖在正文上方但不溢出视口。已知瑕疵：截图时按钮 tooltip 会与面板标题轻微重叠（既有行为，非本卡引入）。

## 实际改动与偏差


- 拆分以过红线守卫（≤ 400 行）：`EditorOverlays.tsx` 抽出 `SelectionMenus.tsx`（样式 / 对齐菜单、格式按钮与 `SEL_FORMATS`）与 `SlashMenu.tsx`；`WysiwygEditor.tsx` 抽出 `wysiwygHandle.ts`（`useWysiwygHandle` + `WysiwygHandle` 类型，原导入路径保持 re-export）。`editor-blocks.css` 回到基线 970 行（`.docs-sel-menu-keys` 移入 `editor-inline.css`）。
- 额外修复 `inlineMarkCommands.ts`：`prosemirror-commands` 的 `toggleMark` 在选区已含同类型 mark（即使 attrs 不同）时直接移除，导致已着红色文字重新取色后颜色 mark 消失；新增 `setMarkType` 替换同类型 mark，`colorCommand` 改用它（E2E 色板用例发现）。
- `selectionBar.ts` 的 `SELECTION_BAR_HALF` 保持 176：曾改为 192 导致 390 宽既有单测失败，窄屏依赖既有 `max-width: calc(100vw - 16px)` 与视口钳制。
- `e2e/docs-editor-block-handle.spec.ts` 按钮顺序断言补入「对齐方式」（浮条新增对齐按钮）。
- 截图新增深色 1440 用例（`docs-editor-align.spec.ts` 第 3 条），补齐 1440 浅 / 深 + 390 截图与 axe 覆盖。
- `docs/design/knowledge-base-docs.md` 接近 520 行上限，仅改 §3.4 / §8.3 两行。

## 涉及文件（预期）
`apps/web/src/domain/docs/{blockAlign,editorSupport,keys,paste,paste-inline,toolbar,toolbarHints}.ts`、`apps/web/src/components/docs/{parse,remarkBlockAlign,MarkdownBlocks,clipboard}.ts(x)`、`apps/web/src/components/docs/editor/{blockAlignSchema,blockAlignCommands,blockAlignKit,ColorPanel,EditorIcons,EditorOverlays,WysiwygOverlays,WysiwygEditor,toolbarState,useEditorKeydown,inlineMarkActions}.ts(x)`、`apps/web/src/components/docs/DocEditor.tsx`、`apps/web/src/design/{docsCopy,settingsCopy}.ts`、`apps/web/src/domain/shortcuts/catalogData.ts`、`apps/web/src/styles/docs/{editor-blocks,editor-inline}.css`、`e2e/docs-editor-align.spec.ts`、`docs/design/knowledge-base-docs.md`、`docs/{README,architecture/overview}.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 30 文件 / 700–1000 行（含测试与 E2E）。风险：Milkdown 段落 / 标题 schema 扩展与 `preserveSource` 往返；marker 位于行内格式之后的序列化顺序；跨块选区命令的块定位；样式守卫（禁止新增零散 px）。

## 实际改动与偏差
字体颜色色板改为白底 A 字形，段落 / 标题支持左 / 中 / 右 / 两端对齐（⌘⇧L/E/R/J），块尾隐藏标记持久化，阅读 / 编辑 / 粘贴 / 复制贯通；单测与 E2E 通过，pnpm verify 全绿。
