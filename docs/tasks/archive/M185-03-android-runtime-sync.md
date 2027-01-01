# M185-03 · Android 运行时能力层 + 同步接入（C1）

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：实现或调整 Android 端平台判定、桌面专属能力门控、设备名/平台文案、MediaStore 导出与同步 origin 切换时。上游：ADR-0067、`docs/design/android-mobile-plan.md` §1.3–§1.4、§2.3、C1 验收。

## 目标

1. 新增 `apps/web/src/app/runtime.ts`：`RuntimePlatform`（web / macos / windows / other / android）+ 纯函数 `detectRuntime(hasTauri, ua)` + 能力表（localIpc / desktopShell / androidShell / tray / updater / captureWindow / dictation / mediaStoreBackup）；`markRuntime` 在 Android 写 `data-platform='android'`，`SettingsPlatform` 增 `'android'`。
2. 桌面专属调用全部改走能力层并加显式门控与单测：更新检查、深链、快捷记录收件箱 / 快捷键、托盘回顾标记、听写、右键守卫、PWA 注册；回顾提醒在 Android 回退应用内轻提示。
3. Android 走桌面同款同步：设备名上报「Android 手机」（platform `android`，设备列表归 phone 图标 + 文案）、Bearer token 存取、`db_init` 换 origin 重开库（登录并入本机卡片 / 断开回 local）。
4. 导出备份（全量 ZIP / Markdown / 文档）在 Android 经 `save_backup` 落 MediaStore `Downloads/note`，提示「已保存到『下载/note』」且不显示「打开所在位置」；关于页显示「Android 客户端 · vX」，本地模式文案「数据只保存在这台手机上」。

## 非目标

不做底部输入坞 / 输入面板 / 返回键 / 状态栏主题 / haptics / 回看 chips / 长按多选（C2，M185-04）；不做分享 intent / 快捷方式 / 本地通知 / GitHub 更新横幅（C3）；不动桌面端视觉与交互；不改协议与 Worker。

## 验收标准（可测）

- [x] `runtime.test.ts`：`detectRuntime` 覆盖 web / macOS / Windows / Android / 未知桌面；能力表逐平台断言（Android 无 updater/tray/dictation，有 localIpc/mediaStoreBackup）
- [x] 被门控的桌面 hook 各有一条单测证明 Android 壳下不发 IPC / 不注册副作用（更新、深链、快捷记录、托盘、听写、回顾提醒通道）
- [x] `deviceName()` Android 壳返回「Android 手机」、`devicePayload().platform==='android'`，桌面/网页保持原值；`devicePlatformLabel('android')` 与 `deviceKindOf('android')==='phone'`
- [x] 关于页在 Android 显示「Android 客户端 · v0.2.3」；设置左栏本地模式与存储页文案按 Android 取手机文案
- [x] 导出备份 Android 走 MediaStore `Download/note`（Kotlin `NoteStoragePlugin` 写入 + Rust 单测覆盖 base64 / 文件名净化 / 路径回显；toast 走 `savedExportNotice` 且无「打开所在位置」动作；真机落盘待 C2 顺带确认）
- [x] `pnpm verify` 全绿（含 `apps/mobile` cargo test / clippy 如有改动）

## 涉及文件（预期）

新增：`apps/web/src/app/runtime.ts`、`runtime.test.ts`；修改：`app/desktop.ts`、`app/useAppLocalState.ts`、`app/bootstrap.ts`、`app/settingsActions.ts`、`app/noteExport.ts`、`app/docsExport.ts`、`app/pwa.ts`、`app/reviewStatusBridge.ts`、`hooks/useDesktopUpdate.ts`、`hooks/useDesktopLinks.ts`、`hooks/useCaptureInbox.ts`、`hooks/useCaptureShortcut.ts`、`hooks/useReviewReminder.ts`、`capture/dictation.ts`、`api/http.ts`、`api/accountApi.ts`、`design/platformCopy.ts`、`design/settingsCopy.ts`、`design/copy*.ts`、`components/settings/*`、`domain/prefs/deviceOrder.ts`、`apps/mobile/src-tauri/src/{lib.rs,mobile.rs}`、`gen/android/.../MainActivity.kt`。

## 规模 / 风险

- 约 25 文件、约 700–900 行（含测试与 Kotlin/Rust）。
- 风险：Tauri Android 移动插件（Kotlin `@TauriPlugin` + Rust `PluginHandle::run_mobile_plugin`）线程模型必须走 `spawn_blocking`，避免主线程死锁；无真机时 MediaStore 写入无法端到端验证（以构建 + 单测 + 代码审查交付，真机项留 C2 验收）。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run`（新增 `runtime.test.ts` 4、`exportToast.test.ts` 2、`httpDevice.test.ts` 3、`androidPlatformCopy.test.ts` 3、`desktopGates.test.ts` 2，改 `useReviewReminder.test.ts`）；`pnpm check` 14 tasks 全绿。
- Rust：`cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml` 7 passed（新增 `base64_matches_standard_vectors`、`safe_file_name_strips_paths_and_controls`）；`cargo clippy --all-targets -- -D warnings` 与 `--target aarch64-linux-android` 均 0 告警。
- 构建：`pnpm --filter @note/mobile run android:build` 成功（56s），`app-universal-release.apk` 12.5MB，dex 内含 `NoteStoragePlugin`；SHA-256 `f1ce0147…11b7cfa`。
- 质量门：`pnpm verify` 18.2s VERIFY_OK（guards / check / docs-facts / build / budget 等 15 步）。

## 实际改动与偏差



- `api/http.ts` / `accountApi.ts` 按分层守卫只允许依赖 `app/tauri.ts`：能力查询从 `app/tauri.ts` 转出，避免 api → app/runtime 反向依赖。
- `RuntimePlatform` 在方案四值外保留 `'other'`（未知桌面，沿用 `detectDesktopPlatform` 语义），桌面能力归 desktopShell。
- 导出 `MediaStore` 真机落盘未验（无设备）：APK 已构建且 dex 含插件类，路径/权限逻辑为 Android 10+ 标准 MediaStore 写法，C2 真机验收时顺带确认。
- 同步沿用桌面分支（`isDesktop = store.kind==='desktop'`，Android 复用 `DesktopNoteStore`），未改协议与 Worker：设备 `platform` 上报 `android`，Worker schema 为 `z.string().min(1).max(32)` 无需变更。
新增 runtime 能力层（detectRuntime / 能力表 / android 平台），桌面专属 hook 全部能力门控并补单测；Android 设备名 / 文案 / 关于页 / 导出提示按平台分支；save_backup 经 Kotlin NoteStoragePlugin 落 MediaStore Downloads/note，APK 构建通过。
