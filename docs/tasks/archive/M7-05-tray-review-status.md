# M7-05 · 菜单栏「今日是否已回顾」状态
何时读我：实现/评审此卡时。上游：ROADMAP §6 M7；依赖：M4-04（托盘/快捷记录）、M7-02（已回顾记录）。

## 目标
桌面端菜单栏托盘显示一个安静的小标记：今天在回顾页看过卡片后，菜单栏标题出现「✓」、托盘菜单顶部状态项变为「今日已回顾」、
悬停提示同步；未回顾时标题为空、状态项为「今日尚未回顾」。不换图标、不加红点、不带数字与连续天数，守 E9 不打扰。

## 非目标
- 不做提醒/催促通知与连续打卡统计；不在 Web 端显示（没有菜单栏）。
- 不把已回顾记录同步到云端（沿用 ADR-0009：设备本地）。

## 验收标准（可测）
- [ ] 纯函数（Rust）：`review_status_text/title/tooltip` 只有 ✓/空 与两种状态文字（`cargo test` 新增 1 例）
- [ ] 命令 `set_review_status(reviewed)`：更新托盘菜单禁用状态项、悬停提示与 macOS 菜单栏标题；托盘未就绪时返回中文错误由前端静默忽略
- [ ] Web：`watchTodayReview` 启动、回顾页标记、跨天（定时器）、回到前台重新评估，且只在状态变化时回调；`markReviewDone` 通知订阅者
- [ ] 主窗口（仅 Tauri）启动即同步一次；Web 端无托盘不调用命令
- [ ] `pnpm verify` 全绿；`cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` 全绿

## 涉及文件（预期）
`apps/desktop/src-tauri/src/quick.rs`、`lib.rs`、`apps/web/src/domain/review/reviewPrefs.ts`、`reviewStatus.ts`(+test)、`App.tsx`、`apps/desktop/AGENTS.md`

## 估时 / 风险
≤ 0.5 个 Agent 工作轮；风险：Tauri `TrayIcon` 不能在命令里取回菜单项——状态变化时重建托盘菜单（`set_menu`）解决；Windows 不支持 `set_title` 但本产品桌面端仅 macOS。

## 实际改动与偏差

完成：Rust 托盘（quick.rs）菜单顶部新增只读状态项「今日尚未回顾/今日已回顾」，命令 set_review_status(reviewed) 更新菜单项、悬停提示与 macOS 菜单栏安静标题（已回顾显示 ✓，未回顾为空，不换图标不加红点）；Web 新增 reviewStatus.ts（watchTodayReview：启动/标记/跨天/回到前台重新评估，仅状态变化时回调），主窗口仅 Tauri 同步；markReviewDone 通知订阅者。
测试：Rust quick.rs 新增 review_status_is_quiet_mark（cargo test 9 例全过）；web reviewStatus.test.ts 3 例；pnpm verify 全绿（首屏 JS 166.9KB / CSS 13.6KB）。
偏差：TrayIcon 无法取回菜单项，状态变化时重建托盘菜单（set_menu）；状态为设备本地记录，不跨设备同步。
