# M185-06 · Android 发布闭环：签名发布、草稿 Release 追加、版本同步与小米安装指引（C4）

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：改动 Android 发版（`android.yml` / `pnpm release` 的 `android` 阶段 / versionCode / 安装包命名 / README 与 release.md 安装指引）时。上游：ADR-0067、`docs/design/android-mobile-plan.md` §1.7、C4 验收；依赖：M185-01（`apps/mobile` 与 `android.yml` 脚手架）、M185-05。

## 目标

1. **版本同步**：`VERSION_TARGETS` 增 `apps/mobile/package.json`、`apps/mobile/src-tauri/tauri.conf.json`、`apps/mobile/src-tauri/Cargo.toml`（+ `Cargo.lock` 的 `note-mobile`）；`pnpm release` 的 `bump` 与 `desktop:release` 校验一起覆盖 Android。
2. **versionCode 规则**：固定 `major*1_000_000 + minor*1_000 + patch`（`0.2.3 → 2003`），由 Tauri CLI 生成；新增 `scripts/android-release-lib.mjs` + `scripts/android-release.mjs`：`version-code` / `verify-assets` / `verify-apk`（aapt2 badging 校验包名 `com.note.mobile`、versionName、versionCode、arm64-v8a；apksigner 校验 v2+ 签名；`SHA256SUMS.txt` 校验 APK 哈希），单测进 `test:release`。
3. **CI 发布闭环**：`.github/workflows/android.yml` 的 release 签名（Secrets：`ANDROID_KEYSTORE_BASE64 / _PASSWORD / _KEY_ALIAS / _KEY_PASSWORD`）→ 产物 `Note_<version>_arm64-v8a.apk` + `SHA256SUMS.txt` → 作业内 `android-release.mjs verify-apk` 自检 → 勾选上传时追加到既有草稿 Release（幂等）。
4. **并入 `pnpm release`**：阶段序列 `publish → windows → android → promote`；`android` 阶段触发/等待 `android.yml`（复用进行中的运行，成功且产物齐则跳过，失败重发；`--android-timeout`，默认 30 分钟；失败停在草稿，`--from android` 续跑）；`promote` 核对 11 个产物（macOS 6 + Windows 3 + Android 2）齐才转正 Latest；`--skip publish` / `--skip windows` / `--skip android` 连带跳过 `promote`。
5. **文档与安装指引**：`README.md` / `README_EN.md` 安装段与 `release-lib` 渲染模板加 Android（小米 / HyperOS：下载 `Note_<v>_arm64-v8a.apk`、校验 `SHA256SUMS.txt`、允许安装未知应用 / 纯净模式放行、覆盖升级保留数据、通知与省电策略提示）；`docs/release.md` 增 Android 章节（keystore 位置 `~/.tauri/note-android.jks`、离线备份与丢失后果、Secrets、versionCode 规则、workflow_dispatch 与 `android` 阶段、小米安装与升级）；`apps/mobile/AGENTS.md` 更新。
6. 本机验证：`pnpm test:release`、`pnpm check`、`pnpm verify`，并对 M185-05 产出的已签名 `app-universal-release.apk` 实跑 `android-release.mjs verify-apk` 通过。**不实际触发远端发布**（发版 / 对外动作，需人工配好 Secrets 后在 GitHub 执行）。

## 非目标

不改 Android 功能面（C3 已收口）；不做应用内下载安装 APK / 小部件（C5）；不改 macOS / Windows 产物命名与 `latest.json` 语义（只在校对集合里加 Android 2 项）；不改 `deploy/` 与 Worker 协议。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 版本同步扩到 Android 三文件 + `note-mobile` Cargo.lock | `scripts/release-lib.mjs`、`scripts/release-flow.mjs`、`scripts/release-lib.test.mjs` | `pnpm test:release` | — |
| 2 | versionCode / 资产名 / APK 校验纯函数与 CLI | `scripts/android-release-lib.mjs`、`scripts/android-release.mjs`、`scripts/android-release-lib.test.mjs`、`package.json`（`test:release`） | 单测 + 真 APK 实跑 | — |
| 3 | `android.yml` 签名 + 命名 + 自检 + 草稿追加 | `.github/workflows/android.yml` | yaml 目检 + 本地等价命令 | 2 |
| 4 | `pnpm release` 加 `android` 阶段与 11 资产核对 | `scripts/release-lib.mjs`、`scripts/release-remote.mjs`、`scripts/release-flow.mjs`、两份远程/发布单测 | `pnpm test:release` + `pnpm release --dry-run` | 1, 2 |
| 5 | README 中英 / 渲染模板 / `docs/release.md` / `apps/mobile/AGENTS.md` | `README.md`、`README_EN.md`、`scripts/release-lib.mjs`、`docs/release.md`、`apps/mobile/AGENTS.md`、`docs/commands.md` | `pnpm test:release` + `pnpm verify:docs-facts` | 1 |
| 6 | 收尾：`pnpm check`、`pnpm verify`、卡与 CHANGELOG | 卡、`docs/tasks/README.md`、`CHANGELOG.md` | 命令结果 | 1–5 |

## 验收标准（可测）

- [x] `VERSION_TARGETS` 含 Android 三文件；`computeBump` 同步 `apps/mobile/src-tauri/Cargo.lock` 的 `note-mobile`；测试覆盖 mobile 的 JSON / TOML / lock 替换
- [x] `androidAssetNames('0.2.3')` → `Note_0.2.3_arm64-v8a.apk` + `SHA256SUMS.txt`；`androidVersionCode('0.2.3')===2003`、`'1.2.3'→1002003`；非法版本 / minor 或 patch ≥ 1000 抛错
- [x] `verifyApkMetadata` 拒绝错误包名 / versionName / versionCode / 非 arm64 / 无 v2+ 签名；`parseApkBadging` 覆盖真实 `aapt2 dump badging` 输出格式（单引号 / 多行）
- [x] `android.yml` release 用 Secrets 签名、产物名 `Note_<version>_arm64-v8a.apk` 与 `SHA256SUMS.txt`、执行 `verify-apk`、`upload_to_release` 追加到既有 Release（`gh release upload --clobber`）
- [x] `planReleaseSteps` 含 `android`（在 `windows` 之后、`promote` 之前）；`--skip publish` 连带跳过 windows / android / promote，`--skip windows` 与 `--skip android` 连带跳过 promote；`--from windows` 后续含 android、promote
- [x] `releaseAssetList` 11 项（含 `Note_<v>_arm64-v8a.apk`、`SHA256SUMS.txt`）；`missingAllPlatformAssets` 缺任一 Android 资产会报缺；`promote` 在缺 Android 产物时拒绝转正且提示 `--from android`
- [x] `release-remote.waitAndroid`：触发 `android.yml`（`tag=v<version>`、`build_type=release`、`upload_to_release=true`）、复用进行中运行、完成且产物齐才通过、超时提示 `--from android`
- [x] README 中英安装段与 `updateReadmeDownload` / `updateReadmeDownloadEn` 输出含 Android 小米 / HyperOS 指引；`docs/release.md` 记录 keystore 位置 / 备份 / 丢失后果 / versionCode 规则 / 小米安装步骤
- [x] 本机对已签名 APK 实跑 `node scripts/android-release.mjs verify-apk` 通过；`pnpm test:release`、`pnpm check`、`pnpm verify` 全绿

## 验收证据

- **单测**：`pnpm test:release` 73 passed（新增 `android-release-lib.test.mjs` 6 例：versionCode 规则与拒绝进位、资产命名、aapt2 badging / apksigner 输出解析、元数据逐项拒绝、SHA256SUMS 与暂存资产校验、CLI `stage` / `verify-assets` / `version-code` 端到端；`release-lib.test.mjs` 新增 Android 三文件 bump、`computeBumpPlan`（拆分到 `scripts/release-bump.mjs`）与 11 项资产 / `missingAllPlatformAssets` 用例并更新阶段编排连带跳过；`release-remote.test.mjs` 新增 `waitAndroid` 触发 / 复用 / 跳过 / 超时与缺 Android 拒绝转正）。`pnpm check` 14 tasks 全绿。
- **真实 APK 校验**：对 M185-05 构建的已签名 APK 实跑 `node scripts/android-release.mjs stage --apk app-universal-release.apk --version 0.2.3 --out /tmp/m185-06-assets` → `verify-assets` → `verify-apk --sums`：`OK com.note.mobile versionName=0.2.3 versionCode=2003 native=arm64-v8a 签名方案=v2 SHA256=4ed43ee6fc9e9bfac9c1d4170e135da62c337c6cb78f87c29f8bd7e11cbd4e20`；`SHA256SUMS.txt` 内容 `4ed4…4e20  Note_0.2.3_arm64-v8a.apk` 与暂存资产核对一致。
- **发版计划**：`node scripts/release-flow.mjs 0.2.4 --dry-run --skip publish,deploy` 输出阶段 `preflight → bump → verify → e2e → desktop → bundle → commit` 且注明连带跳过 `windows、android、promote`；将同步版本号列出 `apps/mobile/package.json` / `apps/mobile/src-tauri/tauri.conf.json` / `apps/mobile/src-tauri/Cargo.toml`（+ 桌面 / Android 的 Cargo.lock）；发布资产 11 项含 `Note_0.2.4_arm64-v8a.apk`、`SHA256SUMS.txt`。
- **质量门**：`pnpm verify:guards` GUARDS_OK（3065 文件 / 436 份文档）；`pnpm verify` VERIFY_OK（10.1s，15 步全绿）；`pnpm test:release` 复跑通过。
- **未执行 / 待人工**：未触发任何远端发布（未 push、未 `gh workflow run`、未新建 / 修改 GitHub Release）；Android 四个 GitHub Secrets 与 `android.yml` 在 GitHub runner 上的实跑、小米旧版覆盖安装保留数据需在配置 Secrets 后由用户发版 / 真机验收确认。

## 涉及文件（预期）

新增：`scripts/android-release-lib.mjs`、`scripts/android-release.mjs`、`scripts/android-release-lib.test.mjs`；修改：`scripts/release-lib.mjs`、`scripts/release-lib.test.mjs`、`scripts/release-remote.mjs`、`scripts/release-remote.test.mjs`、`scripts/release-flow.mjs`、`package.json`、`.github/workflows/android.yml`、`README.md`、`README_EN.md`、`docs/release.md`、`docs/commands.md`、`apps/mobile/AGENTS.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 16 文件 / 350–550 行（脚本与文档为主）。风险：改发版脚本属 A2 约定——本次按用户明确要求执行 C4，提交信息记 `A2-approved`，但**不执行任何真实发布 / push / workflow 触发**；`promote` 现在要求 Android 2 个资产，旧版本 Release 不补发（只影响下一次发版）；`updateReadmeDownloadEn` 的标题正则与 `README_EN.md` 现行标题联动，改动需同步单测；CI Secrets 未在本机验证（只做 yaml 与脚本本地等价验证）。

## 实际改动与偏差

Android 发布闭环：版本号同步扩到八处（含 mobile 三文件与 note-mobile Cargo.lock）；新增 android-release.mjs（version-code / stage / verify-assets / verify-apk，aapt2 + apksigner 校验包名/版本/versionCode/arm64-v8a/v2+ 签名/SHA256SUMS）；android.yml 签名暂存与自检、仅 release 可追加草稿 Release；pnpm release 增 android 阶段（--android-timeout），promote 要求三平台 11 产物；README 中英与 release.md 补小米/HyperOS 安装与 keystore/versionCode 规则；真实签名 APK 校验通过。
