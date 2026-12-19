# M1-04 · 桌面端本地模式（Tauri + Rust LocalDb）

何时读我：在有 cargo/rustc 的机器上继续 M1 桌面端时。上游：v3.0 §4.4、§5.5–§5.6、§9.1 M1；依赖：M0-06。

## 目标
Tauri 桌面端默认本地模式（不发任何网络请求），Rust actor 持有本地 SQLite，实现与 WASM 相同的 `LocalDb` 契约（`pnpm test:contract` 双实现）。

## 非目标
M1 不要求系统托盘/全局快捷键/快捷小窗（v3.0 §9.1 为 M2 之后）；不改 Web 端行为。

## 验收标准（可测）
- [ ] `apps/desktop` Tauri 工程可在 macOS 构建，离线启动无网络请求。
- [ ] Rust LocalDb 通过同一套契约测试（迁移空库→最新、上一版→最新、CRUD、dirty/local_edit_seq、标签与 FTS 对拍、事务回滚）。
- [ ] 桌面端本地模式可记录/搜索/导出 ZIP，重启数据仍在。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/desktop/`（新应用）、`packages/local-db/rust/`、`docs/adr/0006-*.md`。

## 估时 / 风险
需 macOS Rust 工具链 + Tauri CLI；风险：无 cargo/rustc 环境无法编译验证。

## 实际改动与偏差
- 阻塞：当前环境无 `cargo`/`rustc`（`AGENTS.md` 已声明），仓库也尚未创建 `apps/desktop` Tauri 工程；本卡未开始，不虚构构建通过。
- 前置 WASM LocalDb 契约已在 M0-06 完成，Rust 侧接入时直接复用 `packages/local-db/src/local-db.test.ts` 的行为用例。
