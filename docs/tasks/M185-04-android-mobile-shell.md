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

- [ ] 首页与标签页在手机壳显示底部输入坞；`.feed-scroll` 底部留白跟随 `--compose-dock-h` + `--inset-bottom`；桌面端与 Web 移动端 HTML/CSS 零变化
- [ ] 点坞开全屏面板并聚焦；发送后轻震 + 清空 + 面板保持展开可连续发；`完成` / 下滑 / 返回收起；草稿摘要与恢复按 `note.draft.<key>`；预填自动展开
- [ ] 返回键分级栈单测（面板→弹层→抽屉→编辑→子路由→首页→exit）+ E2E 逐级返回
- [ ] 长按卡片进多选；回看 chips 三个入口可达且设置可关
- [ ] 390×844 / 412×915 / 430×932 × 浅/深 + 空态/有数据截图自评（U3）；`pnpm ui:audit home` 移动视口 0 serious、无横向溢出
- [ ] `e2e/mobile-shell.spec.ts` 覆盖输入坞→面板→发送→连续发→完成→新卡出现、返回逐级、抽屉命中区 ≥44px、标签页默认 `#tag`、回顾预填自动展开；连写 20 条重开仍在
- [ ] `pnpm verify` + `pnpm verify:full` 绿（既有视觉基线失败如实记卡尾）

## 验收证据（L 档必填）

- 待填：单测 / E2E / 截图 / `ui:audit` / 构建与 cargo 结果。

## 截图证据（UI / 样式卡必填）

- 待填：三档宽度 × 浅/深 × 空态/有数据 + 面板 / 抽屉 / 标签页 / 设置，逐条写「看到什么」与结论。

## 涉及文件（预期）

新增：`components/composer/MobileComposerDock.tsx`、`components/composer/MobileComposeSheet.tsx`、`app/backStack.ts`、`hooks/useHaptic.ts`、`styles/mobile-shell.css`、`styles/mobile-composer.css`、`e2e/mobile-shell.spec.ts` 及对应单测；修改：`views/HomeView.tsx`、`views/TagView.tsx`、`components/shell/Sidebar.tsx`、`components/notes/MemoCard.tsx`、`App.tsx`、`app/AppViewport.tsx`、`app/useAppLocalState.ts`、`components/settings/*`、`design/copy*.ts`、`MainActivity.kt`、`AndroidManifest.xml`、`apps/mobile/src-tauri/src/{lib.rs,mobile.rs}`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 35–45 文件、约 1500–2200 行（含样式与测试）。风险：移动端样式回归桌面视觉快照（样式收在 `@media (max-width: 767px)` 与 `html[data-platform='android']`，桌面零变更）；`contenteditable` 在 Android WebView 的组合输入仍待真机 spike 结论（M185-01/02 未接真机时以 Web E2E 模拟 + 真机待验记卡尾）；返回键与 WebView 历史需避免双触发。

## 实际改动与偏差

（完成后追加 ≤ 3 行）
