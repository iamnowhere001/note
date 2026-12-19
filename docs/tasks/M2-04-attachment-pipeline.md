# M2-04 · 附件 R2 流水线（客户端）

何时读我：实现/评审此卡时。上游：v3.0 §5.9、§6.3、§6.7；依赖：M0-02、M0-06、M2-02。

## 目标
补齐客户端图片附件闭环：选择图片后校验类型/大小、缩放至长边 ≤ 2560px（不放大）并去 EXIF、生成 480px 缩略图、SHA-256 与 UUIDv7；先上传 orig/thumb 到 R2 再推卡片；未传完的卡片保持本地 dirty 但被 push 跳过；其他设备拉取后占位懒加载缩略图并按 SHA-256 校验缓存，点开灯箱取原图。

## 非目标
不导入 flomo 图片；不做分片上传/断点续传；不做图片编辑；不新增运行时依赖；缓存 LRU 上限 2GB 只做近似淘汰。

## 验收标准（可测）
- [ ] `attachment-format.ts`：MIME 白名单（JPEG/PNG/WebP/GIF，拒绝 SVG）、魔数嗅探、原图 ≤ 10MB / 缩略图 ≤ 1MB、长边缩放计算、SHA-256；单测覆盖。
- [ ] 客户端上传队列：`PUT /files/:id?kind=orig|thumb`（`X-Content-SHA256`），同 ID 同哈希 204 视为成功；上传完成标记持久化，失败重试不阻断输入。
- [ ] push 选批跳过附件未就绪卡片（M2-02 注入），上传完成后自动入批；其他设备不会看到缺图卡片。
- [ ] 输入台支持选图（最多 9 张）与预览/移除；卡片展示缩略图网格，懒加载占位与失败提示；点击打开原图灯箱，Esc 关闭。
- [ ] 下载落缓存前核对响应 `X-Content-SHA256`，不符重下一次并提示；缓存按 SHA-256 命名，设置/横幅清理图片缓存可清空。
- [ ] 卡片引用附件、双方附件合并/冲突、R2 字节留存由 Worker 集成测试覆盖。
- [ ] `pnpm verify` 全绿（首屏 JS/CSS 预算不超）。

## 涉及文件（预期）
`apps/web/src/{attachment-format,attachments,image-process}.ts`、`apps/web/src/{api,App,useNoteActions,copy,types}.ts`、`apps/web/src/components/{Composer,MemoCard,AttachmentGrid,ImageLightbox}.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/attachment-format.test.ts`、`apps/worker/src/*.test.ts`。

## 估时 / 风险
≤ 2–3 个 Agent 工作轮；风险：浏览器 Canvas/WebP 编码差异、IndexedDB 在 Tauri WKWebView 的可用性、首屏体积；图片处理逻辑按需动态加载。

## 实际改动与偏差
（完成后追加 ≤ 3 行）
