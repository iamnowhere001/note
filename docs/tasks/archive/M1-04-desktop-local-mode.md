# M1-04 · 桌面端本地模式（Tauri + Rust LocalDb）

何时读我：评审或继续桌面端本地模式时。上游：v3.0 §4.4、§5.5–§5.6、§9.1 M1；依赖：M0-06。

## 目标
Tauri 桌面端默认本地模式（不发任何网络请求），Rust actor 持有本地 SQLite，实现与 WASM 相同的 `LocalDb` 契约（`pnpm test:contract` 双实现）。

## 非目标
M1 不要求系统托盘/全局快捷键/快捷小窗（v3.0 §9.1 为 M2 之后）；不改 Web 端行为。

## 验收标准（可测）
- [x] `apps/desktop` Tauri 工程可在 macOS 构建，离线启动无网络请求。
- [x] Rust LocalDb 通过同一套契约测试（迁移空库→最新、上一版→最新、CRUD、dirty/local_edit_seq、标签与 FTS 对拍、事务回滚）。
- [x] 桌面端本地模式可记录/搜索/导出 ZIP，重启数据仍在。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/desktop/`（新应用）、`packages/local-db/rust/`、`docs/adr/0005-desktop-local-mode-per-origin-db.md`（已有 ADR 覆盖，未另开 0006）。

## 估时 / 风险
需 macOS Rust 工具链 + Tauri CLI；风险：无 cargo/rustc 环境无法编译验证。

## 实际改动与偏差
- 新增 `packages/local-db/rust`（rusqlite bundled + FTS5，`PRAGMA user_version` 迁移、升级前 `.bak.<ms>` 保留 3 份、保存点事务、标签/FTS/搜索与 TS 对齐）；`cargo test` 13 项契约测试通过，TS 侧新增 `migrations-parity.test.ts` 校验 V1/V2 SQL 一致；根 `pnpm test:contract` 现同时跑 TS 与 Rust（无 cargo 时 `test:rust` 明确打印跳过）。
- 新增 `apps/desktop`（Tauri 2.13，`DbActor` 单线程 + `db_init/db_exec/db_search/save_backup` 命令）；Web 新增 `tauri.ts`/`mirror-store.ts`/`store-desktop.ts`，`bootstrap.ts` 检测 Tauri 走 `local` 库，桌面端跳过 `fetchMe`/同步/设置页服务器请求，设置页显示本地模式，导出 ZIP 落盘 `~/Downloads`。
- 实测（2026-12-19，macOS M4）：本机安装 Rust 1.100.1 后构建 `target/debug/bundle/macos/Note.app`（debug app 包）；真实 GUI 完成记录「桌面离线笔记 #测试 唯一词」→ 搜索命中 → 设置页本地模式 → 导出 `/Users/yongxu/Downloads/note-backup-2026-12-19.zip`（含 `manifest.json`/`notes.json`/`notes/2026-12.md`）→ 退出重启后卡片与搜索仍在；`lsof -a -p <pid> -i` 无网络连接。未获取：release/dmg 打包、签名/公证（磁盘仅剩 ~5GB，未跑 release 构建）。
