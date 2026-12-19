# ADR-0005 · 桌面端本地模式；本地库按 `hash(workerOrigin)` 分库

状态：采纳（2026-12-19）

## 背景
本地优先意味着离线也必须能完整记录、检索与回顾；同时 BYOC 场景下用户可能切换自部署的 Worker 地址（例如先试用再迁到自己的域名），不同服务器的同步游标与待发队列绝不能混用。

## 决策
- 桌面端（Tauri macOS）提供与云端解耦的「本地模式」：不登录、不连接 Worker 也完整可用；连接 Worker 后把本地库作为同步源增量推送。
- 本地 SQLite 按 `hash(workerOrigin)` 分库存储；「仅本机」使用固定保留键（如 `local`）；切换服务器 = 切换本地库文件，不迁移、不混用 `cursor` / `pending`。
- Web 端同一浏览器多服务器也遵循同一约定（localStorage 命名空间对应 `hash(workerOrigin)`）；M0 的 `LocalStorageNoteStore` 以命名空间参数实现该接口。
- 本地 schema（`packages/db/src/local.ts`）是服务端的超集，包含 `dirty` / `server_rev` / `local_edit_seq`、`drafts`、`outbox`、`pending_mutations` 等客户端专属状态。

## 备选与否决理由
- 所有服务器共用一库再按 `server_id` 过滤：待发队列与游标交叉污染风险高，实现复杂且难测。
- 纯云端模式（不存本地）：违背本地优先与离线可用。

## 后果
- 本地数据库路径/命名空间由 `hash(workerOrigin)` 决定，改哈希算法等于数据丢失，需迁移期同时读新旧路径（写 ADR 后再做）。
- M0 当前实现：Web 用 `LocalStorageNoteStore`（M0 过渡），桌面 Tauri + Rust LocalDb 因环境无 cargo 暂缓；M1 以 sqlite-wasm + OPFS（sahpool）实现同一 `NoteStore` 契约。
- 契约测试（`pnpm test:contract`）未来同时跑 Rust LocalDb 与 WASM 实现。
