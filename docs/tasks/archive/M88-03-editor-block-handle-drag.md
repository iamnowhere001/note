# M88-03 · 编辑态块首「+」手柄、块插入菜单与块级重排
档位：L
何时读我：实现编辑态块手柄、块菜单或拖拽重排时。上游：[文档主方案](../../design/knowledge-base-docs.md) §3.4「块拖拽手柄（P1）」/ §8.3；依赖：M88-02。

## 目标
编辑态正文块左侧按需浮现「+」与拖拽手柄：点「+」在目标块上方插入空块并打开块菜单（与斜杠菜单同源），拖动或菜单操作调整块顺序，所有结构修改一步可撤销；键盘与触屏有等价入口。

## 非目标
不做跨文档或跨表格块拖动；不做多人协作；不改 Markdown 源、同步与协议；不新增拖拽或富文本运行时依赖；不改阅读态渲染。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 块定位纯函数：光标/鼠标坐标 → 顶层块索引、块边界与上方插入点；处理文档首尾、代码块与表格 | `domain/docs/blockAnchor.ts`、`blockAnchor.test.ts` | vitest：首块/末块/嵌套/空文档 | — |
| 2 | 块手柄组件：悬停或选区进入块时在块左侧显示「+」与六点拖拽柄，滚动、失焦、空选区离开后隐藏，不遮挡正文与大纲 | `components/docs/editor/BlockHandle.tsx`、`WysiwygEditor.tsx`、`styles/docs.css` | E2E + 截图（1440 浅/深、390） | 1 |
| 3 | 「+」插入菜单：复用 `SLASH_ITEMS`、`runBlockCommand`、`runEditorCommand`，在目标块上方插入并聚焦；键盘上下 / Enter / Esc / 外点关闭 | `BlockHandle.tsx`、`EditorOverlays.tsx`、`docsSlashItems.ts`、`WysiwygEditor.tsx` | 单测：菜单项同源；E2E：插入标题/列表/代码块/表格/图片 | 2 |
| 4 | 拖拽重排：手柄拖拽显示落点线，落下用 ProseMirror transaction 移动顶层块；Esc 取消；拖到代码块/表格内不拆分 | `BlockHandle.tsx`、`WysiwygEditor.tsx`、`styles/docs.css` | E2E：拖拽后顺序正确并保存，`⌘Z` 一步撤销 | 2 |
| 5 | 键盘与触屏等价：手柄菜单提供上移 / 下移 / 删除块；窄屏长按或点按手柄可操作 | `BlockHandle.tsx`、`docsCopy.ts` | E2E + axe | 4 |
| 6 | 与写作模式、斜杠菜单、选区浮条、IME 组合输入共存；文案、E2E、截图、CHANGELOG、`pnpm verify` | `writingAssist.ts`、`docsCopy.ts`、`e2e/docs-editor*.spec.ts` | 相关 E2E + `pnpm verify` | 1–5 |

## 验收标准（可测）
- [x] 悬停 / 键盘聚焦当前块时块左侧显示「+」与拖拽手柄；移出或滚动后隐藏（E2E + 截图）
- [x] 点「+」弹出与斜杠菜单同源的块菜单，选择后插入对应块且 Markdown 正确（E2E + 单测）
- [x] 拖动块后顺序正确、自动保存，重新打开保持（E2E）
- [x] 每次拖动 / 菜单重排一步 `⌘Z` 可撤销（E2E）
- [x] 键盘与触屏可通过菜单上移 / 下移完成重排；axe 0 serious/critical（E2E）
- [x] 段落聚焦、打字机、斜杠菜单、选区浮条与 IME 组合输入下不误触发（E2E）
- [x] `pnpm verify` 全绿；相关 E2E 通过

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/blockAnchor.test.ts src/design/docsSlashItems.test.ts` → 8 passed（空文档/首末块/代码块表格边界/上方插入点/纵坐标命中与落点边界/移动计划先删后插；块首插入菜单与斜杠菜单共享同一列表）。
- E2E：`pnpm test:e2e e2e/docs-editor-block-handle.spec.ts` → 5 passed；`docs-editor` / `docs-editor-polish` / `docs-writing` 回归 → 19 passed。覆盖悬停/聚焦显示手柄与移出/滚动隐藏、点「+」上方插入空块并弹出同源 13 项菜单（↓/Enter/Esc/外点）、拖拽显示落点线与保存后重开顺序保持、⌘Z 一步撤销拖拽与菜单移动/删除、Esc 取消拖拽不改顺序、键盘/触屏点按菜单上移下移删除、390 无横向溢出。
- 无障碍：插入菜单与 390 块操作菜单打开时 axe 0 serious/critical；同步把斜杠/块菜单激活项文字改为 `--accent-hover`。
- 截图：`/tmp/m88-03-light-1440.png`、`/tmp/m88-03-dark-1440.png`、`/tmp/m88-03-light-390.png`（桌面左侧「+」与六点柄；390 竖排贴左缘不遮正文）。
- 既有回归修正：`docs-writing.spec.ts` 打字机用例按 M88-02 去工具条后的新布局点击正文偏下处放置光标（原点击位置在新版面中线之上，居中目标本就为 0）。
- `pnpm verify` → VERIFY_OK（guards / check / sync / contract / coverage / budget 全绿）。

## 涉及文件（预期）
`apps/web/src/domain/docs/blockAnchor.ts(+test)`、`apps/web/src/components/docs/editor/{BlockHandle.tsx,WysiwygEditor.tsx,EditorOverlays.tsx,writingAssist.ts}`、`apps/web/src/components/docs/editor/useSlashMenu.ts`、`apps/web/src/design/{docsCopy.ts,docsSlashItems.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-editor*.spec.ts`、`CHANGELOG.md`

## 规模 / 风险
约 11 文件 / 450–700 行（含测试与 E2E）。风险：拖拽需处理 ProseMirror 选区与撤销栈（一次拖动一步撤销）；手柄定位要跟随滚动与打字机居中；触屏长按与页面滚动需防误触。

## 实际改动与偏差

改动：新增纯函数块定位/落点/移动计划与测试；`BlockHandle` + 菜单（插入菜单复用 `SLASH_ITEMS`、块操作上移/下移/删除）+ 拖拽落点线；`blockTransactions` 单事务移动/删除/上方插入并 `closeHistory` 保证一步撤销；`WysiwygOverlays` 与 `WysiwygEditor` 接线并同步浮层状态，390 手柄竖排贴左缘。
偏差：写入「上方插入」使用空段落事务再应用命令；菜单激活项对比度、IME 窗口捕获与打字机既有 E2E 点击位置随布局调整。
