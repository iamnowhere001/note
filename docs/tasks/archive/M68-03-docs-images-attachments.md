# M68-03 · 文档图片：粘贴/拖拽/选文件插入、上传失败重试、附件归属与 GC 扩展

何时读我：实现/评审知识库文档图片插入与附件归属时。上游：`docs/design/knowledge-base-docs.md` §9；`docs/design/knowledge-base-docs-experience.md` §3；依赖：M67-01/02（图片渲染与 `attachment:` 解析）、M67-03（粘贴管线）、M68-02（编辑器）、M66-02（Worker 附件同步与 GC）。

## 目标

在文档编辑器中支持图片插入：粘贴图片文件、粘贴 HTML 内嵌 data: 图片、拖拽图片文件、工具栏「插入图片」选文件；复用既有图片处理（压缩/缩略图/哈希）与附件上传队列，正文插入 `![alt](attachment:<id>)`；单张 ≤5MB、单次 ≤20 张、合计 ≤20MB、单文档附件 ≤30，超限给出原因并跳过；处理失败的图片显示可重试占位；保存时从正文提取 `attachmentIds` 随 `doc.put` 上报并记录附件归属，服务端沿用 M66-02 的文档附件绑定、冲突副本共享附件与孤儿附件 GC；所见即所得图片节点视图解析 `attachment:` 本地展示，外链点击后加载，`data:` 拒绝；编辑器粘贴接入 M67-03 的 HTML→Markdown 与降级提示。

## 非目标

不改 Worker 侧附件表/GC 实现（M66-02 已完成并用既有测试覆盖）；不做图片裁剪/标注/对齐排版；不做图片外链上传；不做历史版本抽屉（M68-05）。

## 验收标准（可测）

- [x] 纯逻辑 `domain/docs/assets.ts`：`extractAttachmentIds`（去重保序）、`planImageBatch`（单张 5MB / 单次 20 张 / 合计 20MB / 文档 30 附件名额，逐项给出拒绝原因）、`attachmentImageMarkdown`（alt 清洗与空白折叠）、`extractDataImages`/`dataImageToFile`；`assets.test.ts` 全通过。
- [x] 附件登记表扩展 `docId` 与 `linkAttachmentsToDoc`（旧记录兼容，仅首次绑定归属）；图片处理记录 `docId: null`。
- [x] 编辑器三种入口（选文件 / 粘贴图片文件与 data: 图 / 拖拽文件）经限额规划 → 本地处理 → 插入 `attachment:` Markdown → 后台 `flushAttachments()`；失败项显示「图片上传失败 · 重试」按钮，点击重试；超限显示原因提示并跳过。
- [x] 所见即所得与源码模式均支持插入 Markdown；Milkdown 注册图片节点视图：`attachment:` 走本地附件解析并可重试，外链点击后加载，`data:` 显示拒绝占位；HTML 粘贴走 `decidePaste` 与 `pasteNoticeLines` 提示。
- [x] 自动保存时从正文提取 `attachmentIds`（≤30）随 `updateDoc` 写入并 `linkAttachmentsToDoc`；刷新后阅读页图片仍可本地回显。
- [x] 单测：`assets.test.ts`、`docsCopy.test.ts` 通过；E2E `e2e/docs-assets.spec.ts`（选图插入回显与刷新保留、坏图失败重试、超 5MB 提示跳过）通过；`pnpm check`、`pnpm verify:guards`、`pnpm build`、`pnpm verify:budget` 通过，首屏预算不增加。

## 涉及文件（预期）

`apps/web/src/domain/docs/assets.ts(+test)`、`apps/web/src/domain/transfer/{attachment-registry.ts,image-process.ts}`、`apps/web/src/components/docs/editor/{useDocImages.ts,attachmentImageView.ts,EditorToolbar.tsx,EditorImageStatus.tsx,DocEditor.tsx,WysiwygEditor.tsx,SourceEditor.tsx}`、`apps/web/src/design/{docsCopy.ts,docsCopy.test.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-assets.spec.ts`。

## 估时 / 风险

中等。风险：Milkdown 节点视图注册与自定义图片解析（已以运行时元组约定注册并兜底占位）；上传失败/离线时不影响正文插入与本地回显；并发修改的文件不纳入本卡提交。

## 实际改动与偏差



- 图片节点视图与图片接线分别拆到 `attachmentImageView.ts`、`useDocImages.ts`，工具栏与图片状态条拆到 `EditorToolbar.tsx`、`EditorImageStatus.tsx`，保持 `DocEditor.tsx` 在 400 行新文件上限内（376 行）。
- 原打算在粘贴事件里读取 `shiftKey` 做 `⌘⇧V` 纯文本判定，但原生 `ClipboardEvent` 无该字段，改为 `forcePlain: false`（纯文本无 HTML 时自然走纯文本回退）。

图片粘贴/拖拽/选文件插入：复用本地图片处理与附件上传队列，正文写 `attachment:` 引用并随文档保存附件归属，失败可重试、超限有提示。
文档编辑器支持选文件/粘贴/拖拽插入图片（attachment: 引用），自动提取 attachmentIds 与附件归属，失败可重试、超限有提示。
