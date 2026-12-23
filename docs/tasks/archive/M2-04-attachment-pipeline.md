# M2-04 · 附件 R2 流水线（客户端）

何时读我：实现/评审此卡时。上游：v3.0 §5.9、§6.3、§6.7；依赖：M0-02、M0-06、M2-02。

## 目标
补齐客户端图片附件闭环：选择图片后校验类型/大小、缩放至长边 ≤ 2560px（不放大）并去 EXIF、生成 480px 缩略图、SHA-256 与 UUIDv7；先上传 orig/thumb 到 R2 再推卡片；未传完的卡片保持本地 dirty 但被 push 跳过；其他设备拉取后占位懒加载缩略图并按 SHA-256 校验缓存，点开灯箱取原图。

## 非目标
不导入 flomo 图片；不做分片上传/断点续传；不做图片编辑；不新增运行时依赖；缓存 LRU 上限 2GB 只做近似淘汰。

## 验收标准（可测）
- [x] `attachment-format.ts`：MIME 白名单（JPEG/PNG/WebP/GIF，拒绝 SVG）、魔数嗅探、原图 ≤ 10MB / 缩略图 ≤ 1MB、长边缩放计算、SHA-256；单测覆盖。
- [x] 客户端上传队列：`PUT /files/:id?kind=orig|thumb`（`X-Content-SHA256`），同 ID 同哈希 204 视为成功；上传完成标记持久化，失败重试不阻断输入。
- [x] push 选批跳过附件未就绪卡片（M2-02 注入），上传完成后自动入批；其他设备不会看到缺图卡片。
- [x] 输入台支持选图（最多 9 张）与预览/移除；卡片展示缩略图网格，懒加载占位与失败提示；点击打开原图灯箱，Esc 关闭。
- [x] 下载落缓存前核对响应 `X-Content-SHA256`，不符重下一次并提示；缓存按 SHA-256 命名，设置/横幅清理图片缓存可清空。
- [x] 卡片引用附件、双方附件合并/冲突、R2 字节留存由 Worker 集成测试覆盖。
- [x] `pnpm verify` 全绿（首屏 JS/CSS 预算不超）。

## 涉及文件（预期）
`apps/web/src/{attachment-format,attachments,image-process}.ts`、`apps/web/src/{api,App,useNoteActions,copy,types}.ts`、`apps/web/src/components/{Composer,MemoCard,AttachmentGrid,ImageLightbox}.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/domain/transfer/attachment-format.test.ts`、`apps/worker/src/*.test.ts`。

## 估时 / 风险
≤ 2–3 个 Agent 工作轮；风险：浏览器 Canvas/WebP 编码差异、IndexedDB 在 Tauri WKWebView 的可用性、首屏体积；图片处理逻辑按需动态加载。

## 实际改动与偏差
- 新增 `attachment-format.ts`（魔数/大小/MIME/缩放/SHA 与单测）、`attachment-registry.ts`（localStorage 元数据与就绪判定）、`attachment-blobs.ts`（IndexedDB 本地 Blob + 2GB LRU 缓存）、`attachments.ts`（上传队列 + 懒加载校验缓存）、`image-process.ts`（动态加载 Canvas 压缩/缩略图/落盘）。
- 输入台支持选图/预览/移除并随卡片提交附件 id；卡片展示缩略图网格与灯箱；`useSync` 同步前刷新上传队列、引擎跳过未就绪附件卡片；设置/横幅可清空图片缓存；导出 ZIP 附带可得 attachments/。
- headless Chromium 冒烟（对既有 5173 dev server）：选图 → 预览 → 发送带图卡片 → 缩略图（本地 IndexedDB Blob）渲染 → 点开原图灯箱 → Esc 关闭 → 设置页加载均通过；控制台仅未登录 `/auth/me` 401。
- 偏差：远端附件下载/校验缓存与上传队列的真实浏览器联调未获取（由 Worker 集成测试与就绪状态单测覆盖）；缩略图编码优先 WebP 回退 JPEG；GIF 原图保留字节不重编码。
