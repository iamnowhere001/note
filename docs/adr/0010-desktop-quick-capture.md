# ADR-0010 · 桌面快捷记录：托盘、全局快捷键、无边框小窗与 note:// 深链

状态：采纳（2026-12-19）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
v3.0 §3.9 与 §5.5 要求 macOS 专属快捷记录：菜单栏托盘、`⌘ ⇧ Space` 全局快捷键、约 420×260 无边框小窗（失焦隐藏但保留草稿）、发送后主窗口立即刷新、`note://capture?text=...` 深链预填。桌面端当前只有 `db_init/db_exec/db_search/save_backup` 四个命令，主窗口关闭即退出，无托盘与跨窗口通道。

## 决策
- **新增两个 Tauri 官方插件**（Rust 侧，不引入 npm 运行时依赖）：`tauri-plugin-global-shortcut` 注册 `CommandOrControl+Shift+Space`；`tauri-plugin-deep-link` 处理 `note://` scheme（`tauri.conf.json` 的 `plugins.deep-link.desktop.schemes`）。`tauri` 启用 `tray-icon` feature 构建菜单栏图标。体积/CPU：仅桌面端 Rust 二进制，不影响 Web 首屏预算。
- **主窗口常驻**：`CloseRequested` 拦截并隐藏主窗口（托盘继续运行）；托盘菜单提供「打开主窗口 / 快捷记录 / 退出」，左键切换快捷记录窗；`RunEvent::Reopen` 恢复主窗口。
- **capture 窗口**：`tauri.conf.json` 声明 `label: "capture"`、`url: "index.html?window=capture"`、420×260、`decorations:false`、`alwaysOnTop:true`、`resizable:false`、`visible:false`；`Focused(false)` 自动隐藏；显示时定位到鼠标所在屏幕右上角（`cursor_position` + `monitor_from_point`，失败回退主屏）。`Esc` 收起、`⌘ Enter` 发送并收起、发送后显示 600ms「已记下」；草稿存 `localStorage` 的 `note.draft.capture`（与主输入框隔离）。
- **轻量前端**：capture 窗口不启动本地库（避免双窗口镜像分叉与附件管线重复），`main.tsx` 按 `?window=capture` 渲染独立 `CaptureApp`；标签候选用主窗口经命令 `set_capture_tags` 缓存在 Rust 状态的最近标签列表；深链文本由 Rust `pending_prefill` + `capture-prefill` 事件双通道送达（冷启动取状态、热窗口收事件）。
- **跨窗口写入**：`capture_submit(text)` 把文本压入 Rust 队列并向主窗口 emit `capture-submit`；主窗口 `useCaptureInbox` 监听事件并调用 `take_capture_texts` 排空队列（主窗口未就绪时下次拉取不丢），逐条走 `createNote`（本地优先 + 后台同步）。事件监听用 `__TAURI_INTERNALS__.transformCallback` + `plugin:event|listen` 薄封装，不引入 `@tauri-apps/api`。
- **提醒通知**：桌面端新增 `show_notification(title, body)` 命令，macOS 用 `osascript`（参数走 argv，避免脚本注入）；失败由前端回退应用内轻提示。
- capabilities 的 `windows` 扩为 `["main", "capture"]`，沿用 `core:default`（含 event/window/tray 默认权限）。

## 备选与否决理由
- capture 窗口直接 boot 本地库并写 SQLite：双窗口各自内存镜像与 DbActor 共享连接，主窗口需重载且附件/同步状态复杂；改为队列 + 主窗口写入更简单、无分叉。
- 引入 `@tauri-apps/api`：违反「不新增运行时依赖」并增加 Web 首屏/桌面前端包体。
- 用 BroadcastChannel 跨窗口：Tauri 多 WebView 不保证互通；Rust 事件 + 队列可靠且可测试。

## 后果
- 主窗口关闭后仍驻留托盘，需通过托盘「退出」真正退出；这是 macOS 菜单栏应用的预期行为。
- 快捷小窗仅支持文本与标签（图片/附件仍走主窗口），记录为与 §3.9 的偏差。
- 全局快捷键固定 `⌘ ⇧ Space`（设置页「显示与修改快捷键/冲突检测」未实现，记录为后续项）。
- 真机托盘/快捷键/失焦隐藏/深链走查依赖 macOS GUI；无法自动化的部分在任务卡如实记录。
