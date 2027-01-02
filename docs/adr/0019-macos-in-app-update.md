# ADR-0019 · macOS 应用内更新（Tauri updater + GitHub Releases manifest）

状态：采纳（2026-12-20，用户明确要求「macOS 端支持应用内更新，启动应用检测更新，下载更新，重启即更新」）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
M5-04 把 Tauri updater 列为待拍板项（需新增运行时依赖 + 签名密钥），当时只保留「检查服务器版本 → 跳转项目主页下载」的提示。用户现在明确要求应用内完成更新闭环：启动时检测、应用内下载安装、重启即更新。约束：不改协议 / SQLite schema / 同步状态机，不破坏「本地优先、离线可用」，失败不丢数据、不打断输入。

## 决策
1. **引入 `tauri-plugin-updater`（Rust crate 2.14.1，默认特性 rustls + tar/flate2）**，不引入前端 `@tauri-apps/plugin-updater` 运行时依赖；更新协议与界面走应用自有 Tauri 命令（`apps/desktop/src-tauri/src/update.rs`）：`update_check`（返回新版本信息）、`update_download`（下载 + 校验 + 原地替换 `.app`，进度通过 `note://update-progress` 事件推送）、`update_restart`（`AppHandle::restart`）。
2. **更新源为 GitHub Releases**：`plugins.updater.endpoints = ["https://github.com/iamnowhere001/note/releases/latest/download/latest.json"]`；`bundle.createUpdaterArtifacts = true` 产出 `Note.app.tar.gz` 与 `.sig`；`scripts/release.mjs` 生成 `latest.json`（`platforms.darwin-aarch64.{signature,url}`）。
3. **真实性靠 minisign 密钥对**，与 Apple 代码签名解耦：私钥默认在发布机 `~/.tauri/note.key`（不入库，CI 用 `TAURI_SIGNING_PRIVATE_KEY`），公钥写入 `tauri.conf.json > plugins.updater.pubkey`。即使应用仍为 ad-hoc 未公证签名，更新包仍必须通过内置公钥校验才会安装；Apple 公证仍按 M5-04 走待拍板路线 B。
4. **前端状态机纯函数化**（`apps/web/src/domain/about/update.ts` 的 `updateReducer` / `updateProgressPercent`），IPC 与模块级 store 在 `hooks/useDesktopUpdate.ts`；主窗口启动时自动检查一次（失败静默），发现新版本显示顶部横幅：下载更新（进度条）→「立即重启」；「稍后」只收起横幅。设置 → 关于展示同一状态并支持手动检查/下载/重试/重启。
5. **数据安全**：更新只替换应用包，本地库位于 `~/Library/Application Support/com.note.desktop` 不受影响；下载失败/校验失败保留旧版本并在横幅提供「重试下载」；`/Applications` 无写权限时由插件弹出系统授权框。

## 与既有约定 / 文档的偏差
- 依赖红线（「不新增运行时依赖」）由用户本轮明确需求批准：新增 Rust crate `tauri-plugin-updater`（仅桌面端，不进 Web 首屏 bundle；代价是桌面二进制体积增加，CPU 仅在启动检查与下载时占用，可忽略）。
- M5-04 的「自动更新待拍板」状态由本 ADR 收口；`docs/release.md` 的接入清单改为实际操作说明；Apple Developer 签名/公证仍待拍板。
- 桌面端设置 → 关于的「检查更新」不再对照已连接服务器版本，改为直接查询 updater 更新源。

## 后果
- 发布流程多一步：`pnpm desktop:release` 后把 `Note.app.tar.gz`、`.sig`、`latest.json`、dmg、`SHA256SUMS.txt` 上传到 GitHub Release 并设为 Latest 正式版。
- 私钥丢失将导致后续版本无法被已安装用户自动更新（需手动发新安装包），因此私钥只放本机/CI secret 并在 `docs/release.md` 写明。
- GitHub 在部分网络环境可能不可达：检查失败静默、下载失败可重试，不影响本地记录与同步。
## 增补（M25-01，2026-12-21）：更新链路逻辑与体验优化

决策 1、4 的实现细节按下述收紧，其余不变：

1. **会话缓存与互斥**：`UpdateState` 持有 `pending: Option<Update>` 与 `cancel: Option<Sender<()>>`。`update_check` 把查到的 `Update` 存入 `pending`；`update_download` 复用缓存，无缓存才补查，已是最新返回 `{status:"upToDate"}`（不再静默成功）；已有下载任务返回 `Busy`。下载结束（`installed`/`upToDate`/错误）清空 `pending`，被取消时保留以便「重试」直接续用同版本，手动重新检查会覆盖缓存。
2. **可取消与超时**：下载在 `update.download()` 与取消信号之间用 `tauri::async_runtime::channel` + `poll_fn` 赛跑（不新增 tokio 依赖），取消后返回 `{status:"cancelled"}`；新增命令 `update_cancel`。`UpdaterBuilder::configure_client` 设连接 15s / 读 30s 超时，检查另加 15s 总超时；下载不设总超时（大包不被截断）。
3. **阶段拆分与进度节流**：先 `update.download()` 再发 `stage:"installing"` 事件再 `update.install(bytes)`；`note://update-progress` 载荷为 `{downloaded, total, stage: "downloading" | "installing"}`。节流规则：已知总长每 1% 发一次；未知总长首个分块即发、之后每 256KB。安装阶段不可取消（macOS 可能在主线程弹管理员授权框，取消只对下载阶段生效）。
4. **错误分类**：新增 `UpdateErrorCode`：`network` / `unsupported` / `signature` / `permission` / `disk` / `busy` / `install` / `unknown`，由 `classify_error()` 把 `tauri_plugin_updater::Error` 映射为 `{code, detail}`；前端 `toUpdateErrorCode()` 兜底并按 code 给出中文处理建议。
5. **重启前落盘**：`update_restart` 先 `crate::window_state::flush(&app)` 再 `app.restart()`，避免同步命令在主线程直接重启跳过 `RunEvent::Exit` 而丢失窗口几何。
6. **前端状态机与节奏**：phases 增加 `installing` / `cancelling`，错误改为 `{stage, code}`，新增 `publishedAt` / `speedBps`(EMA) / `progressAt` / `checkedAt` / `installed`；进度事件单调不回退。启动延迟 1200ms 首次检查（失败静默），回前台与每 4h 按 `note.update.lastCheckAt` 节流复查；安装成功写 `note.update.pending`，下次启动比对 `__NOTE_VERSION__` 弹一次「已更新到 vX」确认。设置 › 关于打开时不再强制检查（非 force 且仅 idle 时检查）。
7. **更新说明入清单**：`scripts/release-lib.mjs` 的 `manifestNotes(changelogSrc, version)` 从 `CHANGELOG.md` 对应 `## [x.y.z]` 段生成 `latest.json.notes`（缺失或空白回退 `Note vX`），前端 `domain/about/releaseNotes.ts` 按小标题分组渲染。

## 增补（M33-01，2026-12-21）：更新提示改为顶栏按钮 + 弹层

更新提示不再占用正文上方的整条横幅（长条打断内容且在小窗/窄窗里挤压布局），改为顶栏右侧的紧凑按钮，点击展开锚定弹层：
1. **按钮即状态**：`有新版本`（金色圆点）→ `下载中 42%`（底边进度线，关闭弹层后保留）→ `正在安装…` → `重启更新`（墨色主按钮）→ `更新失败`（危险色，点击重试）；重启后一次性确认显示 `已更新到 vX`，在弹层里「知道了」清除。状态机、IPC 与设置 › 关于不变。
2. **弹层内容与操作**：标题/说明/更新内容（可滚动）、进度条（`role=progressbar` + `aria-valuetext`）、大小/速度/剩余；主操作在右（下载更新 / 立即重启 / 重试下载），次操作在左（稍后 / 下次启动生效 / 取消下载）。关闭弹层（×/Esc/点外部）不打断下载，可在设置 › 关于继续查看或取消；「稍后 / 下次启动生效」才收起顶栏按钮。
3. **可访问性**：按钮 `aria-haspopup="dialog"` + `aria-expanded` 关联弹层，Esc 关闭并归还焦点，外部点击/失焦关闭；读屏只播报阶段标题（不随百分比反复打断），进度细节由进度条 `aria-valuetext` 提供。
