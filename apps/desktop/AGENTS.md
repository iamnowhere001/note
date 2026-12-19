# apps/desktop

职责：Tauri 2 桌面壳（macOS），复用 `apps/web/dist` 界面，默认「本地模式」离线可用，不登录、不发网络请求。

- `src-tauri/src/lib.rs`：`DbActor` 单线程持有 `LocalDb`（rusqlite）；命令 `db_init(origin)`（返回快照）、`db_exec(op)`、`db_search(query)`、`save_backup(filename, bytes)`（写 `~/Downloads`，重名加 `-1` 后缀）；托盘/快捷键/窗口事件接线（主窗口关闭隐藏常驻、capture 失焦隐藏、`RunEvent::Reopen` 恢复主窗口）。
- `src-tauri/src/quick.rs`（M3 / ADR-0010）：菜单栏托盘（左键切换快捷记录窗；菜单 打开主窗口/快捷记录/退出）、`tauri-plugin-global-shortcut` 注册 `⌘⇧Space`、`tauri-plugin-deep-link` 处理 `note://capture?text=...`（`register_all` 仅在 debug 生效）、`CaptureState`（队列/深链预填/标签缓存）；命令 `capture_submit`、`take_capture_texts`、`take_capture_prefill`、`set_capture_tags`、`get_capture_tags`、`hide_capture`、`show_main_window`、`show_notification`（macOS `osascript`，argv 传参）。
- 数据库路径：`~/Library/Application Support/com.note.desktop/db/<hash(origin)>/note.db`；本地模式 `origin = "local"` → 目录 `local`；其他 origin 用 FNV-1a 64 位十六进制（`@note/local-db` 的 `hash_origin`）。
- `tauri.conf.json`：`frontendDist: "../../web/dist"`、`beforeDevCommand`/`beforeBuildCommand` 调 `pnpm --filter @note/web ...`；窗口 `main` 与 `capture`（`index.html?window=capture`，420×260，`decorations:false`、`alwaysOnTop:true`、`resizable:false`、`visible:false`）；`plugins.deep-link.desktop.schemes: ["note"]`；CSP 放行 `ipc:` 与 `http://ipc.localhost`；capabilities `windows: ["main", "capture"]`、`core:default`。
- 前端桥接在 `apps/web/src/`：`tauri.ts`（`invoke` + `tauriListen` 薄封装 `transformCallback`/`plugin:event|listen`，不引入 `@tauri-apps/api` 运行时依赖）、`store-desktop.ts`（内存镜像 + 写后队列）、`mirror-store.ts`（与 Web SQLite 共用镜像基类）、`capture/CaptureApp.tsx`（小窗界面）、`useCaptureInbox.ts`（主窗口排空队列并写入）。
- 构建产物统一在仓库根 `target/`（`.cargo/config.toml` 的 `target-dir`）；`pnpm desktop:dev` / `pnpm desktop:build`。debug 包构建：`pnpm --filter @note/desktop exec tauri build --debug --bundles app`。
- Rust LocalDb 契约：`pnpm test:contract` 同时跑 `packages/local-db`（TS/WASM + SQL parity）与 `packages/local-db/rust`（`cargo test`）；无 cargo 时 `test:rust` 明确打印跳过，不计为通过。

不负责：业务界面（在 `apps/web`）、SQL 实现（在 `packages/local-db/rust`）、同步/搜索语义（在 `@note/core` / `@note/sync`）。
