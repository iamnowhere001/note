# M186-01 · Android 极致性能优化：冷启动降载、滚动跳过布局与输入跟手

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：调整 Android 壳启动、WebView 渲染、卡片流、键盘 insets 或空闲任务调度时。上游：`docs/design/android-mobile-plan.md`、ADR-0067、M185-04；依赖：M185-02（insets 桥）、M185-04（手机骨架）。

## 目标

1. **冷启动降载**：Android 壳不再误走桌面全量视图预取（当前 `store.kind === 'desktop'` 把 learn/settings/docs 等 ~2MB 分块在启动后空闲解析）；改为 Android 专属轻量预取（仅 review/random/weekly）并延后空闲槽；首启自动同步延迟到首屏交互后（900ms）且输入聚焦时跳过 15s 轮询同步。
2. **滚动跳过离屏布局**：Android 壳卡片流使用 `content-visibility: auto` + 靠近视口才实测「展开」溢出（共享 IntersectionObserver），首屏挂载卡片 60→30；避免 60 张卡片首帧强制回流 + 60 个 ResizeObserver。
3. **输入跟手**：原生 insets 只在值变化时推、按帧合并、只写变更的 CSS 变量（键盘弹起动画不再每帧重写 5 个变量并回读桥）；移除冗余 JS 回读事件；WebView 启动底色 / 启动主题窗背景 / 图标亮暗按上次主题预热，消除冷启白闪与深色错闪。
4. **首帧细节**：`theme-init.js` 预写阅读字体 CSS 变量（避免首帧默认字体→偏好字体全列表重排）；`index.html` 启动占位带纸/墨底色；LLM 偏好解析按原始串缓存（首屏 60 卡反复 `useSyncExternalStore` 不再重复 JSON.parse）。
5. 量化与回归：单测覆盖预取计划 / 分页 / 观察器 / 主题初始化 / 偏好缓存；Android Kotlin 编译通过；`pnpm verify` 与 `pnpm verify:full`（或记录偏差）绿。

## 非目标

不改同步协议 / 数据库 schema / 数据口径；不改桌面端与 PWA 的布局与预取策略（新逻辑收在 `android` 平台判定下）；不引入新运行时依赖；不改产品视觉（不关模糊、不改卡片外观）；不做文档域首屏懒加载（记录为后续候选项）；不改发版与签名流程。

## 规模说明

- 为何不拆：冷启动 / 滚动 / 输入共同争夺 Android WebView 主线程与首帧预算，原生 insets 合并与前端首帧/滚动优化需在同一次构建里验证（Kotlin + Web dist 一起打包）；拆开会留下「预取降载了但滚动仍强制回流」的半收益中间态，无法用同一次 APK 验收。
- 回滚顺序：先 revert `MainActivity.kt` / `res/*` 原生侧（恢复原 insets 推送与默认主题），再 revert `mobile-shell.css` / `MemoCard` 测量 / `MemoList` 分页，最后 revert `viewPrefetch` / `useSync` / `theme-init.js` / 偏好缓存（各步均带平台门控，可独立回退）。
- 每步验证：预取/分页/观察器/主题/偏好各有纯逻辑单测；`pnpm check` + 受影响 E2E；`pnpm build` + `verify:budget`；`./gradlew :app:compileUniversalReleaseKotlin` 或 `pnpm android:build` 验证 Kotlin 与 APK；`pnpm test:bench` 对照滚动与启动基线。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | Android 视图预取降载 + 空闲延迟；首启同步延迟、输入时跳过轮询 | `app/viewPrefetch.ts`、`app/useViewPrefetch.ts`、`app/useAppLocalState.ts`、`app/pacing.ts`、`hooks/useSync.ts`、`app/viewPrefetch.test.ts`、`app/pacing.test.ts` | vitest + `pnpm check` | — |
| 2 | 首帧底色 / 字体预写 / LLM 偏好解析缓存 | `public/theme-init.js`、`index.html`、`domain/prefs/llmPrefs.ts`、`domain/ai/taskFlags.ts`、`hooks/useLlm.ts`、`app/themeInit.test.ts`、偏好测试 | vitest + build | — |
| 3 | 卡片流离屏跳过布局 + 懒测溢出 + 移动首屏分页 | `components/notes/nearViewport.ts`、`useMemoCardController.ts`、`MemoList.tsx`、`components/notes/feedPaging.ts`、`styles/mobile-shell.css`、对应单测 | vitest + 移动 E2E + 截图对照 | 2 |
| 4 | 原生 insets 去重/按帧合并/按变量写入；移除冗余事件回读；启动主题色预热 + splash/window 背景 + WebView 底色 | `MainActivity.kt`、`res/values/themes.xml`、`values-night/themes.xml`、`values/colors.xml`、`values-night/colors.xml`、`values-v31/themes.xml`、`app/safeArea.ts`、`safeArea.test.ts` | Kotlin 编译 + APK 构建 + 单测 | 1 |
| 5 | 收尾：bench 对照、质量门、卡尾证据、CHANGELOG | 卡、`docs/tasks/README.md`、`CHANGELOG.md`、`docs/design/android-mobile-plan.md`（如需） | `pnpm verify` / `verify:full` / `test:bench` | 1–4 |

## 验收标准（可测）

- [x] Android 预取计划只含 `review/random/weekly`（不含 learn/stats/docs/settings），Web/桌面计划不变；空闲槽在 Android 延后到 6s
- [x] Android 首启同步延迟 900ms 生效，输入聚焦（input/textarea/contenteditable）时跳过 15s 轮询；Web/桌面行为不变
- [x] `theme-init.js` 首帧前写对主题 + 阅读字体三变量，坏存储/未知值按默认回退；`index.html` 首帧有浅/深底色
- [x] LLM 偏好同 raw 只解析一次且写入不污染缓存（含开关/任务开关）
- [x] 卡片溢出测量在 Android 走共享 IntersectionObserver 懒测，非 Android 维持首帧实测；共享观察器取消/触发语义有单测；Android 首屏分页 30 / 后续 45，Web 60/60 不变
- [x] Android `.memo-item` 非菜单/编辑态启用 `content-visibility: auto`，打开菜单时解除裁切
- [x] `MainActivity` insets 值不变不推、按帧合并、仅写变更变量；native 不再 dispatch 回读事件，initSafeArea 仍能回填桥值；启动底色按上次主题预热
- [x] `pnpm check` 绿、受影响单测/E2E 绿、`pnpm verify` 绿、`pnpm verify:full` 绿（或记录偏差）、Android Kotlin 编译通过

## 验收证据（L 档必填）

- **单测**：`pnpm --filter @note/web exec vitest run` 跑本次 8 个相关测试文件 37 passed（`pacing` / `viewPrefetch` / `themeInit` / `nearViewport` / `feedPaging` / `llmPrefs` / `taskFlags` / `safeArea`）；其中 `safeArea` 新增 1 例断言 `initSafeArea()` 启动回填桥值、监听 resize/orientation/visibilitychange、不再订阅 `note:insets` 回读。
- **质量门**：`pnpm check` 通过（oxlint 0 error、typecheck 通过）；`pnpm verify` 最终改动后重跑 `VERIFY_OK（32.6s）`（含 `verify:budget` 首屏预算）；`pnpm verify:full` 通过 `VERIFY_FULL_OK（261.0s，311 passed / 5 skipped）`，日志 `/tmp/m186-verify-full.log`；该次 full 跑在最终补一条 `safeArea` 单测与最终 CHANGELOG 之前，随后已重跑 `pnpm verify` 与 8 文件单测补验。`.metrics/gate.json` 记录的 head 为提交前旧 HEAD `21b5d98`（证据门只软提示）。
- **E2E**：`e2e/mobile-shell.spec.ts` 9 passed（第 9 例模拟 Android 平台：长文卡远离视口不测溢出、靠近后出现展开且可展开；打开卡片菜单解除 containment 且菜单项可点）；`verify:full` 中 311 passed 覆盖桌面/移动视觉快照与无障碍。
- **Android 构建**：`./gradlew :app:compileUniversalReleaseKotlin --offline` BUILD SUCCESSFUL；最终 Kotlin 调整后 `pnpm --filter @note/mobile android:build` 成功，APK `apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk`，12,559,087 bytes，sha256 前缀 `06325bff7bbb2097`；`aapt2 dump resources` 确认含 `color/boot_bg` 与 `windowSplashScreenBackground` 引用，`apps/web/dist/theme-init.js` 含 `reading-font` 预写。
- **性能基准回归**（Chromium 桌面基准，非 Android 真机）：`pnpm test:bench` 5 passed；3000 条热启动 FCP 48ms / LCP 296ms / 设置冷开 32ms；10000 条时间线 reload→ready 920ms、首屏 `.memo-item`=60、滚动 avgFrame 16.5ms（~60.6fps）、P95 16.8ms、longFrames(>50ms)=0/101（对照 M100 归档记录 16.6ms / 60.3fps，无回退）；20000 条中文搜索 P50 11.3ms / P95 13.7ms。
- **真机待验**：本机无 Android 真机/模拟器（`adb devices` 无设备），Kotlin 改动仅做编译、APK 与单测契约验证；键盘弹起跟手度、冷启是否仍白闪、长列表真机滚动帧率需真机确认。

## 涉及文件（预期）

新增：`app/pacing.ts`、`components/notes/nearViewport.ts`、`components/notes/feedPaging.ts`、对应测试、`values-night/colors.xml`、`values-v31/themes.xml`；修改：`app/viewPrefetch.ts`、`app/useViewPrefetch.ts`、`app/useAppLocalState.ts`、`hooks/useSync.ts`、`public/theme-init.js`、`index.html`、`domain/prefs/llmPrefs.ts`、`domain/ai/taskFlags.ts`、`hooks/useLlm.ts`、`components/notes/useMemoCardController.ts`、`components/notes/MemoList.tsx`、`styles/mobile-shell.css`、`app/safeArea.ts`、`MainActivity.kt`、`res/values/{themes,colors}.xml`、`values-night/themes.xml`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 25–30 文件 / 500–800 行。风险：`content-visibility: auto` 的 paint containment 会裁切超出卡片的菜单 → 用 `:not(.is-menu-open):not(.is-editing)` 解除；懒测溢出使「展开」按钮晚一帧出现 → rootMargin 400px 提前测；insets 按帧合并需确认首次挂载与键盘动画不撕裂；Android 无真机，Kotlin 改动以编译 + 既有桥契约 + APK 检查为准，手感待真机确认；LLM 偏好缓存须对旧键/坏值/写入保持语义不变。

## 实际改动与偏差

改动：Android 轻量预取（review/random/weekly，空闲槽 6s）与首启同步 900ms/输入期跳过轮询；卡片离屏 content-visibility、共享 IntersectionObserver 懒测溢出、首屏 30/后续 45 分页；首帧底色与阅读字体预写、LLM/任务开关偏好 raw 缓存；原生 insets 值去重/按帧合并/按变量写、移除回读事件、启动底色与 splash/window 背景预热。
偏差：未改 hooks/useLlm.ts（缓存收在 llmPrefs/taskFlags 内）；卡外附带收紧 mirror-store.docSnapshot 仅保留文档域减内存；无 Android 真机，键盘手感/冷启白闪/滚动帧率待真机确认；verify:full 跑在最终补 1 例 safeArea 单测前，随后 verify 与 37 例相关单测已重跑通过。
验证：check/verify 绿，8 文件单测 37 passed，mobile-shell 9 passed，verify:full 311 passed/5 skipped，test:bench 5 passed，android:build 成功（APK 12,559,087 bytes）。
