# ADR-0067 · Android 客户端：Tauri 2 独立移动壳与运行时能力层

状态：采纳（2027-01-01，M185-01）
复审：2027-07（触发：Android 壳目录结构、移动端交互形态、APK 分发方式或同步鉴权方式调整）

## 背景

- 现状：产品已有 Web（PWA，响应式 + 分享目标 + 离线壳）与 Tauri 2 桌面壳（macOS / Windows，Rust `note-local-db` 本地优先 + 跨源 Bearer 同步）。`docs/design/android-mobile-plan.md` 已评审并拍板路线 C：小米手机个人自用，自签名 APK 挂 GitHub Release，不走商店，现金成本 0。
- `apps/desktop` 的 Rust 模块约六成是桌面独占（托盘 / 全局快捷键 / 深链 / 单实例 / 窗口几何 / `osascript` 听写 / Tauri updater），直接把它变成 Android 目标要在同一 crate 里大量 `cfg(desktop)`，回归面覆盖 macOS + Windows 两条现有发布链。
- 前端 `isTauri()` 同时承担「有本地 IPC」与「是桌面壳」两种语义：Android 壳会误触 `update_check` / `show_notification` / `set_review_status` / `take_capture_items` / `dictation_control` / `reveal_in_finder` 等桌面专属命令。
- 手机端当前是「桌面布局压缩」（输入台在顶部），与 flomo 水准的移动体验（底部输入、单手可达、系统分享 / 快捷方式 / 通知）有差距。

## 决策

1. **新建独立移动壳 `apps/mobile`**：Tauri 2 Android，crate `note-mobile`，applicationId `com.note.mobile`，复用 `apps/web/dist` 与 `packages/local-db/rust`；只实现移动端需要的 `db_init / db_exec_batch / db_search / db_history / db_doc_history` 与少量系统命令（备份写 MediaStore Downloads、分享 intent 缓存、外链、震动、系统栏亮暗）；**不改 `apps/desktop`**。
2. **前端新增运行时能力层**（`apps/web/src/app/runtime.ts`）：`detectRuntimePlatform(hasTauri, ua)` 返回 `web | macos | windows | android`，能力集合区分 `localIpc / desktopShell / androidShell / tray / updater / captureWindow / dictation / mediaStoreBackup`；平台 `android` 加入 `SettingsPlatform` 与文案；所有桌面专属 hook / 命令调用改为按能力门控。本地存储继续复用 `DesktopNoteStore` + `db_*` 契约。
3. **移动端交互形态**：Android 平台采用「底部输入坞 + 全屏输入面板」（首页与标签页两处输入台都换），桌面端顶部输入台与 PWA 现有移动布局不变；视觉延续「纸 · 墨 · 金」，不引入新的设计体系。
4. **系统集成最小集**：`ACTION_SEND` 文本分享入 Note（预填并自动打开输入面板）、长按图标静态快捷方式（写一条 / 每日回顾 / 随机漫步）、系统返回键分级栈（关闭 `enableOnBackInvokedCallback` 统一走 `onBackPressed`）、insets/软键盘桥、每日回顾本地通知、GitHub Release 版本检查（浏览器下载）。
5. **同步沿用桌面端方案**：不预置服务器地址，设置里填自建 Worker 地址 → 测通 → 登录；Bearer token 按 origin 存本机，`db_init` 支持换 origin 重开库；不内置代理，网络不可达由系统 VPN 解决；只允许 HTTPS。
6. **分发**：自签名 keystore（不进仓库）；GitHub Actions `ubuntu-latest` 只出 `arm64-v8a` APK，产物 `Note_<version>_arm64-v8a.apk` + `SHA256SUMS.txt` 追加到既有草稿 Release；不接入应用商店、不做应用内静默安装；应用内下载安装器留作后续可选。
7. **依赖白名单**：只允许 Tauri 官方 `tauri-plugin-opener`、`tauri-plugin-haptics`（通知走原生 Kotlin 闹钟）；不引入 Capacitor 等 JS 运行时依赖；Web 端运行时依赖零新增。

## 备选与否决理由

- **复用 `apps/desktop` 加 Android 目标**：桌面 5 个模块全是平台专属，`cfg` 分散且会牵动 macOS / Windows 两条发布链的 CI 与更新器；移动壳只需约 250 行 Rust 即可复用同一 `note-local-db`，隔离风险更划算，否决。
- **WebView 壳加载在线实例（原评估路线 B）**：依赖在线实例首屏可达（国内 `workers.dev` 不稳）、离线靠 WebView Service Worker 不可控、本地库退化为 OPFS；与桌面端 Rust LocalDb 语义不一致，也拿不到系统融合能力，否决。
- **Capacitor / 纯 PWA 包装**：新增 JS 运行时依赖违反红线，且本地库与分享/快捷方式仍要另写原生；Tauri 2 Android 官方支持、与桌面同栈，否决。
- **复用桌面端顶部输入台只做适配**：窄屏输入台占掉首屏且远离拇指，达不到 flomo 级单手记录体验；改为仅 Android 走底部输入坞，桌面不动，否决「只压缩布局」。
- **应用内自动下载并拉起安装器作为首版能力**：需 `REQUEST_INSTALL_PACKAGES` + `FileProvider`，每次仍要用户确认，对个人自用收益低；首版走浏览器下载，留 C5 评估，否决提前引入。

## 兼容性与后果

- **协议 / 服务端 / 本地库 schema 零变化**：复用现有同步协议、CORS 白名单（`tauri.localhost`）与 `note-local-db`；Worker 无需改动。
- **桌面端**：`isTauri()` 收敛为能力层属于共享层改动，必须补单测并跑桌面 E2E / `verify:full` 防回归；桌面 UI 与命令契约不变。
- **Web / PWA**：移动端样式收在 `@media (max-width: 767px)` 与 `html[data-platform='android']` 下，本轮不动 PWA 顶部输入台。
- **包体与成本**：新增 `apps/mobile`（Rust 约 300–500 行 + 生成物 `gen/android`）；APK 约 12–18MB；现金成本 0（自签名 + 公开仓库 Actions + Release 附件）；签名密钥丢失将无法覆盖升级（写入 `docs/release.md` 并离线备份）。
- **权限**：`INTERNET`、`POST_NOTIFICATIONS`（Android 13+）；备份走 MediaStore 不需要存储权限；`usesCleartextTraffic=false`。
- **测试与质量门**：`apps/mobile` Rust 进 CI `rust` job（clippy + test）；新增移动壳 E2E 与 390 / 412 / 430 视口截图；`verify` 默认链不加 Android 编译。

## 验收与回滚

- 验收：按 `docs/design/android-mobile-plan.md` C0–C4 各阶段验收清单执行；`pnpm verify` 全绿、L 卡 `pnpm verify:full` 通过；小米真机安装 APK 完成 C0 三项 spike（IME 组合输入、文件选择、键盘 insets）。
- 回滚：删除 `apps/mobile` 并回退 `runtime.ts` 能力层与移动壳组件相关提交即可；不影响 Worker、同步协议与桌面端数据。
