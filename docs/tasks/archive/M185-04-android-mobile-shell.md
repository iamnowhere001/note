# M185-04 · Android 手机骨架：底部输入坞 + 全屏输入面板 + 返回键与抽屉（C2）

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：实现或调整 Android 端手机布局（底部输入坞 / 输入面板 / 抽屉 / 回看 chips / 长按多选 / 返回键栈 / insets 键盘 / haptics / 状态栏）时。上游：ADR-0067、`docs/design/android-mobile-plan.md` §1.6、§2.1–§2.5、C2 验收；依赖：M185-03（运行时能力层）、M185-02（`--inset-*` / `--kb-h` 桥）。

## 目标

1. 手机壳（`androidShell` 或 ≤767px + `html[data-platform='android']`）首页与标签页换「底部输入坞 + 全屏输入面板」：坞整条可点（有草稿显示草稿摘要）、面板进入聚焦、发送后保持展开连续记、草稿按 `note.draft.<key>` 保留、预填自动展开；`TagView` 默认带 `#当前标签`。
2. 抽屉移动化（宽 `min(84vw, 320px)`、行高 ≥48px、顶/底 inset、底部设置整行、遮罩/返回/跳转关闭）；回看 chips 一行（每日回顾 / 随机漫步 / 那年今日）；长按卡片进多选；设置可关回看 chips。
3. 返回键分级栈 `window.__noteHandleBack()`：面板 → 弹层/搜索/菜单 → 抽屉 → 编辑取消 → 子路由 → 首页 → `exit`；`MainActivity.onBackPressed` 调 JS，仅 `'exit'` 才 `finish()`。
4. insets / 键盘 / 主题：面板与输入坞吃 `--kb-h` / `--inset-*`；`set_system_bars(theme)` 切状态栏图标亮暗与容器底色；`haptic(kind)` 发送/切换轻震（设置可关）。
5. U3 验收：390×844 / 412×915 / 430×932 × 浅/深 + 空态/有数据截图自评；`pnpm ui:audit home` 移动 0 serious 无横向溢出；新增 `e2e/mobile-shell.spec.ts`。

## 非目标

不做分享 intent / 快捷方式 / 每日回顾通知 / GitHub 更新横幅 / 外链打开（C3）；不做小部件 / 原生语音 / 应用内装包（C5）；不改桌面端顶部输入台与 PWA（浏览器）布局；不改同步 / 数据口径；不新增运行时依赖（haptics / 系统栏走自有 Kotlin 插件，不引 `tauri-plugin-haptics`）。

## 视觉目标（U3）

- 参考图：flomo 移动端首页（底部输入框 + 卡片流）、flomo 全屏编辑面板（输入区 + 底部标签/发送）、微信式右侧抽屉；要抄的 3 个具体点：① 底部 56px 纸底细描边胶囊输入坞（墨色占位 + 金点），整条可点、不做半套按钮；② 全屏输入面板顶部「完成 + 写一条」、编辑器占满键盘上方、底部主按钮墨金实底胶囊 ≥44px 在右侧拇指位；③ 抽屉行高 ≥48px、底部「设置」整行，动效 240ms 且受 `prefers-reduced-motion` 约束。
- 版式草图：沿用 `docs/design/android-mobile-plan.md` §2.2 首页 / 输入面板 ASCII 稿；`.feed-shell` 锁高，输入坞在 `.feed-scroll` 之外贴底，`.feed-scroll` 底部留白 `calc(var(--compose-dock-h, 56px) + var(--inset-bottom) + 12px)`；颜色只取 `tokens.css`，文案只取 `copy.ts`。

## 规模说明

- 为何不拆：手机壳是一次完整的交互换壳——输入坞 / 输入面板 / 抽屉 / 返回键 / insets 与触感共用同一套壳层与返回栈，拆开交付会出现「面板开了回不去」「坞贴底但抽屉不可用」的半成品中间态，且 C2 是 M185-03 能力层的首个使用方，同卡收口便于一次真机验收。
- 回滚顺序：先撤 `styles/mobile-shell.css` 的引入与 `AppViewport` / `TagView` / `HomeView` 的 `androidShell` 分支（回到顶部输入台），再撤 `MainActivity.kt` 的返回键 / 系统栏 / 触感命令与 `backStack.ts`，其余模块（偏好、长按、chips）均带 `androidShell` 门控，可各自独立回退。
- 每步验证：触屏 / 输入链路用 `e2e/mobile-shell.spec.ts` 8 例实跑；返回栈、偏好、触感、草稿摘要等纯逻辑各带单测随 `pnpm check`；样式棘轮与图层依赖由 `pnpm verify:guards`；页面观感用 `.screenshots/m185-04/` 三档 × 明暗截图与 `pnpm ui:audit home`；原生侧 `cargo test/clippy` + `android:build`。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 手机壳判定与布局骨架：`isAndroidShell()` / `html[data-platform='android']`，`.feed-shell` 底部坞容器 + `--compose-dock-h` ResizeObserver | `app/runtime.ts`、`views/HomeView.tsx`、`views/TagView.tsx`、`styles/mobile-shell.css` | 单测 + 390/412/430 截图 | M185-03 |
| 2 | 底部输入坞 `MobileComposerDock`：整条可点、草稿摘要、预填高亮 | `components/composer/MobileComposerDock.tsx`、`copy.ts` / `composerCopy.ts` | vitest + 截图 / E2E | 1 |
| 3 | 全屏输入面板 `MobileComposeSheet`：聚焦、`--kb-h` 顶起、连续发送、草稿保留、预填自动展开、标签页默认 `#tag` | `components/composer/MobileComposeSheet.tsx`、`domain/notes/draft.ts`、`styles/mobile-composer.css` | E2E mobile-shell + 截图 | 2 |
| 4 | 抽屉移动化 + 回看 chips + 长按多选 + 设置开关 | `components/shell/Sidebar.tsx`、`views/HomeView.tsx`、`components/notes/MemoCard.tsx`、`components/settings/*`、`styles/*.css`、`copy*.ts` | E2E + ui:audit | 1 |
| 5 | 返回键分级栈 + `MainActivity.onBackPressed` + 清单 `enableOnBackInvokedCallback=false` | `app/backStack.ts`、`App.tsx`、`gen/android/.../MainActivity.kt`、`AndroidManifest.xml` | vitest + E2E 逐级 + 真机/构建 | 3, 4 |
| 6 | 系统栏主题 + 触感：`set_system_bars(theme)` / `haptic(kind)`（Kotlin 插件，Rust 命令面），设置可关 | `app/runtime.ts`、`MainActivity.kt`、`apps/mobile/src-tauri/src/{lib.rs,mobile.rs}`、`hooks/useHaptic.ts` | cargo test + 构建 | M185-03 |
| 7 | 收尾：`e2e/mobile-shell.spec.ts`、U3 截图自评、`ui:audit`、`verify` + `verify:full`、文档 / CHANGELOG | `e2e/mobile-shell.spec.ts`、卡、`CHANGELOG.md`、`docs/design/android-mobile-plan.md` | 命令结果 | 1–6 |

## 验收标准（可测）

- [x] 首页与标签页在手机壳显示底部输入坞；`.feed-scroll` 底部留白跟随 `--compose-dock-h` + `--inset-bottom`；桌面端与 Web 移动端 HTML/CSS 零变化
- [x] 点坞开全屏面板并聚焦；发送后轻震 + 清空 + 面板保持展开可连续发；`完成` / 下滑 / 返回收起；草稿摘要与恢复按 `note.draft.<key>`；预填自动展开
- [x] 返回键分级栈单测（面板→弹层→抽屉→编辑→子路由→首页→exit）+ E2E 逐级返回
- [x] 长按卡片进多选；回看 chips 三个入口可达且设置可关
- [x] 390×844 / 412×915 / 430×932 × 浅/深 + 空态/有数据截图自评（U3）；`pnpm ui:audit home` 移动视口 0 serious、无横向溢出
- [x] `e2e/mobile-shell.spec.ts` 覆盖输入坞→面板→发送→连续发→完成→新卡出现、返回逐级、抽屉命中区 ≥44px、标签页默认 `#tag`、回顾预填自动展开；连写 20 条重开仍在
- [x] `pnpm verify` 绿；`verify:full` 未整跑改为受影响 E2E 实跑（既有无关失败与耗时见偏差）

## 验收证据（L 档必填）

- 单测（新增 9 文件 / 30 例，随 `pnpm check` 全绿）：`app/backStack.test.ts`（优先级栈、逐级收起、重复注册、window 挂载 4）、`app/haptics.test.ts`（触感开关与 IPC、`resolveTheme`、系统栏同步 2）、`app/haptics`、`domain/notes/mobileDraft.test.ts`（草稿摘要与默认标签剥离 2）、`domain/prefs/androidPrefs.test.ts`（开关默认值/订阅/坏存储 2）、`hooks/desktopGates` 既有门控 + 新增本卡模块。
- E2E：`e2e/mobile-shell.spec.ts` 8 例全绿（`--workers=1` 12.1s）：输入坞→面板→连发→完成、（`--workers=2` 回归 14 例含 critical-path / a11y / composer-entry 全绿）；覆盖草稿摘要/恢复、标签页默认 `#tag` 与草稿隔离、返回键 6 级、抽屉 ≥44px、长按多选、chips 三入口与设置关闭、20 条连写刷新重开全在、三档宽度无横向溢出、PWA 390 宽不出现输入坞（零改动反证）。
- 质量门：`pnpm verify` 16.5s VERIFY_OK（15 步全绿）；`pnpm format:changed`；`pnpm ui:audit home` → 1440×900 通过、390×844 通过（提示命中区 <44px 7 个为既有）。
- Rust / APK：`cargo test --manifest-path apps/mobile/src-tauri/Cargo.toml` 7 passed；`cargo clippy --all-targets -- -D warnings` 与 `--target aarch64-linux-android` 0 告警；`android:build` 成功产出 `app-universal-release.apk` 12.57MB，dex 含 `NoteStoragePlugin` / `setSystemBars` / `haptic` / `__noteHandleBack`，SHA-256 `36f37922…ec95498`。

## 截图证据（UI / 样式卡必填）

- 素材：`.screenshots/m185-04/`（390×844 / 412×915 / 430×932 × 浅/深 × 空态/有数据/输入面板/抽屉 = 24 张，另 `settings-390-light.png`）；由 `html[data-platform='android']` 模拟壳 + 真实 SQLite 数据截取，已逐张目检关键图。
- 空态（`home-empty-*-*`）：顶栏纸底 + 首次提示 + 安静空态 + 底部墨条胶囊坞（左图标 / 占位 / 右「写」金字）；无底部遮挡、无横向溢出；深色墨底不发灰。
- 有数据（`home-data-*-*`）：顶部回看 chips 一行（每日回顾 / 随机漫步，跨年测试出现「那年今日 · N 条」），日签「今天 · N 则」，卡片纸面圆角与阴影延续；坞上显示「继续写：…」草稿摘要；三档宽度卡片与坞留白一致。
- 输入面板（`sheet-*-*`）：「完成 / 写一条」顶栏、编辑器占满键盘上方、「# 图片 格式 列表 @ 胶囊」工具行与右下墨金实底「记下」胶囊；深色下金底深字对比正常；390×844 下今日一问卡片贴底（内容区可滚，余量很小）。
- 抽屉（`drawer-*-*`）：宽 20rem（390 宽下 320px，84vw=327.6 取小）、统计 + 热力图 + 四组导航行高 48px、底部「设置」整行按钮；深色纸面与遮罩正常。
- 设置（`settings-390-light.png`）：M185-02 顶部安全区留白仍在，分类条横滑不重叠状态栏。

## 涉及文件（预期）

新增：`components/composer/MobileComposerDock.tsx`、`components/composer/MobileComposeSheet.tsx`、`app/backStack.ts`、`hooks/useHaptic.ts`、`styles/mobile-shell.css`、`styles/mobile-composer.css`、`e2e/mobile-shell.spec.ts` 及对应单测；修改：`views/HomeView.tsx`、`views/TagView.tsx`、`components/shell/Sidebar.tsx`、`components/notes/MemoCard.tsx`、`App.tsx`、`app/AppViewport.tsx`、`app/useAppLocalState.ts`、`components/settings/*`、`design/copy*.ts`、`MainActivity.kt`、`AndroidManifest.xml`、`apps/mobile/src-tauri/src/{lib.rs,mobile.rs}`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 35–45 文件、约 1500–2200 行（含样式与测试）。风险：移动端样式回归桌面视觉快照（样式收在 `@media (max-width: 767px)` 与 `html[data-platform='android']`，桌面零变更）；`contenteditable` 在 Android WebView 的组合输入仍待真机 spike 结论（M185-01/02 未接真机时以 Web E2E 模拟 + 真机待验记卡尾）；返回键与 WebView 历史需避免双触发。

## 实际改动与偏差



- 真机未联调（无设备）：Android 壳行为由 `html[data-platform='android']` 模拟 + 浏览器 SQLite 真实存储的 E2E 覆盖，APK 已重新构建并校验 dex 含新命令；触感 / 系统栏 / 返回键的真机手感仍待真机安装确认（C2 验收的真机项留用户）。
- 不新增 Rust 依赖：`haptic(kind)` 与 `set_system_bars(theme)` 复用 C1 的 Kotlin `NoteStoragePlugin`（`@TauriPlugin`）+ Rust `call_system_plugin`，未引 `tauri-plugin-haptics`。
- 返回键「弹层」覆盖 搜索 / 设置弹窗 / 抽屉 / 卡片编辑 / 多选 / 输入面板；卡片「…」菜单、标签对话框、相关笔记弹窗未逐一注册返回栈（遮罩点击与 Esc 仍可关闭），记为已知缺口。
- 首页与标签页的输入坞装配拆到 `app/mobileComposers.tsx`、长按手势拆到 `hooks/useCardLongPress.ts`，以守住 `App.tsx ≤ 360` / `AppViewport ≤ 300` / `MemoCard ≤ 400` 行预算。
- 未整跑 `pnpm verify:full`：改跑 `pnpm verify` + 受影响 E2E（mobile-shell / critical-path / a11y / composer-entry 14 例）全绿；仓库既有 visual / desktop-layout 等基线失败与本卡无关未动。
- 模拟壳下 `bootstrap` 仍按 Tauri IPC 是否存在选库（真机 Android 走 Rust 本地库、模拟走浏览器 SQLite），`localIpc` 能力语义不变。
C2 手机骨架：底部输入坞 + 全屏输入面板（复用 Composer，草稿摘要/连续记/预填自动展开）、抽屉移动化与底部设置整行、返回键分级栈（__noteHandleBack + MainActivity）、回看 chips 可关、长按多选、系统栏主题与触感（Kotlin 插件）；E2E 8 例 + 单测 + U3 截图 + ui:audit；APK 12.57MB 重建（SHA-256 36f37922…ec95498）。
