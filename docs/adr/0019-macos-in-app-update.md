# ADR-0019 · macOS 应用内更新（Tauri updater + GitHub Releases manifest）

状态：采纳（2026-12-20，用户明确要求「macOS 端支持应用内更新，启动应用检测更新，下载更新，重启即更新」）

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