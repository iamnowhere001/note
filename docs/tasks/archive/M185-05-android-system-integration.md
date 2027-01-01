# M185-05 · Android 系统集成：分享 intent、快捷方式、每日回顾通知与 GitHub 更新检查（C3）

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：实现或调整 Android 端系统入口（分享到 Note / 长按快捷方式 / 每日回顾本地通知 / 打开外链 / GitHub 版本检查 / 分享预填自动展开）时。上游：ADR-0067、`docs/design/android-mobile-plan.md` §1.3、§1.6、C3 验收；依赖：M185-03（运行时能力层）、M185-04（底部输入坞 + 输入面板 + 返回栈）。

## 目标

1. **分享到 Note（文字）**：清单给 `MainActivity` 加 `ACTION_SEND` `text/plain`；`onCreate` / `onNewIntent` 把文本截断到 1 万字暂存 → Rust `take_share_intent` 取一次即清空（Android 走 Kotlin 插件 `takeShareIntent`）→ 前端清洗后 `navigate('#/')` + 预填，底部输入面板自动展开并聚焦；前台来分享经 `window.__noteNativeResume()` 立即落地。
2. **长按图标快捷方式**：`res/xml/shortcuts.xml` 静态 3 项——写一条（`compose`）、每日回顾（`review`）、随机漫步（`random`）；`MainActivity` 读 `note.route` extra → `take_launch_route`（冷启）或 `__noteNativeResume`（热启）→ 前端直达对应入口（写一条回首页并请求打开输入面板）。
3. **每日回顾本地通知**：Android 13+ 运行时申请 `POST_NOTIFICATIONS`（`notification_permission_state` / `request_notification_permission`）；`schedule_review_reminder` 把开关 / 时刻 / 标题正文 / 渠道名写入 SharedPreferences 并用 `AlarmManager.setAndAllowWhileIdle` 定点（Receiver 触发后先排下一天）发本地通知，点按带 `note.route=review` 进 #/review；设置默认关闭，开启时请求权限，设置页展示已允许 / 待允许 / 已拒绝。
4. **打开外链**：Rust `open_url` 只放行 `https://`（Kotlin `Intent.ACTION_VIEW`）；关于页站点 / 仓库链接与更新下载在 Android 走它。
5. **GitHub 版本检查**：前端 `fetch` `releases/latest` 比版本（`judgeUpdate`）→ 仅在 Android 壳启动延迟检查 / 回到前台按 4h 节流复查，遵守「自动检查更新」偏好；有新版本时顶部横幅与设置 › 关于都出现「发现新版本 vX · 去下载」，点按经 `open_url` 打开 Release 页，失败静默（不弹错）。
6. 单测覆盖：分享文本清洗 / 路由清洗 / 原生入口落地 / 外链门控 / 提醒调度与权限 / GitHub 版本解析与检查状态机；Rust `mobile.rs` 纯函数单测；APK 重建与 Kotlin 编译通过。

## 非目标

不做应用内下载安装 APK、小部件、原生语音（C5）；不改桌面端与 PWA（新逻辑收在 `androidShell` 门控下）；不改同步 / 数据口径；不引新 Rust / JS 运行时依赖（外链与通知走自有 Kotlin 插件，不引 `tauri-plugin-opener` / 通知插件）；不改发布脚本与 CI（C4，M185-06）。

## 规模说明

- 为何不拆：分享 / 快捷方式 / 通知点按共用同一条「原生入口 → 暂存 → 页面落地」通道（Kotlin 暂存 + `__noteNativeResume` + Rust `take_*`），拆开会出现各写一套桥的重复与竞态；更新检查与关于页 / 横幅共用同一个状态源。
- 回滚顺序：先撤 `MainActivity.kt` / `ReviewReminderReceiver.kt` / `shortcuts.xml` / 清单与 Rust 命令，再撤 `app/nativeIntents.ts` / `hooks/useNativeIntents.ts` / `app/composeOpenBus.ts` 与 `hooks/useAndroidUpdate.ts`；各 Web 改动均有 `androidShell` 门控，可独立回退。
- 每步验证：纯逻辑全部带 vitest（`nativeIntents` / `androidReview` / `androidUpdate` / `reviewReminder` / `externalLink`）随 `pnpm check`；Rust `cargo test` + `cargo clippy`；Kotlin 编译与 `android:build` APK；`pnpm verify`。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 原生入口暂存：`captureIntent`（ACTION_SEND / note.route）、`__noteNativeResume` 回调、插件 `takeShareIntent` / `takeLaunchRoute` | `MainActivity.kt`、`AndroidManifest.xml` | Kotlin 编译 + 单测桥契约 | — |
| 2 | Rust 命令面：`take_share_intent` 走插件、`take_launch_route`、`open_url`（https 白名单）、提醒调度 / 权限命令 + 纯函数单测 | `apps/mobile/src-tauri/src/{lib.rs,mobile.rs}` | `cargo test` + `cargo clippy` | 1 |
| 3 | 前端入口落地：分享文本清洗 / 路由清洗 / `drainNativeIntents` / `installNativeResume` / 输入面板请求总线 / `useNativeIntents` | `app/nativeIntents.ts`、`app/composeOpenBus.ts`、`hooks/useNativeIntents.ts`、`components/composer/MobileComposer.tsx`、`app/useAppLocalState.ts`、`app/externalLink.ts` | vitest + E2E | 2 |
| 4 | 快捷方式与回顾通知：`shortcuts.xml` + strings、`ReviewReminderReceiver.kt`、通知渠道 / 权限插件命令、`app/androidReview.ts`、`useAndroidReviewSchedule`、`useReviewReminder` 通道、`SettingsReview` Android 权限行 | `res/xml/shortcuts.xml`、`res/values/strings.xml`、`res/drawable/ic_note_notification.xml`、`ReviewReminderReceiver.kt`、`MainActivity.kt`、`app/androidReview.ts`、`hooks/useReviewReminder.ts`、`components/settings/SettingsReview.tsx`、`design/androidCopy.ts` | vitest + Kotlin 编译 | 1, 3 |
| 5 | GitHub 更新检查：`api/githubRelease.ts`、`hooks/useAndroidUpdate.ts`、`components/shell/AndroidUpdateBanner.tsx`、`SettingsAbout` Android 行与外链走 `open_url` | `api/githubRelease.ts`、`hooks/useAndroidUpdate.ts`、`components/shell/AndroidUpdateBanner.tsx`、`components/settings/SettingsAbout.tsx`、`App.tsx`、`design/androidCopy.ts` | vitest + `pnpm check` | 3 |
| 6 | 收尾：E2E（模拟壳下分享预填 / 路由 / 更新横幅 / 设置权限行）、APK 构建、`pnpm verify`、卡与 CHANGELOG | `e2e/mobile-shell.spec.ts`、卡、`CHANGELOG.md` | 命令结果 | 1–5 |

## 验收标准（可测）

- [x] 分享文本（含前后空白 / 超长）清洗后 `navigate('#/')` + `setSharePrefill`，输入面板自动展开；取一次即清空，重复 drain 不重复预填
- [x] 快捷方式路由 `compose` / `review` / `random` 分别回首页并请求打开面板 / 进 `#/review` / 进 `#/random`；未知值忽略；热启 `window.__noteNativeResume()` 能触发同一 drain
- [x] 每日回顾提醒：解析 `HH:MM` → 调度参数（默认 21:00）；关闭提醒取消闹钟；仅 Android 壳发 IPC；设置页 Android 权限行三态正确，开启提醒时请求权限
- [x] 打开外链仅放行 `https://`（`http://`、`javascript:`、带空白均拒绝）；非 Android 壳走 `window.open`
- [x] GitHub 最新 Release 解析（`tag_name` 去 `v`、缺字段安全返回 null）；检查状态 idle→checking→latest/available/unknown；非 Android 壳不发请求；自动检查关闭时不自动查；发现新版本时关于页与横幅都能点开 Release 页
- [x] Rust `cargo test` / `clippy -D warnings`（含 aarch64-linux-android）绿；`android:build` 产出 APK 且 dex 含新插件命令与 Receiver
- [x] `pnpm check` 与 `pnpm verify` 绿（或记录偏差）

## 验收证据

- **单测**：新增 7 个测试文件 + 改 `useReviewReminder.test.ts`，`pnpm --filter @note/web exec vitest run src/app/nativeIntents.test.ts src/app/composeOpenBus.test.ts src/app/externalLink.test.ts src/app/androidReview.test.ts src/api/githubRelease.test.ts src/hooks/useAndroidUpdate.test.ts src/hooks/useReviewReminder.test.ts src/design/copy.test.ts` → 8 files / 44 passed；覆盖分享文本清洗与截断、路由收敛、drain 落地与清空、外链白名单、提醒参数与权限状态、GitHub Release 解析与更新状态机、通道判定。`pnpm check` 14 tasks 全绿（typecheck + 全部单测 + oxlint 0 error）。
- **E2E**：新增 `e2e/mobile-system.spec.ts` 5 例全绿（假 Tauri Android 壳：分享预填自动展开面板、写一条快捷方式开面板、每日回顾直达 #/review、开启提醒请求权限并排 21:00 闹钟 / 授权后显示已允许 / 关闭撤闹钟、GitHub 新版本横幅 + 关于页「发现新版本 v99.0.0」+ 去下载与外链走 `open_url`）；回归 `mobile-shell.spec.ts` 9 + `settings-platform.spec.ts` 2 + 本 spec 5 = 16 passed（`--workers=2` 10.1s）。
- **质量门**：`pnpm verify:guards` GUARDS_OK（3048 文件 / 435 份文档）；`pnpm verify` VERIFY_OK（9.4s，15 步全绿，含 build / budget / docs-facts）。
- **Rust / APK**：`cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml` 11 passed（新增 `share_text_trims_and_truncates`、`launch_route_only_accepts_known_entries`、`external_url_only_allows_https`、`reminder_time_is_validated`）；宿主与 `aarch64-linux-android` clippy `-D warnings` 0 告警；`:app:compileUniversalReleaseKotlin` 与 `pnpm --filter @note/mobile run android:build` 成功，`app-universal-release.apk` 12,688,312 bytes，SHA-256 前缀 `4ed43ee6fc9e9bfa`；`aapt2 dump badging`：`versionCode=2003 / versionName=0.2.3`、`uses-permission POST_NOTIFICATIONS`、`native-code arm64-v8a`；清单含 `android.app.shortcuts` meta-data、`ACTION_SEND` + `text/plain` intent-filter、`com.note.mobile.ReviewReminderReceiver`；dex 含 `takeShareIntent` / `takeLaunchRoute` / `openUrl` / `scheduleReviewReminder` / `requestNotificationPermission`；`apksigner verify` v2 签名通过。

## 涉及文件（预期）

新增：`app/nativeIntents.ts`、`app/composeOpenBus.ts`、`app/externalLink.ts`、`app/androidReview.ts`、`hooks/useNativeIntents.ts`、`hooks/useAndroidReviewSchedule.ts`、`hooks/useAndroidUpdate.ts`、`api/githubRelease.ts`、`components/shell/AndroidUpdateBanner.tsx`、`design/androidCopy.ts`、`ReviewReminderReceiver.kt`、`res/xml/shortcuts.xml`、`res/drawable/ic_note_notification.xml` 与对应测试；修改：`MainActivity.kt`、`AndroidManifest.xml`、`res/values/strings.xml`、`apps/mobile/src-tauri/src/{lib.rs,mobile.rs}`、`components/composer/MobileComposer.tsx`、`app/useAppLocalState.ts`、`components/settings/SettingsReview.tsx`、`components/settings/SettingsAbout.tsx`、`App.tsx`、`hooks/useReviewReminder.ts`、`design/copy.ts`、`e2e/mobile-shell.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 30 文件 / 700–1000 行（含 Kotlin 与测试）。风险：无真机——分享 intent、快捷方式、通知到点与权限弹窗以 Kotlin 编译 + 插件契约单测 + 浏览器模拟壳 E2E 交付，真机手感留用户；AlarmManager 在 HyperOS 上可能受省电策略延迟（`setAndAllowWhileIdle` 已在文档提示「省电策略无限制」）；`evaluateJavascript` 需在主线程调用（已 `view.post`）；Tauri 命令参数名由 camelCase 映射到 snake_case 需与 Rust 形参对齐。

## 实际改动与偏差

Android 系统集成：分享文本 intent → 输入面板预填自动展开；3 项静态快捷方式（写一条 / 每日回顾 / 随机漫步）与通知点按经统一原生入口通道落地；每日回顾本地通知（AlarmManager + Receiver，Android 13+ 通知权限三态与设置行）；open_url 仅放行 https；GitHub Release 版本检查横幅与关于页去下载；Rust 新增纯函数单测 4 例，E2E mobile-system 5 例；APK 12.69MB 重建签名 v2。
