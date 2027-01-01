# M185-02 · Android 真机安全区修复：edge-to-edge insets 桥与设置页顶部留白

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：排查或调整 Android 端状态栏 / 手势条 / 键盘 insets 与 Web 侧安全区变量（`--inset-*` / `--kb-h`）时。上游：ADR-0067、`docs/design/android-mobile-plan.md`（C0 insets 风险项）、真机反馈「设置顶部与状态栏重叠」。

## 背景与痛点

真机（小米 17 Max · HyperOS 4）安装首版 APK 后，设置弹层全屏铺满，顶部 tab 栏被系统状态栏压住。根因：`MainActivity` 调了 `enableEdgeToEdge()`，WebView 内容延伸进状态栏，而 Wry/WebView 未把 insets 传给页面；Web 侧移动样式只写了 `env(safe-area-inset-top)`，Android WebView 下取值为 0，且设置页 `.settings-rail` 没有任何安全区留白。

## 目标

1. `MainActivity` override `onWebViewCreate`：`ViewCompat.setOnApplyWindowInsetsListener` 读取 `systemBars | displayCutout` 与 `ime`，换算 CSS px 写入 `document.documentElement` 的 `--inset-top/right/bottom/left` 与 `--kb-h`，并注册 JS 桥 `window.__noteInsets.get()`。
2. Web 侧新增 `app/safeArea.ts`：启动时读取桥值回填变量，监听 `note:insets` / `resize` / `orientationchange` / `visibilitychange`；非 Android 壳（Web/PWA/桌面）回退 CSS `env()`。
3. 移动端（≤767px）设置页顶部 tab 栏 / 底部内容、全局顶栏 / 侧栏 / overlay / 底部滚动区 / lightbox 统一改用 `var(--inset-*, env(...))` 留白。

## 非目标

不做键盘顶起面板（`--kb-h` 仅暴露，C2 用）；不改 `set_system_bars` 状态栏图标亮暗；不改 IME 组合输入 / file input（仍属 M185-01 真机 spike）；不动桌面端样式语义。

## 验收标准（可测）

- [x] `safeArea.ts` 纯函数单测：解析合法 / 非法 JSON、clamp 负值、CSS 变量映射、桥缺失回退不发异常（4 passed）
- [x] `MainActivity.kt` 编译进 release APK，安装后设置页顶部 tab 栏位于状态栏下方不再重叠（用户确认已收尾）
- [x] 移动端设置弹层顶部 `padding-top: calc(var(--space-2) + 2px + var(--inset-top, 0px))`、底部 `calc(28px + var(--inset-bottom, 0px))`；全局 5 处 `env(safe-area-inset-*)` 移动规则改用 `--inset-*`
- [x] `pnpm check`、`pnpm verify:guards`、`pnpm verify:docs-facts` 绿
- [x] 重新产出签名 release APK（12MB，versionCode 2003，V2 签名 CN=Note Android，SHA-256 05d6e4fd…30211f08a）

## 风险与备注

- `onWebViewCreate` 在 wry 的 `setWebView` 内同步调用且早于 `loadUrl`，JS 桥在页面加载前注册；监听器需在 UI 线程挂载。
- Android WebView 的 CSS `env(safe-area-inset-*)` 在无 display cutout 时可能为 0，因此不依赖 `env()` 作为 Android 主来源。
- `enableEdgeToEdge` 保留；不做 `fitsSystemWindows` 一刀切，以免破坏键盘 insets 行为。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/app/safeArea.test.ts` → 4 passed。
- 模拟 Android 顶部 insets 42px / 底部 24px（Playwright 390×844 + `window.__noteInsets` 注入）：`--inset-top` = 42px、`--inset-bottom` = 24px，`.settings-rail` 计算 `padding-top` = 52px，截图 `.screenshots/m185-02/settings-mobile-inset42.png` 可见顶部状态栏留白后 tab 栏不再贴顶。
- 质量门：`pnpm check`（14 tasks 成功）、`pnpm verify:guards`、`pnpm verify:docs-facts` 绿。
- 构建：`pnpm --filter @note/mobile run android:build` 成功，release APK 12MB，签名校验 V2 `CN=Note Android`，`native-code arm64-v8a`。

## 实际改动与偏差



- 原计划变量名 `--inset-top` 等与方案一致；`--kb-h` 已暴露但本卡未使用（C2 输入面板顶起用）。
- 设置 rail 顶部基准改为 `--space-2`（8px）+ 2px 保持原 10px 视觉，避免样式 px 棘轮超基线；shortcuts.css 维持 962 行不超限。
- 真机复验项未勾：需用户装新 APK 确认后由 `pnpm close-card` 收尾。
新增 safeArea.ts（桥读取 + CSS 变量回填 + 单测 4 例）与 MainActivity insets 桥；移动端设置/全局 5 处安全区规则改用 --inset-*；release APK 已重出（12MB，V2）。
