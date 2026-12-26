# M103-02 · Windows 桌面端运行时适配（Rust 壳 + 前端平台文案）

档位：L（跨 Rust 壳 / Web 前端 / 打包配置 ≥ 2 层，且含新增运行时依赖决策）
何时读我：实现或评审 Windows 桌面端运行时体验时。上游：`docs/adr/0010-desktop-quick-capture.md`、`docs/adr/0014-voice-note-system-dictation.md`、`docs/adr/0019-macos-in-app-update.md`、`ADR-0059`（单实例依赖，已提交）；依赖：M103-01（Windows 构建与发布链路，已完成）；后续：M103-03（下载文案与 README）。

## 目标
让 M103-01 产出的 Windows NSIS 包达到可日常使用：单实例与深链唤醒、导出落盘与资源管理器定位、剪贴板/提醒/听写在 Windows 上有明确行为、原生菜单与托盘、窗口外观不串 macOS 假设；macOS 现有体验不回归。

## 非目标
不做 Windows 下载文案与 README 下载段（归 M103-03）；除单实例插件外不引入新运行时依赖（原生通知/剪贴板若需新依赖另开 ADR）；不改同步与 SQLite schema；不做 Windows 代码签名/公证；不做 Windows 原生听写。

## 现状缺口（开工时按代码复核）
- 系统集成 `src/quick/system.rs`：`read_clipboard_text` / `reveal_in_finder` / `show_notification` / `dictation_control` 在非 macOS 均为桩（返回 `None` 或 Err）。
- 导出 `lib.rs::save_backup`：直接读 `HOME` 找 `Downloads`，Windows 没有 `HOME`，导出会失败。
- 单实例：未接 `tauri-plugin-single-instance`；Windows 再次启动会开第二进程、双托盘，并可能对同一 SQLite 双写。
- 深链 `src/quick/deeplink.rs`：`tauri-plugin-deep-link` 在 Windows 由系统拉起新实例并传 URL 参数，需要单实例插件（启用 `deep-link` feature）把 URL 转给已运行实例；NSIS 是否写入 `note://` 注册表须实测。
- 菜单 `src/menu.rs`：全是 macOS 预定义项（服务 / 隐藏其他 / 全部显示）和「缩放」等 mac 文案；Windows 需独立菜单，同时保留编辑菜单（WebView2 撤销/复制/粘贴）。
- 托盘 `src/quick/tray.rs`：`tray-template.png` + `icon_templated` 在 Windows 深色任务栏不可见；`set_review_status` 调 `set_title`（Windows 不支持，返回 Err 给前端）；左键切换小窗是 macOS 菜单栏习惯。
- 前端：`app/desktop.ts` 只分 `macos` / `other`；`dictationAvailable()` 只看 `isTauri()`，Windows 也会显示「按住说话」；`copy.ts` / `settingsCopy.ts` / `settingsSyncCopy.ts` 有「访达」「⌘」「🌐 键两次」等 mac 文案。
- 窗口与更新：`titleBarStyle` / `hiddenTitle` / `acceptFirstMouse` 是 macOS 选项；capture 透明圆角 + 阴影 + 失焦隐藏 + 高度锚点需在 Windows 验证；updater 的 Windows NSIS 静默安装与重启需在已安装包上实测。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 单实例接入：按 ADR-0059 新增 `tauri-plugin-single-instance`（`deep-link` feature，仅桌面 Rust）并注册在最前，回调聚焦主窗；深链参数交由现有 `on_open_url` / `handle_deep_link` | `Cargo.toml`、`Cargo.lock`、`lib.rs` | `cargo test`；Windows 二次启动/冷热深链实测 | ADR-0059 |
| 2 | 路径与系统集成：`save_backup` 改用 Tauri `download_dir()` → `home_dir()` 回退（不再读 `HOME`）；Windows `reveal` 用 `explorer /select,`；剪贴板用 PowerShell `Get-Clipboard` 并静默失败回退（不阻塞小窗）；提醒在 Windows 直接走应用内轻提示；`dictationAvailable()` 仅 macOS 为真并隐藏设置项；文案按平台切换 | `lib.rs`、`quick/system.rs`、`app/desktop.ts`、`capture/dictation.ts`、`hooks/useReviewReminder.ts`、`design/copy.ts`、`design/settingsCopy.ts`、`design/settingsSyncCopy.ts`、相关单测 | Rust 纯函数单测（目录解析/重名后缀）；vitest（平台判定/文案）；Windows 实测导出与定位 | 步 1（可并行开工） |
| 3 | 菜单与托盘：`menu.rs` 按平台建菜单（Windows：文件/编辑/视图/窗口，去掉 mac 专属项与「缩放」）；托盘 Windows 用彩色应用图标、左键打开主窗、右键菜单；`set_title` 仅 macOS 调用 | `src/menu.rs`、`src/quick/tray.rs`、`lib.rs` | Rust 单测；Windows 浅/深任务栏与菜单快捷键实测截图 | — |
| 4 | 窗口与外观：`markRuntime` 增加 `windows` 平台态；确认主窗原生标题栏无 mac 留白/拖动条；快捷小窗透明圆角/阴影、失焦隐藏、高度锚点、多屏与 DPI 缩放（100%/125%/双屏负坐标）验证 | `app/desktop.ts`、`styles/desktop.css`、`quick.rs`、`tauri.conf.json`（如需） | Windows 11 截图 + 人工清单；macOS 回归（截图/现有 E2E） | — |
| 5 | Windows 端到端验收：安装 → 二次启动单实例 → 深链（冷/热）→ 全局快捷键小窗 → 导出文件定位 → 应用内更新一次 → 卸载后数据保留；macOS 基础回归 + `pnpm verify` | 验证记录与卡尾偏差 | Windows 实机/VM + macOS `pnpm verify` + Windows runner `cargo test`/clippy/tsc | 步 1–4 |

## 验收标准（可测）
- [ ] 已按 ADR-0059 接入 `tauri-plugin-single-instance`，只进桌面 Rust 依赖；Windows 重复启动聚焦已有主窗，不产生第二进程/第二托盘；macOS 打包与启动不回归
- [ ] `save_backup` 不再读 `HOME`，用 Tauri 路径解析（Downloads → 主目录回退）；纯函数单测覆盖缺 Downloads、重名 `-1/-2`；Windows 导出 zip/json 落到系统 Downloads（含重定向）且可定位；macOS 原行为不变
- [ ] Windows 系统集成行为明确：资源管理器 `/select` 定位导出文件；剪贴板预填可用或安静跳过且不阻塞小窗显示；每日回顾提醒落到应用内轻提示且不报错；Windows 快捷小窗与设置不显示语音便签，macOS 保留；对应 vitest 用例通过
- [ ] Windows 菜单与托盘原生化：无「服务 / 隐藏其他 / 缩放」等 mac 项，编辑菜单快捷键在编辑器可用；托盘彩色图标浅/深任务栏可见，左键打开主窗，右键菜单（今日回顾状态 / 打开主窗口 / 快捷记录 / 退出）可用；`set_review_status` 在 Windows 不因 `set_title` 报错
- [ ] 主窗 Windows 原生标题栏无 mac 留白/拖动条；快捷小窗在 100%/125% 缩放与双屏（含负坐标）下出现在鼠标所在屏右上角，透明圆角/阴影无黑边、失焦隐藏与高度自适应无跳动（Windows 11 截图 + 人工清单）
- [ ] `note://` 深链在安装包上冷启动与已运行两种场景都只保留一个实例并正确预填/定位；应用内更新在 currentUser 安装包上完成一次下载 → 校验 → 静默安装 → 重启；`pnpm verify` 全绿，Windows runner 上 `cargo test` / clippy / tsc 通过

## 开工前需确认（必要说明）
1. **新增运行时依赖**：`tauri-plugin-single-instance`（Tauri 官方插件，启用 `deep-link` feature）需用户批准并先提交 ADR；它是 Windows 深链与单实例同时成立的必要条件。若不批依赖，则 Windows 暂不承诺单实例/深链唤醒。
2. **零新依赖的系统集成默认策略**：剪贴板用 Windows 自带 PowerShell `Get-Clipboard`；提醒在 Windows 直接使用应用内轻提示（不接系统 Toast）。若要求原生 Toast 或低延迟剪贴板 API，需另批依赖。
3. **语音便签**：Windows 不做系统听写集成（隐藏入口）；如要接入 Win+H 或本地 ASR 另开卡。
4. **验收环境**：本机 macOS 只能跑单测、`cargo test` 与 mac 回归；Windows 运行时验收需 Windows 11 实机、UTM Windows 11 ARM（x64 模拟或本地 arm64 debug 包）或临时云 Windows，取不到的项在卡尾如实写「未取得 + 原因」。

## 涉及文件（预期）
`apps/desktop/src-tauri/Cargo.toml`、`src/lib.rs`、`src/menu.rs`、`src/quick.rs`、`src/quick/system.rs`、`src/quick/tray.rs`、`src/quick/deeplink.rs`、`apps/web/src/app/desktop.ts`、`capture/dictation.ts`、`hooks/useReviewReminder.ts`、`design/copy.ts`、`design/settingsCopy.ts`、`design/settingsSyncCopy.ts`、`styles/desktop.css`、相关单测、`docs/adr/00xx`、`docs/release.md`、`apps/desktop/AGENTS.md`、`CHANGELOG.md`。

## 规模 / 风险
约 18–22 文件 / 约 700–1000 行。风险：高——Windows 运行时行为只能在 Windows 实测；单实例与深链涉及依赖审批；透明小窗/托盘/菜单存在平台渲染差异；updater 静默安装需已安装包与真实 Release 清单才能闭环。

## 实际改动与偏差


- 实现：新增 `tauri-plugin-single-instance`（2.5.5，`deep-link` feature，仅桌面 Rust；ADR-0059）并注册在 `tauri-plugin-deep-link` 之前，回调 `quick::show_main`；`save_backup` 改 Tauri `download_dir()` → `home_dir()` 并拆出纯函数与单测；`quick/system.rs` 增加 Windows 剪贴板（PowerShell `Get-Clipboard`，无窗口、UTF-8、5000 字截断）、`explorer /select,` 定位、剪贴板归一化单测；`menu.rs` 平台分支（Windows 文件/编辑/视图/窗口 + 最大化）；`quick/tray.rs` Windows 彩色 `32x32.png` 图标、左键打开主窗、`set_title` 仅 macOS；前端 `app/desktop.ts` 增加 `detectDesktopPlatform` / `isWindowsDesktop` / `revealActionLabel`，`dictationAvailable()` 仅 macOS，`useReviewReminder` 增加 `reminderChannel`（Windows 桌面走应用内轻提示），`SettingsReview` 桌面端不显示浏览器通知授权行，`copy.ts` 增加 `captureHintWin` / `revealInExplorer`，导出调用改用平台定位文案；文档更新 `apps/desktop/AGENTS.md`、`docs/release.md`、`update.rs` 注释。
- 验收证据：`cargo test`（桌面端）29/29 通过（含 `backup_dir_prefers_downloads_then_home`、`backup_target_path_avoids_overwrite`、`clipboard_text_is_normalized_and_bounded`）；新增/更新 vitest：`src/app/desktop.test.ts`（平台判定/资源管理器文案）、`src/capture/dictation.test.ts`（Windows 标记下无语音便签、macOS 可用）、`src/hooks/useReviewReminder.test.ts`（提醒通道）、`copy.test.ts` / `platformCopy.test.ts` 均通过；`pnpm check`（12 任务 + oxlint）通过；`pnpm --filter @note/desktop exec tauri build --debug --no-bundle` 构建成功；临时 Windows 交叉检查 crate（`cargo check --target x86_64-pc-windows-msvc`）验证 `menu.rs` / `tray.rs` / `system.rs` / `single-instance` 注册 API 在 Windows 目标下可编译通过。
- 偏差（未取得）：本机无 Windows 实机/VM，也未在 GitHub Windows runner 上运行，因此以下实际运行项未实测：Windows 安装包上重复启动单实例与 `note://` 冷/热深链、资源管理器定位、PowerShell 剪贴板、托盘浅/深任务栏可见性、快捷小窗透明圆角/DPI/多屏、应用内更新静默安装与重启、卸载保留数据；macOS 仅做 debug 无打包构建与单测，未做完整 `.app` 启动/更新回归。`SettingsReview` 同步隐藏了 macOS 桌面端的浏览器通知授权行（桌面提醒本就不依赖它，改由系统通知/应用内轻提示承担）；其余验收项逻辑与单测已覆盖，Windows GUI 证据留待 v0.2.1 首包与 Windows 环境补验。
Windows 运行时适配落地：单实例/深链、导出路径与资源管理器定位、剪贴板、菜单/托盘与前端平台文案；Rust 29 测 + vitest + pnpm check + debug 构建 + Windows 目标交叉检查通过。Windows 实机 GUI 与更新未取得，见卡尾偏差。
偏差：验收未勾 6 项（--force 收尾，未勾项见验收清单）
- v0.2.1 首次真实 Windows runner 构建补验：`windows-latest` 编译报 `AppHandle::show()`（`quick.rs`）与 `RunEvent::Reopen`（`lib.rs`）在 Windows 不存在，两者均为 macOS 专属 API，已加 `#[cfg(target_os = "macos")]` 门控；本机 `cargo check` 复验通过，并由 GitHub Actions Windows 工作流复跑验证。
