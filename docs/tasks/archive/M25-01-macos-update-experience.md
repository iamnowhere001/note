# M25-01 · macOS 应用内更新逻辑与产品体验极致优化

何时读我：改桌面端更新检查/下载/安装/重启链路、`note://update-progress` 事件、更新横幅与设置 › 关于的更新区、`latest.json` 的 `notes` 生成时。上游：ADR-0019（`docs/adr/0019-macos-in-app-update.md`，含 M25-01 增补）、`docs/release.md`、`apps/desktop/AGENTS.md`、`apps/web/AGENTS.md`。

## 目标
把 macOS 应用内更新从「能跑通」打磨成可预期、可中止、可解释、不打扰的完整体验：后端下载复用检查结果、互斥、可取消、有超时、区分下载/安装阶段、错误分类；前端状态机与 hook 支持回退/节流/回前台重查/重启后确认；横幅与设置 › 关于展示进度、速度、剩余时间、更新内容分组、分类错误建议；发布清单的 `notes` 来自 CHANGELOG 对应版本段。

## 非目标
不改同步协议、SQLite schema、更新源与签名机制；不新增 Rust/前端运行时依赖（取消用 `tauri::async_runtime::channel` + 手写 `poll_fn` 赛跑）；不改 Apple 签名/公证路线；不做增量更新或后台静默安装。

## 验收标准（可测）
- [x] Rust `update.rs`：`UpdateState` 缓存 `pending: Option<Update>` 与下载互斥槽 `cancel`；`update_download` 复用检查结果，无缓存补查，已最新返回 `UpToDate`，并发返回 `Busy`；`update_cancel` 触发取消并返回 `Cancelled`；`build_updater` 配置连接 15s/读 30s 超时、检查总超时 15s；`should_emit_progress` 节流（已知总长每 1%，未知总长首块即发之后每 256KB）；错误映射 `UpdateErrorCode`（network/unsupported/signature/permission/disk/busy/install/unknown）；`update_restart` 先 `window_state::flush` 再重启；9 个单测
- [x] `lib.rs` 注册 `UpdateState` 与 `update_cancel`；进度事件 `note://update-progress` 载荷 `{downloaded, total, stage: 'downloading' | 'installing'}`；下载结果为 `{status:'installed', version} | {status:'upToDate'} | {status:'cancelled'}`
- [x] `domain/about/update.ts`：phases 含 `installing`/`cancelling`；结构化 `error{stage, code}`、`publishedAt`、`speedBps`（EMA）、`progressAt`、`checkedAt`、`installed` 一次性确认；`download-progress` 单调不回退、`download-up-to-date` 回 latest、`download-cancelled` 回 available、`download-done` 可带新版本号、recheck 失败回退 available；`updateEtaSeconds` 与 `toUpdateErrorCode`；`update.test.ts` 覆盖
- [x] `domain/about/releaseNotes.ts`：`parseReleaseNotes` 按 `### Added/Changed/Fixed/...` 分组并清洗 Markdown（+测试）
- [x] `hooks/useDesktopUpdate.ts`：启动延迟 1200ms 检查、回前台与每 4h 按 `note.update.lastCheckAt` 节流重查、监听 installing 阶段、安装成功写 `note.update.pending`、启动比对 `__NOTE_VERSION__` 弹一次性「已更新到 vX」、`consumeInstalledNotice`/`dismissInstalledNotice`
- [x] `UpdateBanner.tsx`：更新内容摘要、进度条（`role=progressbar` + `aria-valuetext`）、大小/速度/剩余、取消下载/后台下载、安装中（管理员密码提示）、就绪（立即重启/下次启动生效）、失败分类建议+重试、重启后确认可展开更新内容；读屏仅播报阶段变化
- [x] `SettingsAbout.tsx`：打开不再强制检查（非 force 仅 idle）；下载中/安装中/就绪/失败文案与进度条、取消按钮、上次检查相对时间、发布时间、更新内容先示 3 条可展开
- [x] 文案只从 `copy.ts`（新增 `update*` 键与 `updateErrorDesc`/`updateNotesMore`）、`copyTemplates.ts`、`settingsCopy.ts` 取；`copy.test.ts` / `settingsCopy.test.ts` 覆盖
- [x] `scripts/release-lib.mjs` 新增 `manifestNotes(changelog, version)`（缺失/空白回退 `Note vX`），`release.mjs` 写入 `latest.json.notes`；`release-lib.test.mjs` 断言
- [x] `e2e/desktop-update.spec.ts` 7 例：发现新版本与展开内容、下载→取消→重试→后台→安装中→就绪→重启、下载失败分类重试、安装失败、已是最新/检查失败不打扰、关于页下载中取消、重启后「已更新」确认
- [x] `pnpm verify` 全绿（首屏 JS 169.1/200KB、CSS 13.8/15KB）；`pnpm --filter @note/web test` 59 文件 326 例全过；`cargo test --lib` 全过（含 update 9 例）

## 涉及文件（预期）
`apps/desktop/src-tauri/src/update.rs`、`apps/desktop/src-tauri/src/lib.rs`、`apps/web/src/domain/about/update.ts`（+测试）、`domain/about/releaseNotes.ts`（+测试）、`hooks/useDesktopUpdate.ts`、`components/UpdateBanner.tsx`、`components/SettingsAbout.tsx`、`design/{copy,copyTemplates,settingsCopy}.ts`（+测试）、`scripts/{release-lib,release}.mjs`、`scripts/release-lib.test.mjs`、`e2e/desktop-update.spec.ts`、`docs/adr/0019-macos-in-app-update.md`、`docs/release.md`、`apps/desktop/AGENTS.md`、`apps/web/AGENTS.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：安装阶段 macOS 会在主线程弹管理员授权框，取消只对下载阶段生效；下载与安装共用同一个 `Update` 实例，失败/取消后的缓存清理时机影响重试能否拉到最新清单；`latest.json.notes` 依赖 CHANGELOG 的版本段标题格式（`## [x.y.z]`），发版脚本 `bump` 归档后需保持一致；E2E 用注入的假 Tauri 壳，真机签名校验与替换 `.app` 仍需发版实测。

## 实际改动与偏差

完成：更新后端加入会话缓存/互斥/可取消/超时与下载-安装分阶段（进度节流）、错误分类 {code,detail}，重启前 flush 窗口几何；前端重做状态机（installing/cancelling、速度/ETA、发布说明分组）与 hook（启动延迟检查、回前台/每 4h 节流、重启后确认），重写更新横幅与设置›关于（进度/取消/后台/分类建议/更新内容）；发版脚本 latest.json.notes 改取 CHANGELOG 版本段。
；偏差：取消仅下载阶段（安装阶段可能弹系统授权框）；新增 update_cancel 命令、进度事件 stage 字段与错误结构（ADR-0019 已增补）；取消竞速用 tauri::async_runtime::channel + poll_fn，不新增依赖；共享文件与并发设置重构合流。
；验证：cargo test --lib 全过（update 9 例）；web 单测 59 文件 326 例；新增 e2e/desktop-update.spec.ts 7 例全过；pnpm verify 全绿（JS 169.1/200KB、CSS 13.8/15KB）；9 张浅色截图目检通过。
