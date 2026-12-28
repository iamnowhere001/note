# M153-01 · 文档链接编辑：链接浮条与「文本 + 链接」双字段弹层

档位：L
何时读我：改编辑态链接交互（`linkCommands` / `linkTarget` / `linkBubble` / `LinkBubble` / `LinkDialog` / `useLinkBubble` / `editor-link.css`）或链接编辑 E2E（`docs-editor-link.spec.ts`）时。上游：`docs/design/knowledge-base-docs.md` §8.3 链接行；前序：M68-02、M88-01、M88-04。

## 目标
编辑态点进链接时在链接上方浮出链接浮条（省略地址 + 编辑链接 + 取消链接 + 打开链接）；编辑打开「文本 + 链接」双字段弹层（锚定在链接 / 选区下方，确认一次事务更新文字与地址，保留其它行内格式，`⌘Z` 一步撤销）；内链（`note:` / `doc:`）文字只读、链接可改；`⌘K` 与选区浮条沿用同一弹层。

## 非目标
不做悬浮预览卡片 / 二维码 / 复制链接；不改阅读态链接；不改协议 / schema / 数据库 / 同步；不改 `note:` / `doc:` 地址选择器；不新增运行时依赖。

## 视觉目标
- 参考图：用户截图 1（链接浮条：地址省略 + 铅笔编辑 + 断链取消 + 分隔线 + 打开）、截图 3（文本 / 链接两行 + 深色「确认」）。
  1. 链接浮条与选区浮条同一视觉语言：`--surface` 底、细边、`--shadow-md`、圆角 `--radius-control`，浮在链接上方居中并夹在视口内；地址单行省略。
  2. 弹层锚定在链接 / 选区下方，空间不足时翻到上方，窄屏 390 不溢出；两行左标签 + 输入框，确认键贴在链接行右侧。
  3. 浅 / 深主题可读，键盘焦点环可见，气泡提示沿用 `ToolbarTip`。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 领域纯函数：草稿校验 / 文本回退、内链文字锁判定、行内切片 → 链接段定位、弹层锚点钳制 | `domain/docs/linkEdit.ts`（+ 测试） | 单测：校验、段定位边界、钳制与翻转 | — |
| 2 | 编辑器命令与目标读取：`SetLinkEdit` 单事务改文字 + 地址（保留其它 mark）、内链锁定文本、跨块选区只改 mark；`readLinkTarget` / `canOpenLink` / `openLinkHref` | `components/docs/editor/{linkCommands,linkTarget}.ts`、`wysiwygHandle.ts`、`WysiwygEditor.tsx`（+ `linkTarget.test.ts`） | 单测：`canOpenLink` / `openLinkHref`；E2E：双字段提交与撤销 | 1 |
| 3 | 链接浮条：光标落进链接时重算位置与链接信息，非空选区 / 改块 / 代码块 / 查找或弹层打开时不显示；外部点击与焦点移出收起；编辑 / 取消链接 / 打开链接三键 | `components/docs/editor/{linkBubble,useLinkBubble,LinkBubble}.ts(x)`、`EditorIcons.tsx`、`useSelectionBar.ts`、`WysiwygOverlays.tsx`、`WysiwygEditor.tsx`（+ `linkBubble.test.ts`） | 单测：定位钳制与离屏隐藏；E2E：浮条出现 / 三键 / 收起 | 2 |
| 4 | 双字段弹层：`LinkDialog` 重写（文本 + 链接 + 确认、只读文本态、锚点 fixed 定位）、`useDocFindLink` / `DocEditorPopovers` / `DocEditor` 接线、文案与样式 | `components/docs/editor/{LinkDialog,DocEditorPopovers,useDocFindLink}.tsx`、`DocEditor.tsx`、`design/docsCopy.ts`、`styles/docs/editor-link.css`、`styles/docs/editor-blocks.css`、`styles/docs.css` | E2E：选区插入 / 编辑 / 错误校验 / 外点关闭 / 定位不出视口 | 2 |
| 5 | 文档与收尾：设计文档 §8.3 链接行、任务索引、CHANGELOG；相关 E2E 与 `pnpm verify` | `docs/design/knowledge-base-docs.md`、`docs/tasks/README.md`、`CHANGELOG.md`、`e2e/docs-editor-{polish,link}.spec.ts` | `pnpm check`、相关 E2E、截图自评 | 1–4 |

## 验收标准（可测）
- [x] 光标点进外链 / 内链，链接上方出现 `.docs-link-bubble`（地址省略、编辑链接、取消链接、打开链接）；非空选区、代码块、弹层打开或点击别处时收起（单测 + E2E）
- [x] 点「编辑链接」或 `⌘K` 打开弹层：文本预填完整链接文字、链接预填完整地址；改文字与地址后确认，链接文字与 `href` 同时更新且保留加粗 / 颜色等其它格式，`⌘Z` 一步还原（E2E）
- [x] 选区插入链接：文本预填选中文字，链接为空或非法 scheme 显示 `docsLinkInvalid` 且不写入；文本留空时回退为链接地址；跨块选区与内链（`note:` / `doc:`）文字只读（单测 + E2E）
- [x] 浮条「取消链接」去掉整段链接 mark 保留文字；「打开链接」外链 `window.open(href, '_blank', 'noopener,noreferrer')`，文档内链 / 卡片引用走既有打开回调（单测 + E2E）
- [x] 弹层锚定在链接 / 选区下方，近底部翻到上方、390 窄屏不出视口；长文滚动后打开不跳顶（单测 + E2E）
- [x] 浅 / 深 1440 与 390 截图自评通过；相关 E2E、`pnpm verify` 全绿

## 验收证据（L 档必填）
1. 浮条出现 / 三键 / 收起：单测 `src/components/docs/editor/linkBubble.test.ts`（居中夹取 / 窄屏不溢出 / 偏上或离屏返回 null）；E2E `e2e/docs-editor-link.spec.ts`「链接浮条编辑文本与地址…」「无效链接报错…」「内链文字只读…」与 `e2e/docs-editor-polish.spec.ts`「选区插入链接、链接浮条出现并可取消…」。非空选区、代码块、弹层打开（`hideSelectionBar={findOpen || linkOpen}`）、外点 / 焦点移出收起。
2. 双字段编辑 + 保留格式 + 一步撤销：E2E `e2e/docs-editor-link.spec.ts`「链接浮条编辑文本与地址：保留加粗、一步撤销、源码 Markdown 同步」（`strong` 保留、`a[href]` 与文字同变、⌘Z 一次还原、源码 `**前文[终稿](https://example.com/final)后文**`）。
3. 选区插入 / 校验 / 回退 / 只读：单测 `src/domain/docs/linkEdit.test.ts`（校验、保留格式段定位、内链文字锁）；E2E `e2e/docs-editor-link.spec.ts`「无效链接报错、空文本回退为地址…」「内链文字只读：浮条保留但不提供打开，弹层只改链接」。
4. 取消链接 / 打开链接：E2E `e2e/docs-editor-polish.spec.ts`「选区插入链接、链接浮条出现并可取消…」；单测 `src/components/docs/editor/linkTarget.test.ts`（外链 `_blank` + `noopener,noreferrer`、doc / note 回调、缺失不可开）；E2E `e2e/docs-editor-link.spec.ts`「…浮条打开外链传 noopener / noreferrer」。
5. 弹层定位：单测 `linkEdit.test.ts` / `linkBubble.test.ts`；E2E `e2e/docs-editor-link.spec.ts`「窄屏 390 弹层不溢出视口」「底部段落打开链接弹层向上翻转，不溢出视口」与 `e2e/docs-editor-polish.spec.ts`「查找命中过期后替换不误伤、滚动后查找与链接浮层不跳顶」。
6. 命令：`pnpm --filter @note/web exec vitest run src/domain/docs/linkEdit.test.ts src/components/docs/editor/linkBubble.test.ts src/components/docs/editor/linkTarget.test.ts src/design/docsCopy.test.ts`（4 文件 12 用例通过）；`pnpm check`（turbo 14/14 成功、oxlint 0 warning / 0 error）；`pnpm test:e2e docs-editor-link.spec.ts docs-editor-polish.spec.ts`（13 passed）；`pnpm test:e2e docs-editor-inline-format.spec.ts docs-editor-block-handle.spec.ts`（13 passed）；`node scripts/verify/guards.mjs` GUARDS_OK、`node scripts/verify/docs-facts.mjs` DOCS_FACTS_OK、`pnpm verify:ux`（29 passed）。

## 截图证据（UI / 样式卡必填）
- 路径：`.screenshots/m153-link/` 下 `bubble.png`、`dialog.png`（浅 1440），`dark-1440-bubble.png`、`dark-1440-dialog.png`（深 1440），`light-390-bubble.png`、`light-390-dialog.png`（浅 390）。
- 自评：① 浮条白底（深色切深底）细边轻阴影圆角与选区浮条一致，地址单行省略且左右留边；初版 390 窄屏地址首字母被左缘裁切，调大 `LINK_BUBBLE_HALF`（168 → 190）并按视口半宽夹取后复拍完整显示 `https://`。② 弹层两行「文本 / 链接」标签对齐、深色「确认」跨两行贴右，输入框聚焦环清晰，深色下文字与底色对比可读，390 下左右各约 16px 不溢出。③ 内链只读态有提示行、不出现打开按钮（见 E2E 断言）。

## 涉及文件（预期）
`apps/web/src/domain/docs/{linkEdit,linkEdit.test}.ts`、`apps/web/src/components/docs/editor/{linkCommands,linkTarget,linkBubble,useLinkBubble,LinkBubble,LinkDialog,DocEditorPopovers,useDocFindLink,wysiwygHandle,WysiwygEditor,WysiwygOverlays,EditorIcons,useSelectionBar}.ts(x)`、`apps/web/src/components/docs/editor/{linkBubble,linkTarget}.test.ts`、`apps/web/src/components/docs/editor/DocEditor.tsx`、`apps/web/src/design/docsCopy.ts`、`apps/web/src/styles/docs/{editor-link,editor-blocks}.css`、`apps/web/src/styles/docs.css`、`e2e/docs-editor-{polish,link}.spec.ts`、`docs/design/knowledge-base-docs.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 22 文件 / 500–700 行（含测试与 E2E）。风险：ProseMirror 选区在弹层聚焦时保持有效（命令按当前选区重算链接段）；`TextSelection` 替换后光标落点；浮条与选区浮条 / 块首胶囊叠加；`docs-facts` 规格索引行号需保持不变（§8.3 只改同行文字）。

## 实际改动与偏差


- 新增 `domain/docs/linkEdit.ts`（校验 / 内链锁 / 行内切片定位 / 弹层锚点钳制）、`editor/linkRange.ts`（段落切片与链接段覆盖）、`editor/linkCommands.ts`（`SetLinkEdit` 单事务命令）、`editor/linkTarget.ts`（`readLinkTarget` / `canOpenLink` / `openLinkHref`）、`editor/linkBubble.ts` + `useLinkBubble.ts` + `LinkBubble.tsx`、`styles/docs/editor-link.css`；重写 `LinkDialog.tsx`（双字段 + 只读文本 + 锚点 fixed 定位）；`wysiwygHandle` 去掉 `setLink / removeLink / getActiveLink`，改 `getLinkTarget / applyLinkEdit`；`EditorIcons` 加铅笔 / 断链 / 外链图标；`docsCopy` 增改链接相关文案并删 `docsLinkCancel`；删除 `editor-blocks.css` 旧 `.docs-link-*` 样式。
- 偏差 1（既有行为）：Milkdown `sanitizeLinkHref` 只放行 http / https / mailto，`doc:` / `note:` 内链渲染出的 DOM `a[href]` 为空串，E2E 对内链改地址的断言改以源码 Markdown 为准；未改 Milkdown 内链渲染。
- 偏差 2（验证范围）：工作区叠加另一会话未提交的 M151 改动且另一终端可能并发跑 E2E，本轮未跑完整 `pnpm verify:full` 与全量 E2E，改跑相关门禁（`pnpm check` / `guards` / `docs-facts` / `verify:ux`）与 4 个相关 E2E 文件；不提交 git。
单测 12 通过，pnpm check / guards / docs-facts / verify:ux 全绿；相关 E2E 26 passed（link + polish + inline-format + block-handle）；浅 / 深 1440 与浅 390 截图自评通过（.screenshots/m153-link/）。
