# M185-01 · Android 空壳跑通：apps/mobile 独立 Tauri 2 移动壳、本地库命令与 APK 构建

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：搭建或调整 `apps/mobile` 移动壳（Rust 命令、构建脚本、`gen/android` 定制）时。上游：ADR-0067、`docs/design/android-mobile-plan.md` C0。

## 背景与痛点

Android 客户端从零起步：没有移动壳工程，`isTauri()` 语义仍混着「桌面壳」，本机也没有 Android SDK/NDK。C0 先把最小可装 APK 的垂直切片打通：独立壳能编译、本地库能读写、Web 产物能在 Android WebView 里跑起来，并把三项高风险真机验证（IME 组合输入、`<input type=file>`、键盘 insets）的操作口子留好。

## 目标

1. 新建 `apps/mobile`（Tauri 2 Android，crate `note-mobile`，`com.note.mobile`），复用 `apps/web/dist` 与 `packages/local-db/rust`，实现与桌面同契约的 `db_init / db_exec / db_exec_batch / db_search / db_history / db_doc_history` 与移动命令骨架（`save_backup` / `app_info` / `take_share_intent` / `set_system_bars`）。
2. 本机工具链打通（JDK 17、Android SDK platform 36/37、build-tools、NDK 27、`aarch64-linux-android`），`pnpm --filter @note/mobile run android:build:debug` 产出 arm64 APK；Rust 单测 + clippy 绿。
3. 真机三项 spike（IME 组合输入 / file input / 键盘 insets）的验证步骤写进卡尾；有设备连接即执行并记录结果，无设备则留 M185-02 真机验收。

## 非目标

不改 `apps/desktop`；不改 `apps/web` 交互与平台分支（能力层在 M186-01）；不做签名发布 / CI 上传 / 分享 / 快捷方式 / 通知（C3–C4）。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 工程脚手架：package / Cargo / tauri.conf / capabilities / icons / AGENTS | `apps/mobile/package.json`、`src-tauri/{Cargo.toml,tauri.conf.json,build.rs,capabilities/default.json,icons/*}` | `pnpm install`；`cargo test` | — |
| 2 | Rust 本地库 actor 与移动壳命令：`db.rs`（换 origin 重开库）、`mobile.rs`（备份落盘、分享暂存） | `src-tauri/src/{lib.rs,db.rs,mobile.rs,main.rs}` | `cargo test` 5 例 + `cargo clippy` | 1 |
| 3 | `tauri android init` 生成 `gen/android` 并入库（排除构建产物） | `src-tauri/gen/android/**`、`Cargo.lock` | 生成物检查；`verify:guards` | 1 |
| 4 | 本机构建 debug APK（arm64）与体积检查 | `target/debug/apk/**`（不入库） | `android:build:debug` 产物可安装 | 2, 3 |
| 5 | CI 工作流与文档：`android.yml`（debug 默认可跑，release 签名走 Secrets）、`apps/mobile/AGENTS.md`、卡与索引 | `.github/workflows/android.yml`、`docs/tasks/*` | `pnpm verify:docs-facts` / `guards` | 4 |

## 验收标准（可测）

- [x] `cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml` 绿（分库、换 origin 不串库、备份重名、备份目录回退、分享取一次清空）
- [x] `cargo clippy --manifest-path apps/mobile/src-tauri/Cargo.toml -- -D warnings` 0 告警
- [x] `pnpm --filter @note/mobile run android:build`（release 签名）产出 `arm64-v8a` APK **12MB**；debug 含符号 148MB（仅联调用，不作体积门槛）
- [x] `gen/android` 入库 46 个文件，构建产物被 `.gitignore` 排除（`build/`、`.gradle/`、`local.properties`、`tauri.properties`、`tauri.build.gradle.kts` 未入库）
- [x] `pnpm verify:guards`、`pnpm verify:docs-facts` 绿；既有 Web / 桌面代码零改动
- [x] 未连接真机（`adb devices` 为空）：三项 spike 步骤写入卡尾，真机安装与 spike 结果留 M185-02
- [x] `pnpm verify` 全绿（11.4s，VERIFY_OK；仅新增 `apps/mobile` 与 workflow，未改 Web/桌面源码）

## 验收证据（L 档必填）

- `cargo test`：5 passed（`db::tests::open_for_origin_separates_local_and_remote_databases`、`db::tests::actor_switches_origin_without_mixing_data`、`mobile::tests::backup_target_path_avoids_overwrite`、`mobile::tests::backup_dir_prefers_downloads_then_home_then_app_data`、`mobile::tests::share_text_is_taken_once`）；`cargo clippy --all-targets -- -D warnings` 0 告警。
- 本机构建（JDK 17 + SDK platform 37.0 / build-tools 37.0.0 / NDK 27.3.13750724 + `aarch64-linux-android`）：`android:build` → `app-universal-release.apk` **12MB**，`apksigner verify` 显示 V2 签名 `CN=Note Android`，`aapt2 dump badging`：`com.note.mobile` versionCode 2003 / versionName 0.2.3 / targetSdk 37 / native-code arm64-v8a；`android:build:debug` → 148MB（含调试符号）。
- 真机验收：**未执行**（`adb devices` 无设备）→ 留 M185-02（步骤见下）。

## 涉及文件（预期）

新增：`apps/mobile/**`（含 `src-tauri/gen/android/**` 非构建产物）、`.github/workflows/android.yml`、`docs/tasks/M185-01-android-shell.md`；修改：`docs/tasks/README.md`、`pnpm-lock.yaml`、根 `.gitignore`（如需）。

## 真机 spike 步骤（M185-02 待执行）

1. 连接：HyperOS 开发者选项开「USB 调试」「USB 安装」；`adb devices` 可见后 `adb install -r apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`（或把 APK 发手机点安装）。
2. 冒烟：冷启进首页 → 写 3 条（中文、`#标签`、`@提及`）→ 杀进程重开仍在 → 搜索中文命中 → 导出备份看落盘位置。
3. Spike A（IME 组合输入）：用系统输入法 + 第三方输入法各打 50 字连续中文（组词、删词、换行、移动光标、撤销），记录丢字 / 光标跳 / 候选异常。
4. Spike B（file input）：点输入台图片按钮，确认能拉起系统相册 / 拍照选择器并回填缩略图。
5. Spike C（键盘 insets）：点输入台后键盘弹起，看输入框 / 工具条 / 发送按钮是否可见、页面是否被顶飞或错位；记录系统 WebView 版本。
6. 结论回填 M185-02，并据此定 C2 的键盘 / insets 与编辑器改造方案。

## 规模 / 风险

- 预计文件数：`gen/android` 生成物约 30+ 文件（模板自带 .gitignore 排除构建产物）；Rust 约 450 行。
- 风险：AGP 9 / Gradle 9 对 JDK 版本与 compileSdk 的要求（模板 compileSdk 37，需要 platform 37）；rusqlite bundled 首次 NDK 交叉编译耗时；无真机连接时真机验收顺延。

## 实际改动与偏差

已交付 apps/mobile 空壳、db_* 契约、gen/android 入库与 debug/release 构建；三项真机 spike 留待真机连接后回填。C1 能力层卡按顺延编号 M185-03。
