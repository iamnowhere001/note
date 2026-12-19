# M0-06 · 本地库 sqlite-wasm OPFS sahpool 与 Rust LocalDb 契约骨架

何时读我：实现/评审本地持久化（Web OPFS 或 Tauri Rust）时。上游：v3.0 §4.4、§5.5–§5.6、§9.1 M0、ADR-0005；依赖：M0-01、M0-03。

## 目标
把 Web 的本地库从 M0 的 localStorage 过渡实现替换为 `@sqlite.org/sqlite-wasm` + OPFS `opfs-sahpool` VFS，保持 `NoteStore` 接口不变；同时准备 Rust actor + LocalDb 的契约测试骨架，使 Rust 与 WASM 两个实现跑同一套契约。

## 非目标
不在本卡实现完整桌面 UI / 托盘 / 快捷小窗；不做多标签 BroadcastChannel RPC 的完整生产实现（先验证单主标签 + 接管）；不改同步引擎语义。

## 验收标准（可测）
- [ ] 容量：按 `navigator.storage.estimate()` 初始化（如 256MB），写满后 `addCapacity()` 可扩容并继续写入。
- [ ] 配额不足：捕获 `SQLITE_FULL` / `QuotaExceededError`，进入「本地存储空间不足」状态并可导出/清理图片缓存。
- [ ] 持久性：刷新后数据仍在；Chrome、Safari 17、Firefox 实测无阻塞。
- [ ] 多标签：Web Locks 选唯一主标签页，其他标签通过 BroadcastChannel 走 RPC；主标签关闭后等待锁的标签接管并重开同一 sahpool（记录接管耗时与失败重试）。
- [ ] 契约测试（`pnpm test:contract`）至少覆盖：迁移空库→最新、上一版→最新、卡片 CRUD、dirty/local_edit_seq、标签与 FTS 搜索与暴力对拍、事务回滚；WASM 实现全绿；Rust LocalDb 骨架可编译（有 cargo 环境时）或明确标阻塞。
- [ ] localStorage 适配器可平滑迁移数据到 SQLite（一次性导入并保留 localStorage 备份一份）。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）
`packages/db/src/local.ts`、`packages/local-db/`（新包，契约 + WASM 适配器）、`packages/sync/src/store.ts`（如需新增端口方法）、`apps/web/src/store.ts`、`tests/contract/*`、`apps/desktop/src-tauri/*`（Rust actor，环境允许时）。

## 估时 / 风险
2–3 个 Agent 工作轮；风险：Safari OPFS 限制、sqlite-wasm 与 Vite 打包、当前环境无 cargo/rustc（Tauri 部分需另机验证）。

## 实际改动与偏差
- 尚未开始。M0 当前以 `LocalStorageNoteStore`（`apps/web/src/store.ts`）完成垂直切片，接口与 `NoteStore` 一致；`packages/db/src/local.ts` 已含完整本地 SQLite schema（含 dirty/server_rev/local_edit_seq、tags、note_tags、notes_fts、drafts、outbox、pending_mutations 等）。
- 环境无 cargo/rustc，Rust/Tauri 相关验收项标记为阻塞，不假装通过。
