# M68-02 · 文档编辑器：Milkdown 所见即所得 + CodeMirror 源码模式 + 查找替换 + 自动保存与保真降级

何时读我：实现/评审知识库文档编辑能力时。上游：`docs/design/knowledge-base-docs.md` §8；`docs/design/knowledge-base-docs-experience.md` §2；ADR-0052（编辑器选型）；依赖：M67-01/02（阅读壳与渲染器）、M68-01（知识库页与文档树）。

## 目标

在文档阅读页接入编辑态：阅读态按 `E` 或工具条「编辑」进入；Milkdown 所见即所得（开启 `preserveSource`）与 CodeMirror 6 源码模式共享同一 Markdown 事实源与 400ms 防抖自动保存（未编辑不写盘、失焦/切后台/卸载立即 flush）；支持标题编辑、自绘选区工具条（加粗/斜体/行内代码/链接）、斜杠菜单（标题/列表/引用/代码块/分割线）、⌘K 链接浮层（白名单校验）、查找替换（正文 + 标题命中提示、上下跳转、单条/全部替换）；源码模式使用 CodeMirror 查找/替换面板；编辑态快捷键作用域拦截并阻止冒泡；Milkdown 不支持的语法（原始 HTML、引用定义、脚注、数学、指令、frontmatter、callout 等）强制降级源码模式；编辑器按需懒加载分块，不进首屏预算。

## 非目标

不做图片粘贴上传与附件归属/GC（M68-03）；不做专注/打字机/段落聚焦（M68-04）；不做本机历史抽屉（M68-05）；不做协作与云端实时同步（沿用 M66 出站队列）；不新增数据模型字段。

## 验收标准（可测）

- [x] 依赖按 ADR-0052 精确锁定（`pnpm-workspace.yaml` catalog + `apps/web/package.json` `catalog:`）：`@milkdown/kit`、`@codemirror/*`。
- [x] 阅读态按 `E` / 点「编辑」进入编辑；`⌘Enter` 完成回阅读；`Esc` 无浮层时退出编辑；编辑态拦截 `⌘F`/`⌘⌥F`/`⌘K`/`⌘B`/`⌘I`/`⌘E` 且不冒泡到全局；IME 组合输入期间全部不触发。
- [x] 所见即所得与源码模式切换内容不丢；模式切换后仍走同一自动保存；源码模式内容原样保存。
- [x] 自动保存：400ms 防抖、与基线相同不写盘、打开不编辑不写盘、flush 立即落库并去重；写入走 `updateDoc`（含本机历史记录），刷新侧栏树与统计。
- [x] 降级判定：`analyzeWysiwygSupport` 对不支持语法给原因并强制源码模式；支持子集语料全部通过。
- [x] 查找替换：大小写不敏感、当前命中计数、标题命中提示、上一个/下一个、替换/全部替换、Esc 关闭；源码模式调用 CodeMirror 搜索面板。
- [x] 斜杠菜单键盘上下与 Esc/Enter 可用；选区工具条支持加粗/斜体/行内代码/链接且不抢选区；链接浮层校验 http/https/mailto/note/doc。
- [x] 单测：`keys.test.ts`、`findReplace.test.ts`、`autosave.test.ts`、`editorSupport.test.ts`、`docsCopy.test.ts` 通过；E2E `e2e/docs-editor.spec.ts` 通过；`pnpm check`、`pnpm verify:guards`、`pnpm build`、`pnpm verify:budget` 通过，编辑器懒加载不增加首屏 JS。

## 涉及文件（预期）

`pnpm-workspace.yaml`、`apps/web/package.json`、`apps/web/src/domain/docs/{keys,findReplace,autosave,editorSupport}.ts(+test)`、`apps/web/src/components/docs/editor/{DocEditor,WysiwygEditor,SourceEditor,FindBar,LinkDialog,EditorOverlays,proseSearch}.tsx`、`apps/web/src/components/docs/{DocPage,KbPage}.tsx`、`apps/web/src/views/DocsView.tsx`、`apps/web/src/design/{docsCopy.ts,docsCopy.test.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-editor.spec.ts`。

## 估时 / 风险

中等偏大，分步提交（依赖与纯逻辑 / 编辑器组件与样式 / 接线与 E2E）。风险：Milkdown 序列化保真（开启 `preserveSource` 并以降级判定兜底）；首屏预算（编辑器经 `React.lazy` 按需加载）；与全局快捷键冲突（编辑态捕获阶段拦截）。

## 实际改动与偏差



- 未使用 `@milkdown/react`，改用原生 `Editor.make()` 挂载，减少一层依赖与 chunk 体积；链接浮层源码模式不提供插入（可直接输入 Markdown 链接）。
- 源码模式的查找/替换复用 CodeMirror 内置搜索面板（设计允许），所见即所得模式使用自绘查找替换条。
- 编辑器单文件控制在 400 行内：浮层与 ProseMirror 查找分别拆到 `EditorOverlays.tsx`、`proseSearch.ts`。
文档阅读页接入编辑态：Milkdown 所见即所得（preserveSource + 不支持语法降级源码）与 CodeMirror 源码模式共享自动保存，支持标题编辑、选区工具条、斜杠菜单、链接浮层与查找替换。
