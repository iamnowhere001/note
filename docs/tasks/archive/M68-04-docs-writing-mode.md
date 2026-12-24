# M68-04 · 文档写作模式：专注 / 打字机 / 段落聚焦

何时读我：实现/评审知识库文档写作模式时。上游：`docs/design/knowledge-base-docs-experience.md` §4；`docs/design/knowledge-base-docs.md` §3.4、§8.3、§10；依赖：M67-01（阅读壳）、M68-02（编辑器与键位表 `domain/docs/keys.ts`）。

## 目标

提供三个互相独立、可叠加的写作开关：**专注模式**（`⌘.` / Win `Ctrl+Shift+Enter`，文档「更多」菜单第一组，仅文档页、阅读/编辑均可用、不记忆；藏侧栏/大纲/顶栏/工具条，顶部留等高空条，悬停 0.4s 显示退出，退出通过快捷键/按钮/Esc，离开文档自动退出，正文不位移）；**打字机模式**（`⌃⌘T` / Win `Alt+Shift+T`，菜单 + 全局偏好 `local_meta`；正在写的一行对准视口中线，打字/回车/删除/方向键/粘贴/查找命中/斜杠插入都居中，点击只放光标不滚，选区与 IME 组字不居中，滚轮打断不拉回，结尾留半屏，开头不留白，超一屏直接到位，reduced-motion 直接到位，阅读态不生效）；**段落聚焦**（`⌘⇧F` / Win `Ctrl+Shift+F`，默认关、全局偏好、仅在编辑态生效；非当前顶层块降为 `--docs-dim`，选区或滚动时暂停，不进「更多」菜单）。新增 `--docs-dim` 弱色令牌并经对比度测试 ≥4.5:1。

## 非目标

不做首行缩进与字号缩放（P2）；不做本机历史抽屉（M68-05）；不改文档数据模型与同步协议；不新增运行时依赖；移动端（<768px）不提供专注模式。

## 验收标准（可测）

- [x] 专注模式：`⌘.` / 菜单开关进/退；隐藏侧栏、顶栏、文档左树、大纲、阅读工具条与编辑工具条；正文纸面位置不变；顶部空条（`data-tauri-drag-region`）悬停 0.4s 出现「退出专注」；Esc 在无浮层时退出专注；离开文档卸载自动清除；不写偏好（刷新不记忆）；侧栏开关状态不被修改。
- [x] 打字机模式：`⌃⌘T` / 菜单开关；全局偏好 `local_meta` 持久化；光标行居中滚动（开头/结尾夹取、超一屏直接跳、reduced-motion 直接到位、滚轮取消进行中的平滑滚动）；点击不触发滚动；有选区与 IME 组字不居中；源码模式同样生效。
- [x] 段落聚焦：`⌘⇧F` 开关（默认关，写入 `local_meta`，刷新保持）；当前顶层块之外的块加 `docs-dim-block`（ProseMirror 装饰），字色取 `--docs-dim`；选中文字或滚动中暂停变淡；不进入「更多」菜单。
- [x] Esc 顺序：查找条/浮层 → 退出专注 → 退出编辑；`⌘K`/`⌘F`/`⌘B`/`⌘I`/`⌘E`/`⌘Enter` 回归正常；编辑态快捷键不冒泡。
- [x] 测试：`typewriter.test.ts`、`paragraphFocus.test.ts`、`tokens.test.ts`、`docsCopy.test.ts` 通过；E2E `e2e/docs-writing.spec.ts`（专注 / 打字机 / 段落聚焦 3 例）通过；`pnpm check`、`pnpm verify:guards`、`pnpm build`、`pnpm verify:budget` 通过，首屏预算不增加。

## 涉及文件（预期）

`apps/web/src/domain/docs/{typewriter.ts,typewriter.test.ts,paragraphFocus.ts,paragraphFocus.test.ts,prefs.ts}`、`apps/web/src/components/docs/{useDocFocusMode.ts,DocPage.tsx}`、`apps/web/src/components/docs/editor/{DocEditor.tsx,WysiwygEditor.tsx,SourceEditor.tsx,useEditorKeydown.ts,typewriterController.ts,paragraphFocusDom.ts,paragraphFocusPlugin.ts,writingAssist.ts}`、`apps/web/src/design/{docsCopy.ts,docsCopy.test.ts,tokens.test.ts}`、`apps/web/src/styles/{tokens.css,docs.css}`、`e2e/docs-writing.spec.ts`。

## 估时 / 风险

中等。风险：编辑快捷键与全局冲突（沿用捕获阶段拦截，抽到 `useEditorKeydown`）；段落聚焦需与 ProseMirror 重绘协作（改用 node decoration 插件而非直接改 DOM 类）；专注模式需保持正文位置不跳动（用 `visibility` 隐藏壳层而非移除布局）。

## 实际改动与偏差



- 段落聚焦先尝试直接给顶层 DOM 加类，实测会被 ProseMirror 重绘清掉，改为 ProseMirror `Plugin` + `Decoration.node`（`paragraphFocusPlugin.ts`），由 `WritingAssist` 共享控制对象并派发空事务重算。
- 为守住新文件 400 行上限，编辑器键盘处理与写作助手分别拆到 `useEditorKeydown.ts`、`writingAssist.ts`；专注模式用 `body[data-docs-focus]` + CSS `visibility: hidden` 隐藏壳层，保证纸面位置不变且不改 React 侧栏状态。

专注模式（⌘.，顶栏空条悬停退出）、打字机模式（⌃⌘T，光标行居中并记忆）与段落聚焦（⌘⇧F，其余段落弱化、选区/滚动暂停）上线，三者独立可叠加。
文档写作模式：专注（⌘.，不记忆）、打字机（⌃⌘T，全局偏好）、段落聚焦（⌘⇧F，默认关），互不捆绑可叠加，Esc 依序退出。
