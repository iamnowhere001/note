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
- [ ] 悬停 / 键盘聚焦当前块时块左侧显示「+」与拖拽手柄；移出或滚动后隐藏（E2E + 截图）
- [ ] 点「+」弹出与斜杠菜单同源的块菜单，选择后插入对应块且 Markdown 正确（E2E + 单测）
- [ ] 拖动块后顺序正确、自动保存，重新打开保持（E2E）
- [ ] 每次拖动 / 菜单重排一步 `⌘Z` 可撤销（E2E）
- [ ] 键盘与触屏可通过菜单上移 / 下移完成重排；axe 0 serious/critical（E2E）
- [ ] 段落聚焦、打字机、斜杠菜单、选区浮条与 IME 组合输入下不误触发（E2E）
- [ ] `pnpm verify` 全绿；相关 E2E 通过

## 验收证据（L 档必填）
（完成后填写）

## 涉及文件（预期）
`apps/web/src/domain/docs/blockAnchor.ts(+test)`、`apps/web/src/components/docs/editor/{BlockHandle.tsx,WysiwygEditor.tsx,EditorOverlays.tsx,writingAssist.ts}`、`apps/web/src/components/docs/editor/useSlashMenu.ts`、`apps/web/src/design/{docsCopy.ts,docsSlashItems.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-editor*.spec.ts`、`CHANGELOG.md`

## 规模 / 风险
约 11 文件 / 450–700 行（含测试与 E2E）。风险：拖拽需处理 ProseMirror 选区与撤销栈（一次拖动一步撤销）；手柄定位要跟随滚动与打字机居中；触屏长按与页面滚动需防误触。

## 实际改动与偏差
（完成后追加 ≤ 3 行）