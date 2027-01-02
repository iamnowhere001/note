# ADR-0059 · Windows 单实例与深链唤醒：新增 `tauri-plugin-single-instance` 运行时依赖

状态：采纳（2026-12-26，M103-02）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
Windows 安装包已由 GitHub Actions 产出（M103-01），但 Rust 壳只按 macOS 单实例假设实现：`tauri-plugin-deep-link` 在 Windows 遇到 `note://` 链接会由系统拉起一个新进程并把 URL 作为命令行参数传入，不会复用已运行实例；用户从开始菜单/桌面快捷方式再次启动也会起第二个进程。两个进程会各自创建托盘、各自持有 SQLite actor 写同一份本地库，存在双写/锁冲突风险，且深链无法唤醒主窗口。要让 Windows 运行时可用，必须同时解决单实例与深链转发。

## 决策
- 新增 Rust 运行时依赖 `tauri-plugin-single-instance = { version = "2", features = ["deep-link"] }`（解析到 2.5.5；仅桌面端 Rust 二进制，不进入 Web 产物/首屏预算）。
- 该插件必须注册在 `tauri::Builder` 最前（插件按注册顺序初始化）：启用 `deep-link` feature 后，第二实例的参数会先交给 `tauri-plugin-deep-link` 处理（触发现有 `on_open_url` 事件），再执行回调；回调只负责 `quick::show_main` 聚焦/唤起主窗口。
- 保留现有 `tauri-plugin-deep-link` 与 `quick/deeplink.rs` 的 `on_open_url` 逻辑不变；macOS 的 `RunEvent::Reopen` 与深链行为不变。

## 备选与否决理由
- **不引入单实例插件**：Windows 二次启动会出现第二进程/第二托盘，并对同一 SQLite 双写；深链也只能冷启动新实例，无法唤醒已有窗口。否决。
- **自写 Win32 命名互斥量 + 消息转发**：需要额外引入 `windows-sys` 之类的平台依赖和自维护的窗口/进程通信代码，macOS 还要另写一套；工作量大且容易漏边界。否决。
- **用文件锁或端口占用做单实例**：异常退出锁残留、端口冲突与权限问题多，且不能把深链参数可靠交给已运行实例。否决。

## 兼容性与后果
- 仅改桌面端 Rust 依赖与启动注册顺序；不改同步协议、SQLite schema、服务端与 Web 前端。
- 副作用：macOS 上调试二进制或重复启动应用时，第二实例不再新开窗口而是聚焦已有主窗（打包后的 `.app` 原本即单实例，体验一致）；插件体积与 CPU 仅在桌面端启动时做一次互斥量/连接检查，可忽略。
- 已知边界：`tauri-plugin-single-instance` 2.x 要求 Rust ≥ 1.90，仓库工具链 1.100.1 满足；发布构建（GitHub Actions Windows runner）需实测单实例与深链。

## 验收与回滚
- 验收：Windows 安装包上重复启动只保留一个进程/一个托盘并聚焦主窗；已运行时打开 `note://capture?text=...` 由现有实例接收并预填；macOS 启动、深链与 `pnpm verify` 不回归。
- 回滚：移除 `Cargo.toml` 的依赖与 `lib.rs` 中单实例插件注册，恢复为仅 macOS 单实例假设；不影响数据库与已有数据。