# apps/mobile

职责：Tauri 2 Android 移动壳（ADR-0067），复用 `apps/web/dist` 界面与 `packages/local-db/rust` 本地库；默认本地模式（`origin = "local"`），同步走桌面端同一套设置与 Bearer 通道。不改 `apps/desktop`。

- 包名 `com.note.mobile`，crate `note-mobile`，`applicationId` 与版本号跟根 `package.json` 对齐（`tauri.conf.json` 的 `version` 由发版脚本同步）。
- `src-tauri/src/lib.rs`：命令注册 + `run()`（`#[cfg_attr(mobile, tauri::mobile_entry_point)]`）；`db.rs`：`DbActor` 单写者持有 `LocalDb`，命令 `db_init(origin)`（同 origin 复用、换 origin 关旧库重开）、`db_exec_batch`、`db_search`、`db_history`、`db_doc_history`；`mobile.rs`：`save_backup`（Android 经 Kotlin `NoteStoragePlugin` 写 MediaStore `Downloads/note`，其余平台走 Downloads/主目录/应用数据 exports）、`app_info`、`take_share_intent`（分享文本缓存，C3 接 Kotlin）、`set_system_bars(theme)`（Kotlin `WindowInsetsControllerCompat` 切状态栏图标亮暗与容器底色）、`haptic(kind)`（Kotlin `performHapticFeedback`）。`MainActivity.onBackPressed` 调页面 `window.__noteHandleBack()` 分级收起，`'exit'` 才 `finish()`（清单 `enableOnBackInvokedCallback=false`）。Android 插件在 `MainActivity.kt` 同文件的 `NoteStoragePlugin`（`@TauriPlugin`，identifier `com.note.mobile`），Rust 侧 `register_android_plugin` 注册。
- 契约与桌面端一致：`apps/web/src/store/store-desktop.ts` 原样复用；数据库路径 `<app_data_dir>/db/<hash(origin)>/note.db`。
- 本机构建需要：`JAVA_HOME` 指向 JDK 17+（本机用 `~/Library/Java/JavaVirtualMachines/ms-17.0.19/Contents/Home`；JDK 24 不行）、`ANDROID_HOME=~/Library/Android/sdk`、`NDK_HOME=$ANDROID_HOME/ndk/27.3.13750724`、`platforms;android-37.0` + `build-tools;37.0.0`（模板 `compileSdk = 37`）、`rustup target add aarch64-linux-android`；只出 `arm64-v8a`。
- 版本号：`versionCode` 由 Tauri CLI 按 `major*1_000_000 + minor*1_000 + patch` 生成（`0.2.3 → 2003`），严格递增即可覆盖升级；`versionName` 取 `tauri.conf.json` 的 `version`（发版时同步）。
- 本机签名：`~/.tauri/note-android.jks` + `~/.tauri/note-android.properties`（`NOTE_ANDROID_KEYSTORE / _PASSWORD / _ALIAS / _PASSWORD`，600 权限，不入库；丢失后无法覆盖升级）。构建前 `set -a; source ~/.tauri/note-android.properties; set +a`；`gen/android/app/build.gradle.kts` 在环境变量齐全时启用 release signingConfig，缺失则产出未签名包（debug 包自动用调试签名）。debug APK 含符号约 150MB，release 约 12–18MB。
- 命令（仓库根执行）：
  - `pnpm --filter @note/mobile run android:init`（首次生成 `gen/android`）
  - `pnpm --filter @note/mobile run android:dev`（真机联调前先 `adb reverse tcp:5173 tcp:5173`）
  - `pnpm --filter @note/mobile run android:build:debug` / `android:build`（release 需签名环境变量）
  - `cargo clippy --manifest-path apps/mobile/src-tauri/Cargo.toml --target aarch64-linux-android -- -D warnings`（或宿主 target 跑单测 `cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml`）
- `gen/android` 入库但排除构建产物（`build/`、`.gradle/`、`local.properties`）；Android 清单只加最小权限与组件，桌面独占能力不进移动壳。
- 不负责：业务界面（`apps/web`）、同步/搜索语义（`@note/core` / `@note/sync`）、桌面壳（`apps/desktop`）。
