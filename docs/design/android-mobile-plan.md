# Android 版方案（路线 C：Tauri 2 Android）

> 何时读我：立项、评审或动手实现 Android 客户端（小米手机个人自用，GitHub 发 APK，不走商店）前。（最近复核：2027-01）
> 基线：v0.2.3（M184-01，`7817d8d`）。
> 修订记录：2027-01-01 初版；2027-01-01 评审修订一（四条拍板落地：小米 17 Max · HyperOS 4、同步沿用桌面端方案 + 系统 VPN、手机端底部输入、本机装 Android SDK/NDK；并把输入法 / 文件选择 / insets 三项风险前置到 C0）。
> 目标：现金 0 元；小米手机（HyperOS 4，arm64）下载安装包即用；本地优先 + 自建 Worker 同步；体验做到 flomo 移动端同一水准。

## 0. 一页结论

**做法**：新建独立移动壳 `apps/mobile`（Tauri 2 Android，crate `note-mobile`，applicationId `com.note.mobile`），复用 `apps/web/dist` 与 `packages/local-db/rust`，**不改 `apps/desktop`**；前端把散落的 `isTauri()` 判断收成「运行时能力层」（新增平台 `android`）；手机端交互从「桌面布局压缩」改成 **底部输入坞 + 底部输入浮层**（flomo 式；M195-01 按 flomo 移动端从全屏面板改为底部圆角浮层），其余视觉延续「纸 · 墨 · 金」。

**已拍板（2027-01-01）**：

1. 目标机：**小米 17 Max · HyperOS 4**（arm64；大屏，按 Android 15+ 的强制 edge-to-edge 与手势返回准备，验收覆盖 390 / 412 / 430 三档 CSS 宽度）。
2. 同步：**沿用桌面端方案**——设置 › 同步里填自己的 Worker 地址 → 测通 → 邮箱密码登录，Bearer token 按 origin 分库存本机；网络不通时开**系统 VPN**（应用不内置代理、不预置服务器地址）。
3. 输入位置：**手机端走底部输入坞 + 底部输入浮层**；桌面端保持顶部输入台不动。
4. 构建：**本机安装 Android SDK/NDK**（真机联调），发版交给 GitHub Actions。

**工期**：可日常用的 MVP（C0–C4）约 14–20 人日；做到 flomo 级打磨（C5：小部件 / 原生语音 / 应用内装包）再 +4–8 人日，合计 18–28 人日（业余约 5–6 周，全职约 3–4 周）。**现金成本 0 元**。

**成功标准（手机端验收的北极星）**：

| 维度 | 目标 |
|---|---|
| 记一条 | 从桌面点图标到能打字 ≤ 1.5s 冷启 / ≤ 0.5s 热启；单手拇指 3 步内发送 |
| 不丢 | 飞行模式可写可搜可回顾；连写 20 条立刻杀进程重开仍在；联网自动追同步 |
| 手感 | 底部输入坞常驻；键盘弹起不遮挡；系统返回键逐级退出；120Hz 列表不卡 |
| 观感 | 与桌面端同一套纸墨金；浅/深色（OLED 深色不发灰）；系统字体放大 1.3× 不破版 |
| 系统融合 | 分享文字到 Note、长按图标快捷方式、每日回顾通知、GitHub 检查更新 |

**非目标**：上架任何商店、应用内静默安装（C5 评估普通安装器拉起）、iOS、平板专属布局、自建语音识别模型、内置 CJK 字体文件、多账号、内置 VPN/代理。

---

## 1. 技术方案

### 1.1 为什么是独立 `apps/mobile`，不是复用 `apps/desktop`

- `apps/desktop` 的 Rust 模块 60% 是桌面独占：托盘 / 全局快捷键 / 深链 / 单实例 / 窗口几何 / `osascript` 听写 / Tauri updater（`quick.rs`、`menu.rs`、`update.rs`、`window_state.rs`、`deploy.rs`）；塞进 Android 要在同一 crate 里到处 `cfg(desktop)`，回归面覆盖 macOS + Windows 两条现有发布链。
- 移动端只需要 6 个数据命令 + 5~7 个系统命令，独立壳约 250 行 Rust，复用 `note-local-db`，桌面端零改动。
- 代价是 `DbActor` 约 150 行样板重复；接受（受单文件 ≤ 600 行守卫约束，天然要按职责拆）。

### 1.2 目录与模块

```text
apps/mobile/
├── package.json                 # android:init / android:dev / android:build 脚本；@tauri-apps/cli 2.13.0（catalog 规则同桌面）
├── AGENTS.md                    # ≤ 60 行：职责、命令、禁止事项
└── src-tauri/
    ├── Cargo.toml               # crate note-mobile；tauri 2（无 tray 特性）+ note-local-db + 少量官方插件
    ├── tauri.conf.json          # productName Note；identifier com.note.mobile；frontendDist ../../web/dist；bundle.android 配置
    ├── src/
    │   ├── lib.rs               # DbActor（db_* 命令）+ 移动外壳命令注册 + 事件
    │   ├── db.rs                # 本地库 actor 与分库（与桌面同一套 hash_origin / 目录规则；db_init 可切换 origin 重开库）
    │   └── mobile.rs            # 备份保存（MediaStore）、分享 intent 缓存、系统栏/insets、版本信息、打开外链
    └── gen/android/             # tauri android init 生成：AndroidManifest.xml、MainActivity.kt、res/、签名配置
```

生成物 `gen/android` 入库（与 Tauri 官方建议一致），只改 `AndroidManifest.xml`、`MainActivity.kt`、`res/xml/shortcuts.xml`、`res/values/strings.xml`、`app/build.gradle.kts` 的签名段；构建产物统一落仓库根 `target/`（`.cargo/config.toml`）。

### 1.3 命令契约（前端 `store-desktop.ts` 原样复用）

| 命令 | 移动端实现 | 说明 |
|---|---|---|
| `db_init(origin)` / `db_exec_batch` / `db_search` / `db_history` / `db_doc_history` | 复用 `note-local-db`（rusqlite + FTS5，NDK 交叉编译） | `db_init` 与桌面一致：同 origin 复用、换 origin 关闭旧库重开新库（连接服务器 / 断开回本地模式依赖它）；`app_data_dir()` 在 Android 指向应用私有目录 |
| `save_backup(filename, bytes)` | 写 `MediaStore.Downloads` 的 `note/` 目录（Android 10+ 免存储权限） | 返回展示用路径；UI 的「打开所在位置」在 Android 改为「已保存到『下载/note』」，不调 `reveal_in_finder` |
| `open_url(url)` | `tauri-plugin-opener` 拉起系统浏览器 | 更新横幅、部署文档跳转；仅放行 `https://` |
| `take_share_intent()` | 读 Kotlin 暂存的待处理分享文本（`ACTION_SEND` `text/plain`） | 首启与 `onNewIntent` 都写缓存；返回 `{ text }`（截断 1 万字，与 `parseShareText` 上限一致），交给前端预填并自动打开输入面板 |
| `app_info()` | 返回 `version` / `versionCode` | 设置 › 关于显示 |
| `haptic(kind)` | `tauri-plugin-haptics`：发送 / 保存轻震，切换选中轻触 | 设置里可关（沿用本地偏好机制） |
| `set_system_bars(theme)` | 调 `WindowInsetsControllerCompat` 切状态栏/导航栏图标亮暗 + 容器底色 | 跟随 `note.theme`（浅/深/跟随系统），避免浅底白字 |

系统事件（Rust `emit` → 前端 `tauriListen`）：`note://share`（应用在前台时来分享）、`note://back`（见 §1.6）。

**更新检查不引 Rust 网络栈**：前端 `fetch('https://api.github.com/repos/iamnowhere001/note/releases/latest')` 比版本号（已有 `judgeUpdate` 纯函数）→ 横幅「发现新版本 vX · 去下载」→ `open_url` 打开 Release 页；APK 由系统浏览器下载安装（系统 VPN 开着即可，关着时静默失败、下次启动重试）。应用内下载 + 拉起安装器放 C5（需 `REQUEST_INSTALL_PACKAGES` + `FileProvider`）。

### 1.4 前端运行时能力层（新文件 `apps/web/src/app/runtime.ts`）

现状 `isTauri()` 同时承担了「有本地 IPC」和「是桌面壳」两种语义，Android 上会误触桌面专属命令（`update_check`、`show_notification`、`set_review_status`、`take_capture_items`、`set_capture_shortcut`、`dictation_control`、`reveal_in_finder` 等）。改为：

```ts
export type RuntimePlatform = 'web' | 'macos' | 'windows' | 'android';
// 纯函数 detectRuntime(hasTauri, ua): RuntimePlatform，可单测
// capabilities: { localIpc, desktopShell, androidShell, tray, updater, captureWindow, dictation, mediaStoreBackup }
```

| 落点 | 改动 |
|---|---|
| `app/desktop.ts` `markRuntime` | Android 写 `html[data-platform='android']`；`detectDesktopPlatform` 扩为 `detectRuntimePlatform` |
| `app/useAppLocalState.ts` | `useDesktopUpdateStartup` / `useCaptureInbox` / `useCaptureShortcutSync` / `useDesktopLinks` / `watchTodayReview` 仅 `desktopShell`；`platform` 增 `'android'` |
| `hooks/useReviewReminder.ts` | Android 走本地通知命令（C3 前先回退轻提示），不再调 `show_notification` |
| `app/settingsActions.ts` / `app/noteExport.ts` / `app/docsExport.ts` | `save_backup` 后按能力层选文案与动作：桌面「打开所在位置」/ Android「已保存到下载」 |
| `api/http.ts` `deviceName` | Android 壳上报 `Android 手机`（UA 含 Android + `localIpc`），Web 保持 `Android 浏览器` |
| `design/platformCopy.ts` / `settingsCopy.ts` | `SettingsPlatform` 增 `'android'`；文案按 `copy.ts` 唯一出口补键（新增键要 `copy.test.ts` 快照） |
| `capture/dictation.ts` | `dictationAvailable()` 保持仅 macOS；Android 先用输入法自带语音（C5 再评估原生） |
| `domain/prefs/deviceOrder.ts` / `SyncDevicesPanel` | 设备图标按 `phone` 归组（已有 `android → phone` 逻辑，补平台图标） |
| `App.tsx` / `AppViewport.tsx` | 输入台外壳按平台切换：桌面 `ComposerDock`（顶部）；Android 走新的 `MobileComposerDock` + `MobileComposeSheet`（底部），**首页与标签页两处都要换**（`HomeView` 与 `TagView` 目前各自渲染 `Composer` + `ComposerDock`） |

### 1.5 本机工具链与真机联调（已拍板：本机装 SDK/NDK）

本机现状：JDK 24（Temurin）、只有 `aarch64-apple-darwin` Rust target、没有 `ANDROID_HOME`。JDK 24 会顶掉 Android Gradle Plugin，需另装 **JDK 21**。

```bash
# 一次性（约 5–8GB 磁盘）
# 1) JDK 21（Temurin 或 Android Studio 自带 JBR），设 JAVA_HOME 指向它
# 2) Android cmdline-tools → sdkmanager
sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.0.12077973"
rustup target add aarch64-linux-android
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/27.0.12077973"
export JAVA_HOME=<JDK 21 路径>

pnpm --filter @note/mobile exec tauri android init
pnpm --filter @note/mobile run android:dev     # 真机联调
pnpm --filter @note/mobile run android:build   # release APK（仅 arm64-v8a）
```

- **dev 服务器**：`tauri android dev` 的 `devUrl` 是 `localhost:5173`，Android 上需 `adb reverse tcp:5173 tcp:5173`（写进 `apps/mobile/AGENTS.md` 与脚本提示）。
- **小米开发者选项**：设置 → 我的设备 → 全部参数与信息 → 连点「OS 版本」7 次；开启「USB 调试」「USB 安装」（HyperOS 的 USB 安装需登录小米账号并插 SIM 卡验证，首次可能弹窗确认）；也可用「无线调试」+ `adb pair`，少插线。
- 只编 `arm64-v8a`，APK 预计 12–18MB；首次编译含 rusqlite bundled（SQLite + FTS5）C 代码交叉编译，本机约 5–10 分钟，之后增量。
- 目标版本：`minSdk 26`（Android 8+，覆盖国产 ROM 兼容性）、`targetSdk 36`（按小米新机的行为准备 edge-to-edge 与返回手势）。

### 1.6 系统集成（清单最小化）

| 集成 | 实现 | 阶段 |
|---|---|---|
| 分享到 Note（文字） | `AndroidManifest` 给主 Activity 加 `ACTION_SEND` `text/plain` intent-filter（`exported=true` 且校验文本长度）；Kotlin 在 `onCreate`/`onNewIntent` 缓存文本 → `take_share_intent` / `note://share`；前端按现有 `parseShareText` 规则拼正文 → **自动打开输入面板并预填** | C3 |
| 长按图标快捷方式 | `res/xml/shortcuts.xml` 静态 3 项：写一条（`?compose=1`）、每日回顾（`#/review`）、随机漫步（`#/random`），与 PWA manifest `shortcuts` 对齐 | C3 |
| 系统返回键 / 手势 | 清单设 `android:enableOnBackInvokedCallback="false"`（不启用预测性返回动画，手势/三键统一走 `onBackPressed`）；`MainActivity.onBackPressed` 调 `evaluateJavascript("window.__noteHandleBack()")`，回调 `'exit'` 才 `finish()`；前端维护分级返回栈 | C2 |
| 状态栏 / 手势区 / 键盘 insets | `MainActivity`：`WindowCompat.setDecorFitsSystemWindows(window, false)` + `ViewCompat.setOnApplyWindowInsetsListener`，把 `systemBars` / `ime` 像素换算成 CSS px 写进 `document.documentElement` 的 `--inset-top / --inset-bottom / --kb-h`；`windowSoftInputMode=adjustResize` 兜老系统；WebView 容器底色跟主题色，避免白闪 | C0（spike）/ C2 |
| 每日回顾通知 | Android 13+ 申请 `POST_NOTIFICATIONS`；`AlarmManager`/`WorkManager` 每天定点发本地通知，点击带 `#/review` 打开；通知渠道名走 `copy.ts` 文案 | C3 |
| 打开外链 | `tauri-plugin-opener`（仅 `https://`） | C3 |
| 震动 | `tauri-plugin-haptics` | C2 |
| 主题 / 启动屏 | 浅深色跟随系统（Web 已支持）；Android 12+ 启动屏 = 纸色底（`#FAF8F3`）+ 图标；首帧背景与 `tokens.css` 的 `--bg` 一致；状态栏图标亮暗由 `set_system_bars` 跟随 | C2 |
| 图片选择 / 相机 | C0 先验证 WebView `<input type=file accept="image/*">`；不可用则 `tauri-plugin-dialog` 或 Kotlin `WebChromeClient.onShowFileChooser`；压缩 / 缩略图 / SHA-256 走现有 `domain/transfer/image-process` | C0（spike）/ C2 |
| 应用内更新检查 | 前端 GitHub API 比版本 → 横幅 → 浏览器下载（依赖 VPN 可达；失败静默） | C3 |
| 应用内下载安装 APK | `REQUEST_INSTALL_PACKAGES` + `FileProvider` + `ACTION_VIEW` 安装意图 | C5 |
| 桌面小部件 | Kotlin `AppWidgetProvider` + RemoteViews：「快速记录」4×1 打开输入面板；「每日回顾」4×2 由 Rust/JS 定时写入今日回顾卡（小米需在系统里给 Note 开「桌面快捷方式」权限） | C5 |

**返回键分级栈（`window.__noteHandleBack`）**：输入面板打开 → 收起（保留草稿）→ 菜单/弹层/搜索/对话框打开 → 关闭 → 抽屉打开 → 关闭 → 卡片编辑中 → 取消编辑 → 非首页子路由 → 回 `#/` → 首页根 → `exit`。

### 1.7 签名、版本与发布流水线

**签名（免费，一次生成、永久复用）**：

```bash
keytool -genkeypair -v -keystore ~/.tauri/note-android.jks -alias note \
  -keyalg RSA -keysize 2048 -validity 10000
```

- keystore 不进仓库（与 `~/.tauri/note.key` 同级保管）；离线备份一份——**丢失后新包无法覆盖升级，只能卸载重装（本地数据丢，云端不受影响）**。
- GitHub Secrets：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。
- Gradle 注入 `versionName`（根 `package.json` 版本）与单调递增 `versionCode`；C0 时确认 Tauri 2.13 生成 `versionCode` 的默认规则并固定下来（不满足单调递增就在 `tauri.conf.json` 的 `bundle.android` 或生成脚本里显式写成 `major*10000 + minor*100 + patch`），写入 `docs/release-android.md`，发版前校验。
- 必须 v2 及以上签名（Android 11+ 安装要求；Gradle 默认启用）。

**CI（新增 `.github/workflows/android.yml`，参照 `windows-desktop.yml` 的 `workflow_dispatch` 模式）**：

1. checkout → pnpm 12.30.1 / Node 24 → Java 21（temurin）→ Rust 1.100.1 + `aarch64-linux-android` → `android-actions/setup-android` + `sdkmanager` 装 platform 36 / build-tools 36 / NDK 27 → 缓存 cargo registry、`target` 与 `~/.gradle`；
2. `pnpm install --frozen-lockfile` → `pnpm build`（Web dist）→ `tauri android build --apk --target aarch64`（签名环境变量来自 Secrets）；
3. 产物重命名 `Note_<version>_arm64-v8a.apk` + `SHA256SUMS.txt`；输入 tag 且勾选上传时 `gh release upload --clobber` 到该 tag 的 Release（与 Windows 一致：只往既有草稿 Release 追加，不另起 Release）。
4. 首期不改 `scripts/release-flow.mjs`（改发布脚本属 A2，先人工 `workflow_dispatch`）；稳定后在 C4 把 Android 并入 `pnpm release`：草稿 Release 阶段触发 android workflow → 资产清单加 `Note_<version>_arm64-v8a.apk` 与 SHA256 → 资产齐全才转正 Latest（同步改 `release-lib` 期望清单与测试，先取 A2 批准）。

**小米 / HyperOS 安装与升级**（写进 README「下载安装 · Android」与 `docs/release-android.md`）：

1. 浏览器打开 Release 下载 `Note_<version>_arm64-v8a.apk`；
2. 首次提示「禁止安装未知应用」→ 设置里给浏览器/文件管理「安装未知应用」授权；HyperOS 若开启「纯净模式」需先关闭或安装时选「仍要安装」；部分版本会二次确认「继续安装」；
3. 之后覆盖安装即可，数据保留（同一签名 + 更高 versionCode）；
4. 通知提醒需允许通知；要在后台及时同步/到点提醒，设置 → 应用管理 → Note → 省电策略「无限制」、允许自启动（自愿，不强制）。

### 1.8 网络与同步（沿用桌面端方案，VPN 由系统提供）

- **不预置服务器地址**：手机端与桌面端同一套入口——「设置 › 同步」填写自建 Worker 地址 → 测试并继续 → 登录 / 初始化；`desktopBootOrigin()` 决定启动打开 `local` 库还是已保存服务器对应的库；首次连接把本地模式已有卡片并入并上传，断开不删数据。全部复用现有 `SettingsSync` 桌面分支与 `switchDesktopStore`，移动壳只要 `db_init` 支持换 origin 重开库。
- **VPN 场景**：应用不内置代理，走 Android 系统 VPN（WireGuard / 自备客户端）；VPN 断开时同步失败只体现在安静的离线状态与待同步条数，不清数据、不打断输入，恢复后自动重试（现有引擎退避）；GitHub 更新检查同理，失败静默。
- **token 与服务器记忆**：沿用 `desktopToken.ts`（按规范化 origin 存 localStorage）；设备名上报 `Android 手机`，多端设备列表可辨认。
- **明文禁止**：`usesCleartextTraffic=false`，只接受 `https://` 服务器地址（现有 `normalizeOrigin` 校验）。

---

## 2. 移动端体验设计（flomo 水准）

### 2.1 设计原则

1. **写是主角，界面退后**：手机上第一屏只留「日签 + 卡片流 + 底部输入坞」，回看/知识库/思维工具收进抽屉；不把桌面侧栏、四组导航、顶部输入台一起塞进窄屏。
2. **拇指可达**：高频动作落在下半屏 1/3（输入坞、发送、收起、完成）；顶栏只放低频入口（菜单、搜索）。
3. **纸感一致**：颜色只取 `tokens.css`、文案只取 `copy.ts`；不引入 Material 默认紫/悬浮按钮，不做渐变玻璃拟态；动效只做状态说明。
4. **永不阻塞**：本地先写，同步在后台；不弹「保存成功/同步成功」；输入面板打开期间不因同步/网络抖动打断。
5. **单手容错**：所有可点 ≥ 44px（沿用 `--control-touch`）；危险操作（删除）在输入面板外、需二次确认；返回手势不丢草稿。

### 2.2 页面骨架

**首页（记录）**：

```text
┌──────────────────────────────────┐
│ ☰   note.                · 已同步  🔍 │ 顶栏 44px + 顶部 inset；正常只显示小色点，异常才出字
├──────────────────────────────────┤
│  ┌ 12 ┐ 12月21日 周一 · 写了 3 条      │ 日签头（现有 day-head，吸顶）
│  └ 一 ┘                              │
│  [每日回顾] [随机漫步] [那年今日 2]     │ 回看 chips 一行横滑；随内容滚走不吸顶；设置可关
│                                      │
│  #读书 今天读完了《卡片笔记写作法》…     │ 卡片流：正文 16px / 行高 1.8；日期分组；卡片圆角与纸面阴影沿用现有
│  09:14                        …      │ 「…」44px 命中；长按卡片进入多选
│                                      │
│  #产品 想法：本地优先意味着…            │
│  09:20                        …      │
│  … （底部留白 = 输入坞实测高度 + 底部 inset + 12px）│
├──────────────────────────────────┤
│ ┌────────────────────────────┐   │ 底部输入坞：56px 胶囊（整条可点，内部不做半套按钮）
│ │ ✎  写点什么…        ▸ 写     │   │ 有草稿时占位换「继续写：草稿第一行…」
│ └────────────────────────────┘   │
└──────────────────────────────────┘
```

**输入浮层（M195-01，参考 flomo 移动端；点输入坞 / 分享 / 快捷方式 / 回顾页「去输入台写」进入）**：

```text
┌──────────────────────────────────┐
│   时间线（压暗 + 模糊，点遮罩收起）     │ backdrop-filter: blur + scrim 混色；退场 200ms 下滑
├──────────────────────────────────┤ ← 圆角浮层贴底（随内容长高，默认约 255px；上缘柔影）
│              ▬▬                  │ 居中 36×4 握把；无标题、无「完成」（下滑 / 遮罩 / 返回键收起，草稿保留）
│ ╭──────────────────────────────╮ │ 今日一问单行胶囊（编辑器上方，不换行）；横屏紧凑时隐藏
│ │ — 今日一问 今天学到的一件小事…  填入 │ │
│ ╰──────────────────────────────╯ │
│ 此刻在想什么…（进入即聚焦，键盘弹起）   │ 编辑器吃剩余高度（空态约 3 行）；沿用现有富文本与行内格式
│ [附图缩略图]                      │ 选图后缩略图条贴在编辑器底部
│ ┌ #标签 / @提及 候选（贴底停靠）──┐ │ fixed 锚在工具行上方，不遮发送键（completionDock）
│ #  #[图]  Aa  ≡  @  🔒        (▸) │ 单行等宽图标（≥44px）+ 右侧 44×44 圆形发送键（空态灰 / 有内容金）
└──────────────────────────────────┘
```

- **折叠态只做一件事**：输入坞是一个整条可点的大按钮，点开输入面板；不在折叠态放图片/发送等半套控件，避免「点了没反应」与重复入口。有草稿时显示草稿摘要，降低「写了一半点返回」的损失感。
- **发送后行为（连续记录优先）**：发送成功 → 轻震 + 清空内容与图片 + **浮层保持展开、键盘不收起**（可连续记多条），点遮罩 / 抓条下滑 / 返回键收起回列表；新卡在时间线亮起 600ms 金晕（现有 `fresh` 动效）。取消/返回 → 保留草稿、收起键盘；草稿落 `note.draft.<draftKey>`（首页 `main`、标签页各自 key，沿用现有机制）。
- **标签页**：`TagView` 也有输入台（默认带 `#当前标签`）；Android 上同样用底部输入坞 + 输入面板，预填逻辑不变。
- **预填自动展开**：PWA 分享参数、分享 intent、回顾页「去输入台写」都把文本交给输入面板 → 面板自动打开并聚焦末尾，而不是只填在折叠的坞里。

**抽屉（侧栏）**：宽 `min(84vw, 320px)`；保留现有四组（记录 / 回看 / 书写 / 思考）+ 标签树 + 同步状态 + 设置入口；行高 ≥ 48px；顶部/底部 inset；底部「设置」改为整行按钮（现在是一排小图标，手机上太小）；点遮罩、返回键、选中跳转都关闭。搜索仍是全屏浮层（现有 `SearchOverlay`），进入自动聚焦。

**回看 / 书写 / 思考 / 统计 / 设置**：单列可用即可（现有响应式已覆盖大部分）；本轮统一三件事：顶部安全区、底部 `inset + 7rem` 留白、手机上的页头字号与留白（U2 抽样截图核对）。设置页在手机上全屏展示，同步页复用桌面端连接流程（填地址 → 测通 → 登录）。

### 2.3 布局实现要点（易漏点）

- 首页与标签页两处 `ComposerDock` 都要在 Android 换成底部坞；`HomeView` 里 `activeDate` 筛选时隐藏输入台的条件保持原样。
- `.feed-shell` 是锁高容器（`100dvh`），底部坞**放在滚动容器 `.feed-scroll` 之外**（贴 `.feed-shell` 底边）；`.feed-scroll` 的 `padding-bottom` 改为 `calc(var(--compose-dock-h, 56px) + var(--inset-bottom) + 12px)`，`--compose-dock-h` 由 ResizeObserver 写回，兼容字体放大与安全区变化。
- 移动端样式全部收在 `@media (max-width: 767px)` 与 `html[data-platform='android']` 下，桌面端 HTML/CSS 与现有视觉快照零变化；PWA（浏览器）暂不切底部输入坞（本轮只改 Android 壳，避免牵动现有移动截图与 PWA E2E）。
- 输入浮层是 `position: fixed; inset: 0 0 var(--kb-h) 0` 的贴底容器，内容自适应高度（`max-height: 100%`），键盘弹起时不依赖 `100vh`；浮层打开时锁 `body` 滚动、`#root` inert，草稿与返回键栈不变。样式全部迁到 `styles/mobile-compose.css`（`html[data-platform='android']` 限定，保留原有 `mobile-shell.css` 的坞 / 抽屉 / 顶栏规则）。

### 2.4 与 flomo 移动端能力对照

| flomo 移动端 | note 现状 | Android 版落点 | 阶段 |
|---|---|---|---|
| 首页底部输入框，点开编辑框，右下发送 | 输入台在首页/标签页顶部（桌面式） | 底部输入坞 + 底部输入浮层（M195-01 对齐 flomo 形态） | C2 / M195-01 |
| 首页下拉出快捷入口（回顾 / 随机漫步，可关） | 侧栏有入口；首页有胶囊/那年今日按钮 | 日签下「回看 chips」一行，设置可关 | C2 |
| 分享到 flomo（系统分享） | PWA `share_target` + `parseShareText` 已有 | `ACTION_SEND` 文本 → 打开输入面板预填 | C3 |
| 长按图标快捷方式 | PWA manifest `shortcuts`（写一条 / 每日回顾）已有 | Android 静态快捷方式 3 项 | C3 |
| 每日回顾通知提醒 | 仅应用内轻提示（桌面走系统通知） | 本地通知 + 点按直达回顾页 | C3 |
| 离线可写 + 云同步 | Rust LocalDb 本地优先 + 同步引擎已有 | `apps/mobile` 复用，直连自建 Worker（VPN） | C0/C1 |
| 标签树、搜索、热力图、回顾、随机漫步 | Web 已有 | 手机布局收口（抽屉 / 全屏浮层） | C2 |
| 长按进入多选 | 多选入口在菜单里 | 长按卡片进多选（复用 `useNoteMultiSelect`） | C2 |
| 语音输入 | 仅 macOS 系统听写 | 先用输入法语音键；原生识别 C5 评估 | C5 |
| 安卓桌面小部件（快速记录 / 每日回顾 / 周统计） | 无 | 快速记录 + 每日回顾两件套 | C5 |
| 统计分享图 | 无 | 不做（本轮非目标） | — |

### 2.5 视觉与手感细节（延续「纸 · 墨 · 金」）

- **签名元素**：底部「墨条」输入坞（纸底细描边胶囊 + 墨色占位 + 金点提示），全屏仅此一处有意为之的视觉记忆点，其余保持安静。
- **字体**：小米系统自带 MiSans；`--font-sans` 链尾为系统无衬线，会自然落到 MiSans，无需新增字体文件；衬线/楷体等字体在 MIUI 上可能缺失，回退到系统字体或 `--font-sans`（真机确认一次）。**不内置 CJK 字体**（单个字重 5MB+）。字号阶梯手机端：页题 19 / 日签标题 15 / 正文 16（用户可调）/ 辅助 12 / 时间戳 11.5；行高沿用 `--reading-leading`（1.85）。
- **宽度与密度**：验收覆盖 390×844、412×915、430×932 三档（大屏旗舰实际 CSS 宽度以真机为准）；卡片内边距 14px、圆角沿用令牌；输入坞高 56px、左右 12px；抽屉行 48px。
- **触感**：发送成功 `impactLight`；切换快捷 chip / 抽屉项 `selection`；撤销删除 `warning`（C2 接入 `tauri-plugin-haptics`，设置可关）。
- **动效**：输入面板 280ms 上滑（`cubic-bezier(0.22, 1, 0.36, 1)`），收起 200ms；抽屉 240ms；新卡金晕 600ms；全部受 `prefers-reduced-motion` 约束；滚动只用 `transform/opacity`。
- **启动**：启动屏（纸色 + 图标）→ `index.html` 的 `note.` 呼吸占位 → 首帧；首帧底色与 `--bg` 一致不闪白；冷启目标 ≤ 1.5s。
- **深色**：OLED 上 `--bg` 深色保持现有 `#141210` 墨色（不发灰、不纯黑刺眼），状态栏/导航栏图标随主题切亮色。

---

## 3. 里程碑与任务卡拆解

先独立提交决策：**ADR-0067《Android 客户端：Tauri 2 独立移动壳与运行时能力层》**（`docs(adr):` 独立 commit，先于实现）。以下卡号仅为建议，按当时活区顺延。

| 阶段 | 卡（建议） | 内容 | 档位 | 预估 |
|---|---|---|---|---|
| C0 空壳跑通 + 风险 spike | M185-01 | 工具链 + `apps/mobile` 脚手架（Rust `DbActor` 含换库、`db_*` 命令、`tauri.conf`、包名/图标/启动屏、签名调试）+ **IME 组合输入 / file input / insets 键盘三件套真机 spike** + `android.yml` 出 debug/release APK | L（跨工具链 + 多风险点，拆「工具链与空壳」「三项 spike」两步） | 4–5 人日 |
| C1 能力层 + 同步 | M186-01 | `app/runtime.ts` 能力层 + `platform='android'` + 桌面专属 hooks 门控 + Android 备份/设备名/设置文案/关于页 + 服务器切换（`db_init` 换 origin）+ 单测补齐 | M | 2–3 人日 |
| C2 手机骨架 | M187-01 | 底部输入坞 + 全屏输入面板 + 抽屉移动化 + 返回键分级栈 + insets/键盘/状态栏 + haptics + 回看 chips + 长按多选 + 移动截图/E2E（U3） | L | 4–6 人日 |
| C3 系统集成 | M188-01 | 分享 intent（文字）、静态快捷方式、每日回顾通知、打开外链、GitHub 版本检查横幅、预填自动展开 | M | 3–4 人日 |
| C4 发布闭环 | M189-01 | `android.yml` 签名发布 + 草稿 Release 追加 + SHA256 + README/`release.md` 小米安装指引 + versionCode 校验（改发版脚本前先取 A2 批准） | M | 1–2 人日 |
| C5 打磨（可选） | M190-01/02 | 小部件（快速记录 / 每日回顾）、图片分享导入、原生语音评估、应用内下载安装 APK、冷启动与帧率预算 | L | 4–8 人日 |

### 各阶段验收（可测、可复现）

- **C0**：小米真机安装 APK 打开进入首页；写 3 条含中文与 `#标签` → 杀进程重开仍在；搜索命中；CI 产物可下载安装；`arm64-v8a` APK ≤ 20MB；`cargo clippy -D warnings` + `cargo test`（`apps/mobile`）绿；**三项 spike 有明确结论**：① 中文输入法（搜狗/讯飞/小爱各一种）在现有 `RichComposerField` 的组合输入、删除、换行、光标不丢不跳；② `<input type=file>` 能拉起系统相册/相机；③ 键盘弹起时页面可按 `--kb-h` 顶起，状态栏/手势区留白正确。
- **C1**：设置 › 关于显示「Android 客户端 · vX」；本地模式文案「数据只保存在这台手机」；设置 › 同步填 Worker 地址 → 测通 → 登录后与 Mac 双向同步，首次连接把本机卡片并入并上传；关闭 VPN 时显示离线/待同步、恢复后自动追平；导出备份落到「下载/note」并提示正确；单测覆盖 `detectRuntimePlatform` 与每个被门控的桌面 hook。
- **C2**：390×844 / 412×915 / 430×932 × 浅色 / 深色 + 空态 / 有数据截图自评（U3）；`pnpm ui:audit home` 移动视口 0 serious、无横向溢出；`e2e` 新增移动壳 spec（输入坞→面板→发送→连续发→`完成` 回列表→卡片出现、返回键逐级收起、抽屉 ≥ 44px、草稿摘要、标签页默认 `#tag`、回顾页预填自动展开面板）；快速连写 20 条后立刻杀进程重开全在。
- **C3**：微信 / 浏览器分享文字到 Note → 输入面板已预填；长按图标出现 3 个快捷方式直达；每日回顾通知到点弹出、点按进 `#/review`；有新 Release 时关于页出现「发现新版本」，点按跳浏览器（VPN 下）。
- **C4**：GitHub Release 出现 `Note_<v>_arm64-v8a.apk` + `SHA256SUMS.txt`；在旧版上覆盖安装成功、数据保留；README 中文 + 英文安装段更新；`docs/release-android.md` 记录签名密钥位置、versionCode 规则与丢失后果。
- **C5**：桌面添加「快速记录」「每日回顾」小部件可用（HyperOS 开启桌面快捷方式权限后）；应用内下载 APK 可拉起系统安装器；冷启动 ≤ 1.5s、长列表滚动无明显掉帧。

---

## 4. 风险与对策

| 风险 | 概率/影响 | 对策 |
|---|---|---|
| Android 15+ 强制 edge-to-edge，状态栏/手势条/输入法遮挡（HyperOS 4 新机必遇） | 高 / 高 | **C0 就做 insets + 键盘 spike**：`MainActivity` 监听 insets 写 `--inset-* / --kb-h`，`adjustResize` 兜底；C2 三套输入法核验；面板高度用 `dvh - kb` 而非 `100vh` |
| 富文本 `contenteditable` 在 Android WebView 的输入法组合态（拼音组合、删词、光标跳、撤销） | 中 / 高 | **C0 前置验证**（不是 C2）；若坏：监听 `compositionstart/end` 在组合期抑制受控重渲染，或对移动端改用平台原生/降级输入控件；验收用真机输入法各打 50 字 |
| `<input type=file>` 在 Tauri Android WebView 不可用 | 中 / 中 | C0 spike；兜底 `tauri-plugin-dialog` 或 Kotlin `onShowFileChooser` |
| 预测性返回 / 手势导航吞掉返回逻辑 | 中 / 中 | 关闭 `enableOnBackInvokedCallback`，统一 `onBackPressed` → `__noteHandleBack` 回 `'exit'` 才 `finish()`；手势与三键都真机测 |
| NDK 交叉编译 rusqlite bundled（SQLite + FTS5）失败或慢 | 中 / 中 | 固定 NDK 27（本机与 CI 同版）；先跑 `cargo check --target aarch64-linux-android`；CI 缓存 cargo registry + target；本机装工具链已拍板 |
| 桌面专属命令在 Android 被误调（`isTauri()` 语义过宽） | 高 / 中 | C1 统一走能力层；每个桌面 hook 加显式门控 + 单测；真机逐页巡检 |
| VPN 未开时同步 / 更新检查失败被误解为坏掉 | 中 / 中 | 失败只体现为安静离线态与待同步数，不弹错；恢复自动重试；安装/使用说明写明「同步与更新检查需要网络可达（可开系统 VPN）」 |
| HyperOS 杀后台导致同步滞后 / 通知不到 | 中 / 中 | 打开即同步（已有）；安装指引写明省电策略「无限制」与自启动；通知走系统闹钟而非常驻服务 |
| HyperOS 纯净模式 / 安装未知应用拦 APK | 中 / 中 | README 与 Release 说明写清放行步骤；覆盖升级保持同签名与递增 versionCode |
| 签名密钥丢失，无法覆盖升级 | 低 / 高 | keystore 离线备份 + 文档醒目标注；与 `~/.tauri/note.key` 同样保管 |
| 杀进程丢最后一笔写入 | 低 / 高 | 本地写路径保持「微任务批量 invoke」无防抖；验收加「连写 20 条立刻杀进程」；Rust `db_exec_batch` 事务提交后再回包 |
| `apps/mobile` 新增源码触发仓库守卫 / 构建成本 | 中 / 低 | Rust 文件 ≤ 600 行按职责拆、禁 `println!/dbg!`；独立 CI job 缓存；`verify` 默认链只加 clippy/test，不加 Android 编译 |
| 移动端改版打回归桌面视觉快照 / E2E | 中 / 中 | 移动端样式收在 `@media (max-width: 767px)` 与 `html[data-platform='android']` 下；每张卡跑 `verify:scoped`，L 卡收尾 `verify:full` |
| 改发版脚本 / 新增依赖触碰 A2 | 中 / 低 | C4 前单独取批准；Tauri 插件只用官方 `opener` / `haptics`（通知走 Kotlin，不额外引插件），不引 Capacitor 等 JS 依赖；PR 写明插件 KB 与权限 |

---

## 5. 真机验收清单（小米 17 Max · HyperOS 4）

| # | 场景 | 通过标准 |
|---|---|---|
| 1 | 安装 / 覆盖升级 | 浏览器下载 APK 安装成功（按指引放行纯净模式/未知应用）；旧版覆盖后笔记还在 |
| 2 | 冷启动 / 热启动 | 冷启 ≤ 1.5s 到可输入；热启 ≤ 0.5s；无白屏闪烁；启动屏纸色与首帧一致 |
| 3 | 记录 | 底部墨条 → 面板 → 中文输入（组合词、删词、换行、长按选词）→ 发送；面板保持可连续记；`完成` 回列表新卡落墨；连续发 20 条不卡 |
| 4 | 键盘与 insets | 面板随键盘上推，工具条与发送按钮始终可见；收起键盘不丢草稿；输入坞不被手势条遮挡；系统字体放大 1.3× 布局不破 |
| 5 | 返回键 / 手势 | 面板 → 弹层 → 抽屉 → 子页 → 首页逐级返回；编辑中返回保留草稿；根页面返回退出 |
| 6 | 图片 | 相册多选 + 拍照；压缩后上传；大图预览可关 |
| 7 | 分享到 Note | 浏览器 / 微信分享文字 → 自动打开输入面板并预填，原文链接附在末尾 |
| 8 | 快捷方式 | 长按图标出现 写一条 / 每日回顾 / 随机漫步，直达正确页面（写一条进面板） |
| 9 | 离线与同步 | 飞行模式写 5 条 + 搜索 + 回顾；连写 20 条立刻杀进程重开全在；联网后自动同步到 Mac；Mac 新写的出现在手机 |
| 10 | 服务器登录（VPN） | 设置 › 同步填 Worker 地址 → 测通 → 登录 → 设备列表显示「Android 手机」；首次连接本机卡片并入上传；关 VPN 显示待同步、开 VPN 自动追平 |
| 11 | 备份 / 导出 | 导出 ZIP 落到「下载/note」，文件管理可见；从备份恢复成功 |
| 12 | 通知 / 更新 | 每日回顾通知到点出现、点按直达；有新版本时提示并能打开 Release（VPN 下） |
| 13 | 外观与系统 | 深色跟随系统（OLED 不发灰）；状态栏图标亮暗正确；分屏/小窗可恢复；120Hz 滚动无明显掉帧 |

自动化补充：新增 `e2e/mobile-shell.spec.ts`（390×844 + 412×915）；视觉截图加 430×932 与深色移动档；`pnpm ui:audit home review settings`；每次 M 卡 `pnpm verify`、L 卡 `pnpm verify:full`；`apps/mobile` 进 CI `rust` job（`cargo clippy` + `cargo test`）。

---

## 6. 拍板与默认值

**已拍板**（见 §0）：目标机、同步与 VPN、底部输入、本机构建。

**默认按以下处理，动手后可随时改**：

- applicationId `com.note.mobile`；包名/应用名显示 `Note`；图标沿用 `apps/web/public/icons/icon-512.png` 生成各密度资源。
- 只出 `arm64-v8a`（个人自用；需要模拟器时再加 `x86_64` 构建变体）。
- C3 的每日回顾通知默认关闭，用户在设置里开启并授权通知；C5 的小部件与原生语音不进首版。
- 不改 PWA/Web 端现有顶部输入台；本轮底部输入坞只作用于 Android 壳。
