# Android 客户端构建与发布

> 何时读我：构建 / 发布 Android 安装包、配置签名密钥与 GitHub Secrets、排查 APK 校验或覆盖升级问题时。桌面与 Web 发版主流程见 [`release.md`](release.md)。（最近复核：2027-01）

Android 安装包只出 `arm64-v8a`（小米 / HyperOS，个人自用，不走应用商店），由 `.github/workflows/android.yml` 在 `ubuntu-latest` 上构建签名；产物除 Release 资产外还会留一份 workflow artifact（`note-android-release` / `note-android-debug`）。

**签名密钥（免费、一次生成、永久复用）**：

- 位置：`~/.tauri/note-android.jks`（keystore）与 `~/.tauri/note-android.properties`（`NOTE_ANDROID_KEYSTORE / NOTE_ANDROID_KEYSTORE_PASSWORD / NOTE_ANDROID_KEY_ALIAS / NOTE_ANDROID_KEY_PASSWORD`，壳文件 600 权限）。**两者都不进仓库、不入库**，与 macOS 的 `~/.tauri/note.key` 同级保管，并**离线备份一份**。
- 生成：`keytool -genkeypair -v -keystore ~/.tauri/note-android.jks -alias note -keyalg RSA -keysize 2048 -validity 10000`（别名 / 密码与 properties 一致）。
- **丢失后果**：keystore 丢失后新包签名不同，无法覆盖升级，只能卸载重装——本机数据随卸载丢失（自建服务器上的云端数据不受影响）。同一把 keystore 必须在每次发版复用。
- GitHub Secrets（`Settings → Secrets and variables → Actions`）：`ANDROID_KEYSTORE_BASE64`（`base64 -i ~/.tauri/note-android.jks | pbcopy`）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。缺任一项时 release 构建在解码步骤直接失败。

**versionCode 规则**：Tauri CLI 按 `major * 1_000_000 + minor * 1_000 + patch` 写入 `tauri.android.versionCode`（`0.2.3 → 2003`，`1.2.3 → 1002003`）；要求 `minor`、`patch < 1000`。版本号严格递增即 versionCode 严格递增，覆盖安装才会保留数据（必须 v2 及以上签名，Gradle 默认启用）。发版前可核对：`node scripts/android-release.mjs version-code --version <x.y.z>`；`verify-apk` 会把 APK 内实际 versionName / versionCode 与仓库版本对照。

**触发方式**：

| 触发 | 行为 |
|---|---|
| `pnpm release` 的 `android` 阶段（自动） | `gh workflow run android.yml --ref v<version> -f tag=v<version> -f build_type=release -f upload_to_release=true`：Secrets 解码签名 keystore → `tauri android build` → `stage` 暂存 `Note_<v>_arm64-v8a.apk` + `SHA256SUMS.txt` → `verify-apk` / `verify-assets` 自检 → `gh release upload --clobber` 追加到**同名草稿 Release** → 作业内回查 11 个资产 |
| `workflow_dispatch`（Actions → Android build → Run workflow） | 手动填 `tag` 与 `build_type`：`debug` 免签名、只产 workflow artifact；`release` 需四个 Secrets。不勾 `upload_to_release` 时**不触碰 GitHub Release**；勾选且填了 tag 时追加到既有 Release（不会新建 Release） |

**产物与自检**（`scripts/android-release.mjs`，纯函数在 `scripts/android-release-lib.mjs`，单测进 `pnpm test:release`）：

```bash
node scripts/android-release.mjs version-code --version 0.2.3       # 2003
node scripts/android-release.mjs stage --apk app-universal-release.apk --version 0.2.3 --out dist-apk
node scripts/android-release.mjs verify-assets --dir dist-apk --version 0.2.3
node scripts/android-release.mjs verify-apk --apk dist-apk/Note_0.2.3_arm64-v8a.apk --version 0.2.3 --sums dist-apk/SHA256SUMS.txt
```

`verify-apk` 用 `aapt2 dump badging` 与 `apksigner verify --verbose` 核对：包名 `com.note.mobile`、`versionName` 与仓库版本一致、`versionCode` 等于上式、含 `arm64-v8a` 原生库、有 `INTERNET` 与 `POST_NOTIFICATIONS` 权限、有 v2+ 签名方案，并比对 `SHA256SUMS.txt` 里记录的哈希。本地构建：`pnpm --filter @note/mobile run android:build`（先 `source ~/.tauri/note-android.properties`，JDK 17+、`ANDROID_HOME`、`NDK_HOME` 见 `apps/mobile/AGENTS.md`）。

**小米 / HyperOS 安装与升级**（README「下载安装 · Android」同步）：

1. 浏览器打开 Release 下载 `Note_<version>_arm64-v8a.apk` 与 `SHA256SUMS.txt`，核对哈希（`shasum -a 256 Note_<version>_arm64-v8a.apk`）；
2. 首次提示「禁止安装未知应用」→ 系统设置里给浏览器 / 文件管理授权「安装未知应用」；HyperOS 若开启「纯净模式」需先关闭或安装时选「仍要安装」，部分版本会二次确认「继续安装」；
3. 之后覆盖安装即可，数据保留（同签名 + 更高 versionCode）；若提示签名不一致或无法安装，说明 keystore 换过，只能卸载重装；
4. 通知提醒需允许通知；要在后台及时同步 / 到点提醒：设置 → 应用管理 → Note → 省电策略「无限制」、允许自启动（自愿，不强制）；
5. 同步与更新检查依赖系统网络可达 GitHub / 自建 Worker（可开系统 VPN，应用不内置代理）；应用内「检查更新」比对 GitHub 最新 Release，有新版本时顶部横幅与设置 › 关于出现「发现新版本」，点「去下载」用系统浏览器打开 Release 页面。

**失败与续跑**：Android 构建失败 / 超时同样停在草稿 Release（未公开、不设 Latest）；修复后 `pnpm release --from android` 复用或重跑 `android.yml`；`promote` 在缺任一 Android 资产时拒绝转正并提示 `--from android`。更早版本（≤ v0.2.3）的 Release 未包含 Android 资产，不补发（从下一个版本起 `promote` 要求 11 个产物齐全）。
