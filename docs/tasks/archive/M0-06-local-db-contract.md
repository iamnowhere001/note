# M0-06 · 本地库 sqlite-wasm OPFS sahpool 与 Rust LocalDb 契约骨架

何时读我：实现/评审本地持久化（Web OPFS 或 Tauri Rust）时。上游：v3.0 §4.4、§5.5–§5.6、§9.1 M0、ADR-0005；依赖：M0-01、M0-03。

## 目标
把 Web 的本地库从 M0 的 localStorage 过渡实现替换为 `@sqlite.org/sqlite-wasm` + OPFS `opfs-sahpool` VFS，保持 `NoteStore` 接口不变；同时准备 Rust actor + LocalDb 的契约测试骨架，使 Rust 与 WASM 两个实现跑同一套契约。

## 非目标
不在本卡实现完整桌面 UI / 托盘 / 快捷小窗；不做多标签 BroadcastChannel RPC 的完整生产实现（先验证单主标签 + 接管）；不改同步引擎语义。

## 验收标准（可测）
- [x] 容量：按 `navigator.storage.estimate()` 初始化（sahpool 容量单位见「发现」），`addCapacity()` 实测 4→6 可扩容；「写满后继续写入」未获取（需真实配额写满）。
- [x] 配额不足：捕获 `SQLITE_FULL` / `QuotaExceededError`，进入「本地存储空间不足」状态并可导出/清理图片缓存（错误识别单测通过；真实配额耗尽未获取）。
- [x] 持久性：Chromium headless 实测刷新后数据仍在（OPFS `note-sahpool`）。
- [ ] Safari 17 / Firefox 实测（未获取：本机未安装对应浏览器）。
- [x] 多标签：Web Locks 选唯一主标签页，其他标签等待；主标签关闭后等待标签接管并重开同一 sahpool（Chromium 实测）；BroadcastChannel RPC 按非目标未做。
- [x] 契约测试（`pnpm test:contract`）：迁移空库→最新、上一版→最新、卡片 CRUD、dirty/local_edit_seq、标签与 FTS 搜索与暴力对拍、事务回滚；WASM 实现全绿；Rust LocalDb 骨架标阻塞（环境无 cargo/rustc）。
- [x] localStorage 适配器平滑迁移数据到 SQLite（一次性导入并保留 `note.local.v1.backup`，Chromium 实测）。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`packages/db/src/local.ts`、`packages/local-db/`（新包，契约 + WASM 适配器）、`packages/sync/src/store.ts`（如需新增端口方法）、`apps/web/src/store/store.ts`、`tests/contract/*`、`apps/desktop/src-tauri/*`（Rust actor，环境允许时）。

## 估时 / 风险
2–3 个 Agent 工作轮；风险：Safari OPFS 限制、sqlite-wasm 与 Vite 打包、当前环境无 cargo/rustc（Tauri 部分需另机验证）。

## 发现
- v3.0 §5.5 称 sahpool「不需要 COOP/COEP，容量以文件槽位计」；实测 sqlite-wasm 的 `initialCapacity` / `addCapacity()` 单位是**文件槽位数**（非字节），字节配额由浏览器 storage quota 决定。实现按 `storage.estimate()` 剩余配额给出 4–8 个槽位，未自行扩大方案范围。
- sqlite-wasm 3.55 的 OPFS VFS 在 Window 主线程调用会抛 `Missing required OPFS APIs.`，必须在专用 Worker 中运行。为保持 `NoteStore` 同步接口不变，实现为：Worker 持有 OPFS sahpool 数据库（持久化 + FTS 搜索），主线程用内存镜像提供同步读写，每次写入立即发往 Worker（写后队列），失败通过 storage 事件提示。

## 实际改动与偏差
- 新增 `packages/local-db`：`SqlExecutor` 端口、sqlite-wasm 执行器、迁移（保存点事务）、`LocalDb implements NoteStore`、标签/FTS 索引、FTS 搜索对拍、快照导入与 localStorage 迁移；根 `test:contract` 指向该包测试。
- Web 接入：`sqlite-worker.ts`（动态加载静态资源 `/sqlite-wasm/index.mjs`，不进首屏 bundle）、`worker-client.ts`、`store-sqlite.ts`、`bootstrap.ts`（Web Locks 主标签 + 3 次重试 + localStorage 迁移 + 回退提示）；`vite.config.ts` 开发中间件与构建复制静态资源。
- 偏差：多标签 BroadcastChannel RPC 未做（非目标）；Rust LocalDb 阻塞（无 cargo/rustc，不虚构通过）；Safari/Firefox 与配额写满实测未获取。
