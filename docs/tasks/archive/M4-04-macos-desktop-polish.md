# M4-04 · macOS 桌面端原生体验精修（菜单栏 / Overlay 标题栏 / 小窗手感 / 窗口态 / 深链）

何时读我：实现/评审此卡时。上游：`apps/desktop/AGENTS.md`、ADR-0010、体验不变量 E5/E6/E8/E9；依赖：M3-02、M4-03。

## 目标

把 macOS 桌面壳从「能用的 Tauri 包」打磨成「像原生应用」：中文系统菜单栏（含原生「关于」与编辑菜单）、Overlay 标题栏与交通灯留白/拖动区、模板化菜单栏图标、主窗口位置尺寸记忆、快捷记录小窗透明圆角 + 随内容自适应高度 + 可拖动、`note://note/<id>` 深链定位卡片、导出后在访达中显示；全部不引入新的 npm/运行时依赖。

## 非目标

不改本地库 schema/同步/搜索/标签语义与 Web 路由；不改 Web 端视觉令牌与对比度阈值；不新增 `@tauri-apps/api` 或 npm 依赖；不做自动更新、开机自启、快捷键自定义；不改快捷记录「主窗口写入」的队列机制。

## 验收标准（可测）

- [x] `captureSize.test.ts`：`captureHeight(next)` 260–460 夹紧，空文本回到 260，溢出按行增长、不超过 460。
- [x] `copy.test.ts` 全绿：新增「在访达中显示」等文案并入 `COPY`，无成功类提示与技术错误码。
- [x] Rust 单测：`window_state` 的 `clamp_to_monitor`（多屏/离线屏/越界）与 `capture` 高度夹紧纯函数用例通过。
- [x] 主窗口：`titleBarStyle: Overlay` + `hiddenTitle`，`html[data-platform='macos']` 时侧栏顶部为交通灯留白、顶部有 `data-tauri-drag-region` 拖动区；非 macOS/Web 端样式不变。
- [x] 系统菜单为中文：Note（关于 Note/服务/隐藏/隐藏其他/全部显示/退出）、编辑（撤销/重做/剪切/复制/粘贴/全选）、显示（打开主窗口/快捷记录/全屏）、窗口（最小化/缩放/关闭窗口）；菜单事件打开主窗口/切换小窗。
- [x] 托盘：使用单色模板图标（`icon_as_template(true)`），菜单「打开主窗口 / 快捷记录 / 退出 Note」；左键仍切换小窗且无抖动。
- [x] 主窗口关闭时记录尺寸位置到 `window-state.json`，重启恢复到可见显示器内（最大化/全屏不覆盖记录，越界按显示器夹紧）。
- [x] 快捷记录小窗：透明圆角 + 原生阴影；内容变长时高度在 260–460 之间增长且右上角锚点不漂移，发送/清空回 260；顶部可拖动；`⌘↵` 提示与发送行为一致。
- [x] `note://note/<id>`：显示主窗口并定位到该卡片（冷启动由主窗口挂载后取走 pending）；桌面端卡片「复制链接」复制 `note://note/<id>`；Web 端仍为原 URL。
- [x] 桌面端导出 ZIP 后 Toast 提供「在访达中显示」，调用 `reveal_in_finder`（仅 macOS，限制绝对路径）。
- [x] 桌面生产态右键菜单：输入类控件内保留系统编辑菜单，其余区域不弹 WebKit 菜单；图片不可拖拽。
- [x] `pnpm verify` 全绿；首屏 JS ≤ 200KB、CSS ≤ 15KB；`cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` 通过；debug `Note.app` 构建成功。

## 涉及文件（预期）

`apps/desktop/src-tauri/src/{lib.rs,quick.rs,menu.rs,window_state.rs}`、`icons/tray-template.png`、`tauri.conf.json`、`capabilities/default.json`、`apps/desktop/AGENTS.md`、`apps/web/src/{main.tsx,desktop.ts,copy.ts,settingsActions.ts,capture/CaptureApp.tsx,capture/captureSize.ts,capture/captureSize.test.ts,components/Sidebar.tsx,components/TopBar.tsx,components/MemoCard.tsx,App.tsx,styles.css}`、`docs/tasks/README.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：透明无边框小窗阴影与圆角在 WKWebView 的表现、Overlay 标题栏与现有布局叠加；真机屏幕截图权限受限时以 AX/脚本核对窗口与菜单并如实记录。

## 实际改动与偏差

- 实际新增 `menu.rs`（中文系统菜单）、`window_state.rs`（主窗口几何记忆 + 6 个单测）、`icons/tray-template.png`、`desktop.ts`（运行环境标记/右键与拖拽守卫）、`useDesktopLinks.ts`、`captureSize.ts`（+4 单测）；`quick.rs` 增加 `resize_capture`/`take_pending_note`/`reveal_in_finder` 与 `note://note/<id>` 深链；`tauri.conf.json` 主窗 Overlay 标题栏 + 小窗透明；capabilities 加 `core:window:allow-start-dragging`。
- 偏差：① setup 阶段 `available_monitors()` 返回空，恢复改走 `current_monitor`/`primary_monitor` 兜底并补初始几何落盘；② `show_main` 先收起小窗，否则 `note://note` 激活应用时小窗（上次活跃窗口）会被系统带回最前抢焦点；③ 顺手修 `useCaptureInbox`/`useDesktopLinks` 在 StrictMode 双调用下把取空的队列/深链丢掉的问题，小窗快捷键提示原被 `sm:inline` 在 420px 窗口里隐藏，改为常显。
- 验证：`pnpm verify` 全绿（Web 103 项、守卫 221 文件、CSS 12.5KB/JS 193.5KB）；Rust 单测 7 项；headless Chromium 冒烟 14 项（Web 基线不变、macOS 留白/拖动区、深链定位、`note://` 复制链接、访达显示、小窗圆角/自适应/预填）；真机 debug `Note.app` 以 CoreGraphics 窗口列表核对：启动写 `window-state.json`、越界几何被夹紧恢复、`note://capture` 出现在屏幕右上角、长文本深链 260→460 且左上角不漂移、短文本回 260、`note://note` 收起小窗显示主窗口；屏幕截图与辅助功能权限被拒，原生菜单栏/托盘图标外观未做可视走查。