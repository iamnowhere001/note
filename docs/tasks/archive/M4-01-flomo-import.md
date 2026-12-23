# M4-01 · flomo HTML / ZIP 本地导入（P1）

何时读我：实现/评审 flomo 迁移导入时。上游：v3.0 §3.10、§6.3；依赖：M1-03、M1-05。

## 目标
在设置页本地导入 flomo 导出的 HTML / ZIP：解析 `div.memo` 的时间、正文与标签，按「创建时间 + 内容哈希」去重，先展示预览报告（新增/重复/跳过/忽略图片），确认后以原始创建时间写入本地库并后台分批同步；结构变化时只跳过无法解析的条目并记录原因，不中断其他条目导入。

## 非目标
不导入图片二进制（仅计数提示）；不做 flomo 账号登录/在线抓取；不改服务端与协议；不区分条件导出与全量导出（多个 HTML 文件统一解析）。

## 验收标准（可测）
- [x] `flomo.test.ts`：解析时间/段落/换行/实体/标签/链接/列表；非法条目跳过并记录原因；无 `div.memo` 抛出中文错误。
- [x] 支持 deflate 压缩 ZIP、多 HTML 文件、忽略 `__MACOSX`；ZIP 无 HTML / 损坏抛出中文错误。
- [x] 按创建时间 + 内容哈希去重（含本地已有/回收站、同批重复、同内容不同时间）。
- [x] 设置页「导入 flomo（HTML / ZIP）」：解析后显示预览摘要与卡片样例，确认后保留原始 `createdAt` 写入 dirty 卡片、刷新并触发同步，Toast 显示导入数量。
- [x] `pnpm verify` 全绿（首屏 JS 169.2KB / 200KB，flomo 解析器懒加载 3.15KB gzip；本机 rustup 无默认工具链，Rust 契约测试按脚本设计跳过、未验证）。

## 涉及文件（预期）
`apps/web/src/domain/transfer/flomo-html.ts`、`flomo-parse.ts`、`flomo.ts`、`flomo.test.ts`、`components/FlomoImportPanel.tsx`、`settingsActions.ts`、`views/SettingsView.tsx`、`copy.ts`、`types.ts`、`zip.ts`、`App.tsx`、`packages/sync/src/engine.ts`。

## 实际改动与偏差
- 新增无依赖 HTML 解析与 flomo 解析/去重模块；`zip.ts` 新增 `readZipAsync`（`DecompressionStream` 解 deflate，保留原 `readZip` 给 store 模式导出）。
- `SyncEngine.createNote` 支持可选 `createdAt`（同时作为 `clientCreatedAt` 上报），用于保留 flomo 原始时间。
- 图片暂不导入，仅计入预览报告；同步批量仍由 `SyncEngine` 的 `pushLimit`（默认 3）控制。
