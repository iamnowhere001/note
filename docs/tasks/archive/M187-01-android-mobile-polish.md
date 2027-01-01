# M187-01 · Android 移动端体验精修：全屏搜索、输入面板底栏与下滑收起、卡片时间与页头留白

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：调整 Android 手机壳内页观感与交互（搜索浮层 / 输入面板底栏 / 卡片时间 / 抽屉 / 页头留白 / 触屏手感）时。上游：ADR-0067、`docs/design/android-mobile-plan.md` §2；依赖：M185-04（手机骨架）、M186-01（Android 性能）。

## 目标

1. **搜索全屏化（Android 壳）**：搜索浮层从居中弹窗改为铺满屏的全屏搜索页——纸底不透明、无模糊遮罩、顶栏吃 `--inset-top`、面板高度按 `100dvh - --kb-h` 顶起；关闭键去键帽改为纯文字；结果区底部留 `--inset-bottom`；桌面与 PWA 保持居中弹窗原样。
2. **输入面板底栏重排**：修掉面板内 `.composer` 失去移动网格、工具行纵向拉伸的布局（探针实测工具行高 190px、图标被推到底部）；改为四行网格（编辑器 1fr / 格式条 / 待发图 / 工具与发送同底）——工具行 7 个图标左右均布，发送胶囊独立右对齐且 ≥44px；「今日一问」置顶为单行 44px 提示条（不再压在发送键下方）。
3. **下滑收起输入面板**：面板头部可拖拽下滑，跟手位移；松手位移 > 96px 或快速下滑即收起（草稿保留），否则回弹；受 `prefers-reduced-motion` 约束。
4. **卡片时间移动端精简**：Android 壳卡片时间改为「当天只显示 HH:mm、同年 MM-DD HH:mm、跨年完整」，日签分组已给日期不再每张重复；桌面与 Web 保持 `YYYY-MM-DD HH:mm`。
5. **抽屉与页头节奏**：抽屉纸面改实底（不再透出时间线文字）并加纸面阴影；Android 子页页头（回顾 / 统计 / 随机漫步 / 周回顾 / 地图 / 回收站）收掉移动端 26px 顶部留白至 8px；Android 壳交互元素 `touch-action: manipulation` 去掉触屏双点缩放延迟。
6. **验收**：390×844 / 412×915 / 430×932 × 浅/深截图自评；`e2e/mobile-shell.spec.ts` 补全屏搜索、面板底栏不拉伸、下滑收起、卡片时间、抽屉/页头/触屏 5 例；`pnpm ui:audit` 移动 0 serious、无横向溢出；`pnpm verify` 绿；产出新签名 APK。

## 非目标

不改桌面端与 PWA（浏览器）外观与布局（全部收在 `html[data-platform='android']` 下）；不改同步 / 存储 / 协议 / 返回键语义；不新增运行时依赖；不做 Android 原生代码改动（Kotlin / Rust 不动）；不做小部件 / 原生语音。

## 视觉目标（U3）

- 参考：flomo 移动端搜索页（全屏纸底 + 顶部输入行 + 下方结果流）、Material / iOS 全屏底部编辑面板（工具行与主按钮同底、拇指可达）、微信抽屉实底。要抄的 3 个具体点：① 搜索浮层在手机上铺满全屏、头行输入框 + 右侧「关闭」纯文字；② 输入面板底部「工具行均布 + 发送胶囊右对齐 44px」两行收拢，今日一问变顶部单行提示；③ 抽屉纸面 100% 不透明 + 阴影分层。
- 版式草图：沿用 `docs/design/android-mobile-plan.md` §2.2 / §2.5 的纸 · 墨 · 金；颜色只取 `tokens.css`、文案只取 `copy.ts`；新样式只写 rem / 令牌，零散 px 只允许 ≤2px。

## 规模说明

- 为何不拆：五项都是同一块 Android 壳样式层（`mobile-shell.css`）与同一批手机壳组件，且需一次 APK 收口验证；拆开会出现「面板底栏修了但搜索仍是弹窗」「下拉手势无底栏配合」的半成品中间态。
- 回滚顺序：先撤 `mobile-shell.css` 本卡新增段（搜索 / 面板网格 / 抽屉 / 页头 / 触屏），再撤 `MobileComposeSheet.tsx` 拖拽与 `MemoCard.tsx` 时间分支 + `viewBase.ts` 新函数，最后撤 E2E 新例；各段均带 `html[data-platform='android']` 或 `isAndroidShell()` 门控，可独立回退。
- 每步验证：搜索 / 面板布局与拖拽用 `e2e/mobile-shell.spec.ts` 实跑 + 390 / 412 / 430 × 明暗截图；卡片时间纯函数单测随 `pnpm check`；样式棘轮与行数由 `pnpm verify:guards`；`pnpm ui:audit home` 移动视口；最后 `pnpm verify` + `android:build`。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 搜索浮层 Android 全屏化：面板铺满、纸底、关闭键纯文字、底部安全区 | `components/shell/SearchOverlay.tsx`（仅加类名）、`styles/mobile-shell.css`、`styles/overlays.css`（如需） | 截图 + E2E | — |
| 2 | 输入面板底部网格重排 + 今日一问置顶单行 + 发送胶囊 44px | `styles/mobile-shell.css` | 截图 + E2E | — |
| 3 | 面板头部下滑收起手势（阈值 / 回弹 / reduced-motion） | `components/composer/MobileComposeSheet.tsx`、`styles/mobile-shell.css` | E2E | 2 |
| 4 | 卡片时间精简纯函数 + MemoCard Android 分支 | `domain/notes/viewBase.ts`、`components/notes/MemoCard.tsx`、`domain/notes/view.test.ts` | vitest + E2E | — |
| 5 | 抽屉实底 + 子页页头留白 + 触屏 `touch-action` | `styles/mobile-shell.css` | 截图 | — |
| 6 | 收尾：E2E 新例、三档×明暗截图自评、`ui:audit`、`pnpm verify`、APK 构建签校验、卡尾 / CHANGELOG | `e2e/mobile-shell.spec.ts`、卡、`docs/tasks/README.md`、`CHANGELOG.md` | 命令结果 | 1–5 |

## 验收标准（可测）

- [x] Android 壳搜索浮层铺满视口（宽 = 视口宽、高 ≥ 视口高 − 24px）、背景不透明无模糊；关闭键在触屏下为纯文字且 ≥44px；桌面 1440 搜索仍为居中弹窗（`.overlay-panel` 宽 640 内、圆角保留）
- [x] Android 输入面板：工具行高度 ≤ 48px（不再纵向拉伸）；发送键与工具行不重叠、可点 ≥44px；今日一问在编辑器上方单行显示；390 / 412 / 430 无横向溢出
- [x] 在面板头部下滑 > 96px 收起面板且草稿保留在坞上；下滑 < 阈值回弹（面板仍在）
- [x] `formatCardTimeCompact` 单测覆盖当天 / 同年 / 跨年 / 跨月补零；Android 卡片 `time` 文本为 `HH:mm`（当天）或 `MM-DD HH:mm`（同年旧卡）；桌面卡片仍 `YYYY-MM-DD HH:mm`
- [x] Android 抽屉 `.sidebar` 计算背景不透明（alpha = 1）；子页 `.page-head` 顶部 padding = 8px；Android 壳按钮 `touch-action: manipulation`
- [x] 390×844 / 412×915 / 430×932 × 浅/深截图自评（搜索 / 面板 / 首页 / 抽屉 / 子页）；`pnpm ui:audit home` 移动 0 serious、无横向溢出
- [x] `e2e/mobile-shell.spec.ts` 既有 9 例 + 新增 5 例全绿；`pnpm check` / `pnpm verify` 绿
- [x] 新签名 APK 构建成功、`verify-apk` 通过（versionName 0.2.3 / versionCode 2003 / arm64-v8a / v2+ 签名）并给出路径与 SHA-256

## 验收证据（L 档必填）

- **单测**：`pnpm --filter @note/web exec vitest run src/domain/notes/view.test.ts` → 31 passed（含 `formatCardTimeCompact` 当天 / 同年 / 跨年 / 跨月补零）；`viewSplit.test.ts` 导出清单补名随 `pnpm check` 通过。
- **E2E**：`pnpm exec playwright test --config e2e/playwright.config.ts mobile-shell.spec.ts` → **14 passed**（既有 9 例 + 新增 5 例：`搜索浮层全屏铺满：纸底无遮罩、关闭键纯文字 ≥44px、结果区贴底可滚`、`输入面板底栏：工具行不被拉伸、发送键 44px 且在工具行下方、今日一问在编辑器上方单行`、`面板头部下滑：未达阈值回弹仍在，超过阈值收起且草稿保留在坞上`、`抽屉实底不透明、子页页头收掉 26px 顶部留白、Android 可点元素去双击缩放`、`Android 卡片时间精简：当天 HH:mm、同年 MM-DD HH:mm、跨年完整日期`）；同批 `visual.spec.ts` / `a11y.spec.ts` / `critical-path.spec.ts` 19 passed。
- **质量门**：`pnpm check` 通过（14 tasks，oxlint 0 error）；`pnpm verify` → `VERIFY_OK（共 14.6s）`（15 步全 ✓，含 `verify:guards`、`verify:budget`、`test:coverage`、`test:desktop`、`test:contract`）；`pnpm ui:audit home search review stats` → 桌面 1440×900 4 项通过、移动 390×844 4 项通过（0 serious/critical、无横向溢出）。
- **截图自评**：390×844 24 张（首页 / 标签 / 回顾 / 统计 / 周回顾 / 随机漫步 / 搜索空态 / 搜索结果 / 设置 / 抽屉 / 输入面板 / 面板草稿 × 明暗）+ 412×915 与 430×932 各 10 张（首页 / 搜索 / 面板 / 抽屉 / 回顾 × 明暗）；终版复核：搜索页整屏纸底、头行输入 + 右侧「关闭」纯文字、结果卡片贴边；面板四行网格底栏、今日一问顶部单行胶囊、发送胶囊独立右下；抽屉实底；子页页头收紧到 8px 后整屏首屏可见。
- **APK**：`pnpm --filter @note/mobile android:build` 成功（含 `@note/web` 构建）→ `apps/mobile/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`，12,689,272 bytes；`node scripts/android-release.mjs verify-apk --apk … --version 0.2.3` → `OK com.note.mobile versionName=0.2.3 versionCode=2003 native=arm64-v8a 签名方案=v2 SHA256=cfdfd80770a27f06dd667b1bc733fbac08335dd2876c2293ede76f3a939c98c4`。
- **全量门（`pnpm verify:full`）**：`verify` 步通过；`test:e2e` 本机 4 worker 连跑有失例，均非本卡用例：① 本机 Playwright trace 产物竞争（`test-results/.playwright-artifacts-*/traces` ENOENT，脚本头注释已注明本机限制）；② `e2e/mobile-system.spec.ts:126` 预存在 flake（`waitAndroidReady` 等 `.mobile-dock` 而 `#/review` 无底坞，干净 HEAD 同样复现；靠首屏先渲染首页才偶然通过）。改跑 `pnpm exec playwright test --config e2e/playwright.config.ts --trace=off`（脚本头推荐的本机跑法）→ **320 passed / 1 failed**，唯一失败即该预存在用例；本卡 `mobile-shell.spec.ts` 14 例在单跑与全量跑中均全绿。

## 涉及文件（预期）

修改：`apps/web/src/styles/mobile-shell.css`、`apps/web/src/components/composer/MobileComposeSheet.tsx`、`apps/web/src/components/shell/SearchOverlay.tsx`、`apps/web/src/components/notes/MemoCard.tsx`、`apps/web/src/domain/notes/viewBase.ts`、`apps/web/src/domain/notes/view.test.ts`、`e2e/mobile-shell.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`。
实际新增：`apps/web/src/components/notes/cardTime.ts`（卡片时间壳判别封装，拆出以让 `MemoCard.tsx` 守住 400 行）、`apps/web/src/domain/notes/view.ts` / `viewSplit.test.ts`（导出清单补 `formatCardTimeCompact`）。

## 规模 / 风险

约 9 文件 / 300–450 行（样式 ~180 行 + 组件与函数 ~60 行 + 测试 ~120 行）。风险：`SearchOverlay.tsx` 行数贴近守卫基线（407 / 412），只改既有行不改行数；`MemoCard.tsx` 394 / 400 行，只加 import 与一个三元分支；`mobile-shell.css` 选择器需压过 `touch.css` 的移动网格（同在 components 层、后加载且多一级选择器）；拖拽手势与面板内编辑器滚动隔离（只有头部响应拖拽，`touch-action: none`）；桌面视觉快照零变化（全部 Android 门控）。

## 实际改动与偏差



- **搜索全屏化**：`SearchOverlay.tsx` 只加 3 个类名（`search-overlay` / `search-head` / `search-body`），行数保持 407（allow 基线 412）；全屏规则写在 `mobile-shell.css` **未分层区**（`@layer` 外的 `desktop.css` 与 Tailwind 工具类压过分层内规则，写层内会被 `.overlay` 的 `padding-top:12vh`、`px-5 pt-4` 覆盖）；纸底无模糊、高度 `calc(100dvh - var(--kb-h,0px))`、关闭键 `.search-esc` 去键帽为纯文字、头行 `align-items:flex-start` 配 44px 输入行、结果区底部留 `--inset-bottom`。
- **输入面板底栏**：`MobileComposeSheet.tsx` 重写头部指针拖拽（`DISMISS_DISTANCE=96` / `DISMISS_VELOCITY=0.6`，`setPointerCapture` 包 try/catch 兼容合成事件，`is-dragging` 类，保留 `useBackHandler('compose-sheet')` 与 `mobile-sheet-open` 锁滚动）；`.mobile-sheet-body .composer` 改 6 行网格（`edit / format / pending / tools / actions / hints`），`.composer-footer` 用 `display:contents` 拆开，工具行 `flex-wrap:nowrap` 均布、44px 块、`border-top` hairline；发送键是 `.composer-actions .composer-send`（不是 `.btn-primary`），样式落在 `.composer-actions .composer-submit`；`.composer-qod` `order:-1` 置顶单行 44px 胶囊 + 文案 ellipsis；面板入场 280ms 自底上滑 + `prefers-reduced-motion` 关闭。
- **卡片时间**：`viewBase.ts` 新增 `formatCardTimeCompact(ts, now)`，`view.ts` 导出、`viewSplit.test.ts` 补名、`view.test.ts` 加例；新增 `cardTime.ts` 封装 `cardTimeText(ts, now)`（读 `isAndroidShell()`），`MemoCard.tsx` 改调它（经 prettier 展开 import 后超 400 → 抽文件回到 395 行）。
- **抽屉 / 页头 / 触屏**：`.sidebar` 实底 `var(--panel)` + 边与影；`.page-head` 移动端收紧 8px / 12px（同样必须写在未分层区，`page.css` 的移动媒体查询不在 `@layer` 内）；Android 壳 `button/[role=button]/a/label` 加 `touch-action: manipulation`。所有新规则均在 `html[data-platform='android']` 下，桌面与 PWA 零变化。
- **偏差 1**：`e2e/mobile-system.spec.ts:126` 预存在 flake（干净 HEAD 复现；`#/review` 无 `.mobile-dock`）导致 `pnpm verify:full` 在本机不能稳定全绿，另行 S 快线修该测试等待条件；本机全量 E2E 开 trace 时偶发 `test-results/.playwright-artifacts-*/traces` ENOENT（与改动无关），按脚本注释改 `--trace=off` 验证：320 passed / 1 failed（即该 flake）。
- **偏差 2**：`SearchOverlay.tsx` 407 行贴近守卫上限，本卡刻意只加类名不加逻辑；`domain/notes/viewBase.ts` 等 4 个文件 HEAD 即不符合 Prettier，本卡未整文件格式化（棘轮只要求新增与原本已合规的文件）。
收尾：8/8 验收已勾并附证据（单测 / E2E 14 例 / verify / ui:audit / 三档×明暗截图 / 签名 APK）；已知缺口 `e2e/mobile-system.spec.ts:126` 预存在失败非本卡引入，留待后续卡。
