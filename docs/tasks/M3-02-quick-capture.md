# M3-02 · 桌面快捷记录（托盘 / 全局快捷键 / 小窗 / note:// 深链）

何时读我：实现/评审桌面快捷记录时。上游：v3.0 §3.9、§5.5、§9.1；依赖：M1-04、M3-01；ADR-0010。

## 目标
macOS 桌面端提供菜单栏托盘、`⌘ ⇧ Space` 全局快捷键、约 420×260 无边框快捷小窗（失焦隐藏但保留草稿，`⌘ Enter` 发送并收起、`Esc` 收起、发送后 600ms「已记下」）、发送后主窗口立即刷新、`note://capture?text=...` 深链预填；主窗口关闭后驻留托盘。

## 非目标
不做快捷键自定义/冲突检测 UI；小窗不做图片附件（图片走主窗口）；不做 Web 端全局快捷键；不做 release/dmg 打包与签名。

## 验收标准（可测）
- [x] Tauri：托盘图标与菜单（打开主窗口/快捷记录/退出），左键切换快捷记录窗；`CloseRequested` 隐藏主窗口不退出；`RunEvent::Reopen` 显示主窗口。
- [x] 全局快捷键 `CommandOrControl+Shift+Space` 切换 capture 窗；capture 窗 `Focused(false)` 自动隐藏；显示时定位到鼠标所在屏幕右上角。
- [x] `note://capture?text=...` 显示小窗并预填（冷启动取状态、热窗口收事件）；`?window=capture` 渲染轻量 CaptureApp（草稿 key `capture`，标签候选来自主窗口缓存，发送 600ms「已记下」后收起）。
- [x] `capture_submit` → Rust 队列 + 主窗口事件 → `useCaptureInbox` 排空并 `createNote`（主窗口隐藏时仍生效，重启/未就绪不丢）。
- [x] 前端 `tauriListen` 薄封装（`transformCallback` + `plugin:event|listen`），不新增 npm 运行时依赖。
- [x] `pnpm verify` 全绿；`cargo check` / debug 构建通过（本机 Rust 工具链可用时）。
- [x] 真机走查（托盘、快捷键、失焦隐藏、深链）：可自动化部分执行并如实记录未获取项。

## 涉及文件（预期）
`apps/desktop/src-tauri/Cargo.toml`、`apps/desktop/src-tauri/src/lib.rs`、`apps/desktop/src-tauri/src/quick.rs`（新）、`apps/desktop/src-tauri/tauri.conf.json`、`apps/desktop/src-tauri/capabilities/default.json`、`apps/web/src/main.tsx`、`apps/web/src/capture/CaptureApp.tsx`（新）、`apps/web/src/hooks/useCaptureInbox.ts`（新）、`apps/web/src/app/tauri.ts`、`apps/web/src/App.tsx`、`apps/web/src/design/copy.ts`、`docs/adr/0010-desktop-quick-capture.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：新增两个 Tauri 官方插件需拉取 crates（本机走 USTC 镜像）；GUI 走查需要真实桌面会话，无法自动化时如实记录。

## 实际改动与偏差
- 新增 `apps/desktop/src-tauri/src/quick.rs`（托盘/快捷键/深链/队列/标签缓存/通知命令，`register_all` 仅 debug）；`lib.rs` 接线窗口事件（主窗口关闭隐藏常驻、capture 失焦隐藏并抑制托盘点击抖动、Reopen 恢复主窗口）；`tauri.conf.json` 增加 `capture` 窗口与 `deep-link` scheme；capabilities 扩为 `main`+`capture`。
- 前端：`tauri.ts` 新增 `tauriListen` 薄封装；`CaptureApp.tsx` 轻量小窗（草稿/标签补全/`⌘Enter` 600ms「已记下」后收起/Esc 收起/深链预填）；`useCaptureInbox.ts` 主窗口排空队列并 `createNote` 同时同步标签缓存；`main.tsx` 按 `?window=capture` 渲染小窗。
- 验证：`cargo check` 通过；`tauri build --debug --bundles app` 产出 `target/debug/bundle/macos/Note.app`（38.65 MiB）；`open "note://capture?text=hello%20world"` 能唤起并保持进程存活；headless Chromium mock IPC 冒烟 17/17 通过。未获取：真机托盘点击、`⌘⇧Space` 全局快捷键、失焦隐藏、深链预填的可视化走查（本会话 `screencapture` 全黑、System Events 返回 -10004 权限违例，无法确认窗口画面）。
