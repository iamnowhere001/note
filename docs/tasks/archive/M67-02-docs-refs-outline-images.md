# M67-02 · 卡片引用/嵌入、文档内链与锚点、大纲滚动高亮、附件图片解析与缺失重试

何时读我：实现/评审知识库文档的内链、大纲与卡片引用时。上游：`docs/design/knowledge-base-docs.md` §3.3、§4、§7.2–7.3；依赖：M67-01（阅读渲染器）。

## 目标

在阅读渲染器上补齐跨实体引用与导航：卡片行内引用 `[摘要](note:<id>)`（兼容 `@[摘要](note:<id>)`）与块级嵌入 `![标题](note:<id>)` 实时读本地库并处理已删除占位；文档内链 `[标题](doc:<id>[#slug])` 解析目标知识库并处理破链；标题锚点滚动与高亮；右侧大纲滚动高亮与点击平滑滚动；附件图片加载失败可重试的状态机测试。

## 非目标

不做反向链接/图谱/块引用（永久不做）；不做大纲折叠在手机端抽屉化与工具条按钮（M68-01）；不改附件上传流水线与归属记账（M68-03）；不做编辑器内插入对话框（M68-02）。

## 验收标准（可测）

- [x] 行内卡片引用：本地库存在的卡片渲染金签胶囊并链接 `#/note/<id>`；已删除/不存在显示原文 +「（卡片已删除）」弱样式；`@[摘要](note:<id>)` 兼容解析（代码围栏内不改写）。
- [x] 块级卡片嵌入：独占段落的 `![标题](note:<id>)` 渲染只读卡片块（摘要、标签、时间，读本地库实时刷新）；已删除显示「原卡片已删除」占位、不删源文本；非独占段落降级为行内引用胶囊。
- [x] 文档内链：同库/跨库按本地库解析为 `#/docs/<kbId>/<docId>[/<slug>]`；目标文档或知识库已删/不存在破链弱样式，保留可读标签。
- [x] 标题锚点：路由带 slug 时滚动到对应标题并聚焦高亮（避开 `--topbar-h`）；未知 slug 留在顶部；`pickHeadingTarget` 纯函数单测。
- [x] 右侧大纲：由同一份解析 TOC 渲染，滚动高亮当前标题（金条 + 金色文字）、点击平滑滚动（尊重 reduced-motion）、无标题显示「暂无标题」、折叠状态记 `docs_outline_open` 本机偏好；`pickActiveHeading` 纯函数单测。
- [x] 附件图片状态机：加载占位 / 加载失败可重试 / 手动点击加载三态纯函数单测；组件按状态渲染可点重试按钮（复用 `useAttachmentUrl`）。
- [x] `pnpm check`、`pnpm verify` 全绿；首屏预算不变（仍在 240KB / 30KB 内）。

## 涉及文件（预期）

`docs/tasks/M67-02-*.md`、`apps/web/src/domain/docs/{outline.ts,outline.test.ts,imageState.ts,imageState.test.ts}`、`apps/web/src/components/docs/{MarkdownBlocks.tsx,MarkdownInline.tsx,Markdown.tsx,NoteEmbed.tsx,NoteEmbed.test.ts,DocImage.tsx,DocsOutline.tsx}`、`apps/web/src/components/docs/parse.ts`、`apps/web/src/views/DocsView.tsx`、`apps/web/src/app/DocsRoute.tsx`、`apps/web/src/design/docsCopy.ts`、`apps/web/src/styles/docs.css`、本卡与索引。

## 估时 / 风险

中卡：2 个提交（纯逻辑+引用/嵌入与内链 / 大纲+锚点+附件状态+Css）；风险：卡片嵌入实时刷新依赖 notes 版本、hash 变化与滚动锚点的时序、破链/已删状态不静默吞内容。

## 实际改动与偏差



（收尾时填写）
新增 domain/docs/outline.ts 与 imageState.ts 纯函数（pickHeadingTarget/pickActiveHeading/imagePhase）；inline 卡片引用支持 @[] 兼容与已删弱样式，独占段落 `![标题](note:)` 渲染 NoteEmbed 只读卡片（摘要/标签/时间，实时读本地笔记，已删占位）；doc: 内链按本地库解析并破链降级；标题锚点滚动聚焦高亮；DocsOutline 滚动高亮/平滑滚动/reduced-motion/折叠记 docs_outline_open；DocImage 改走图片状态机；文档测试 49 项 + 全量 check/guards/docs-facts/budget 全绿。
