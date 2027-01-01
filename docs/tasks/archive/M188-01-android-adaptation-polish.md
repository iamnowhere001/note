# M188-01 · Android 横屏 / 宽屏适配与触屏细节打磨

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：调整 Android 壳在横屏 / 折叠屏 / 平板宽度、矮视口（横屏 + 键盘）、左右切口安全区与触屏手感时。上游：ADR-0067、`docs/design/android-mobile-plan.md` §2.2 / §2.5；依赖：M187-01（Android 移动端体验精修）。

## 目标

1. **Android 壳不再按宽度退回桌面版式**：宽度 ≥ 768px（横屏手机 844×390、折叠屏展开 717×1024、平板）时仍保持手机骨架——抽屉离屏可开、顶栏恒为「汉堡 + 品牌/面包屑 · 状态点 + 搜索图标」、不出现桌面标题与 `⌘K` 搜索框；设置弹层恒为全屏 + 顶部横滑分类条；版心统一 40rem 居中，输入坞 / 输入面板 / 搜索内容同宽对齐。
2. **矮视口输入面板收紧**：面板实测高度 < 420px（横屏、或键盘弹起）加 `is-compact`——隐藏今日一问与提示行、工具条与发送合并同一行、编辑器最小高度下调，发送键与工具条始终落在面板可视区内。
3. **安全区补全**：`--inset-top` 在所有宽度作用于顶栏（此前只在 ≤767）；`--inset-left/right`（横屏切口 / 侧边手势条）作用于顶栏内容、主列、输入坞、输入面板、抽屉、搜索页、设置弹层；子页底部留白含 `--inset-bottom`；Toast 避让输入坞与手势条；多选底条避让手势条。
4. **触屏与文案细节**：Android 壳禁止长按选中界面文字与卡片正文（编辑态 / 输入框保留可选），长按即多选不弹系统选择；`text-size-adjust: 100%` 关掉 WebView 字体自放大；设置 › 每日回顾的提示在 Android 上改为系统通知口径（不再出现「桌面端应用 / 网页端」）。
5. **验收**：横屏 844×390、折叠屏 717×1024、竖屏 390×844 × 浅/深截图自评；`e2e/mobile-shell.spec.ts` 补 5 例；`pnpm ui:audit` 移动 0 serious、无横向溢出；`pnpm verify` + `pnpm verify:full` 绿；桌面与 PWA 视觉零变化。

## 非目标

不改桌面端与 PWA（浏览器）任何外观与布局（全部收在 `html[data-platform='android']` 下）；不改同步 / 存储 / 返回键 / 通知语义；不改原生 Kotlin / Rust（insets 桥已推送 `--inset-left/right`）；不新增运行时依赖；不做平板双栏 / 桌面模式。

## 视觉目标（U3）

- 参考：flomo 横屏 / 折叠屏仍为单列纸面阅读栏（内容居中限宽，两侧留白）；Material / iOS 手机横屏键盘弹起时输入面板紧凑收底栏（主按钮与工具同行常驻可见）；微信全屏页在横屏下顶栏与内容同宽居中。要抄的 3 个具体点：① 宽屏下主列、输入坞、面板、搜索、设置正文统一 40rem 居中、两侧留白；② 手机横屏仍是抽屉 + 底部输入坞，不出现桌面侧栏 / `⌘K` 搜索框 / 双栏设置；③ 矮面板把今日一问收起、工具条与发送并一行，输入区吃掉剩余高度。
- 版式草图：沿用 `docs/design/android-mobile-plan.md` §2.2 的纸 · 墨 · 金；颜色只取 `tokens.css`、文案只取 `copy.ts`（Android 专属进 `androidCopy.ts`）；新样式只写 rem / 令牌 / 变量，不引入 > 2px 裸 px。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 宽屏骨架：侧栏恒为离屏抽屉、遮罩恒显示、顶栏恒为手机版、版心/留白令牌切回单列、主列与坞/面板/搜索同宽 | `styles/mobile-shell.css` | 844×390 截图 + E2E | — |
| 2 | 设置弹层在 Android 任意宽度用全屏移动版式（顶部横滑分类条 + sticky 标题） | `styles/mobile-shell.css` | 844×390 截图 + E2E | 1 |
| 3 | 矮视口面板：`is-compact` 实测高度切换 + 紧凑网格 | `components/composer/MobileComposeSheet.tsx`、`styles/mobile-shell.css` | E2E（844×390 + 900×420） | — |
| 4 | 安全区：顶栏/主列/坞/面板/侧栏/搜索/设置吃左右 inset，子页底含 inset-bottom，Toast 与多选底条避让 | `styles/mobile-shell.css` | E2E + 带 inset 截图 | 1 |
| 5 | 触屏细节与文案：长按不选中、`text-size-adjust`、每日回顾提示 Android 口径 | `styles/mobile-shell.css`、`components/settings/SettingsReview.tsx`、`design/androidCopy.ts` | E2E + `verify:ux` | — |
| 6 | 收尾：E2E 5 例、三档×明暗截图自评、`ui:audit`、`verify` / `verify:full`、卡尾 / CHANGELOG | `e2e/mobile-shell.spec.ts`、卡、`docs/tasks/README.md`、`CHANGELOG.md` | 命令结果 | 1–5 |

## 验收标准（可测）

- [x] 844×390 下侧栏离屏（右缘 ≤ 0）、`.search-trigger` 隐藏、顶栏汉堡可见；`.app-main` 宽 ≤ 640 且水平居中；`.mobile-dock` 宽 ≤ 640；点汉堡抽屉滑入可见 + 遮罩显示，返回键收起
- [x] 844×390 下 `.sidebar` 计算 `position: fixed`；设置弹层 `.settings-modal` 单列全屏（grid-template-columns 单列）且 `.settings-rail-head` 隐藏、`.settings-rail` 横向（flex-direction: row）
- [x] 844×390 打开输入面板：`is-compact` 生效、`.composer-qod` 隐藏、发送键与工具条底边均在面板可视区内、编辑器高度 > 0；`--kb-h: 170px` 时面板高 ≈ 220 且发送键仍完整可见
- [x] 注入 `--inset-top: 36px / --inset-left: 20px / --inset-bottom: 24px`：顶栏 `padding-top = 36px`、主列 `padding-left = 36px`、输入面板 `padding-top = 36px` / `padding-left = 20px`、输入坞 `padding-bottom ≥ 24px`、搜索浮层 `padding-left = 20px`
- [x] Android 壳卡片正文 / 顶栏 / 输入坞 `user-select: none`（编辑态编辑区仍可选）；每日回顾提示为 Android 文案（不含「桌面端」）
- [x] 390×844 竖屏与既有 14 例 `mobile-shell.spec.ts` 全绿；桌面 1440 与 PWA 390 视觉 / 样式零变化（全部规则带 `html[data-platform='android']`）
- [x] 844×390 / 717×1024 / 390×844 × 浅/深截图自评；`pnpm ui:audit home settings review stats` 移动 0 serious、无横向溢出
- [x] `pnpm check` / `pnpm verify` / `pnpm verify:full` 绿

## 验收证据（L 档必填）

- **E2E（本卡 5 例）**：`pnpm exec playwright test --config e2e/playwright.config.ts mobile-shell.spec.ts --project=mobile` → **19 passed**（既有 14 + 新增 5：`844×390 横屏仍是手机骨架：抽屉离屏可开、无桌面搜索框/标题、主列与输入坞同宽居中`、`844×390 设置弹层用全屏移动版式：单列全屏 + 顶部横滑分类条`、`844×390 输入面板收紧为矮布局：隐藏今日一问、工具与发送同行；键盘弹起仍全部可见`、`横屏安全区：顶栏 / 主列 / 输入坞 / 输入面板 / 搜索吃 --inset-top/left/right/bottom`、`长按不选中界面与卡片正文、编辑态仍可选；每日回顾提示为系统通知口径`）。
- **Android 系统回归**：`mobile-system.spec.ts --project=mobile` → 5 passed。
- **全量 E2E**：`pnpm exec playwright test --config e2e/playwright.config.ts --trace=off` → **357 passed / 5 skipped / 0 failed**（含 `visual.spec.ts` 视觉快照与 `a11y.spec.ts`：桌面与 PWA 样式零变化）。
- **质量门**：`pnpm check`（14 tasks，oxlint 0 error）；`pnpm verify` → `VERIFY_OK（28.7s，15 步全 ✓，含 verify:guards / verify:budget / test:coverage / test:desktop / test:contract）`；`pnpm verify:full` → `VERIFY_FULL_OK（299.4s）`（verify 13.8s ✓ + test:e2e 357 passed / 5 skipped ✓，`.metrics/gate.json` ok=true）。
- **UI 机检**：`pnpm ui:audit home settings review stats` → 桌面 1440×900 4 项通过、移动 390×844 4 项通过（0 serious/critical、无横向溢出；命中区 < 44px 提示数与基线一致：home 7 / settings 21 / review 3 / stats 13）。
- **文案守卫**：新增 `ANDROID_COPY.androidReviewReminderHint` 随 `pnpm verify:ux`（`copy.test.ts`：无成功类 Toast、无技术错误码）通过。
- **截图自评**：`.screenshots/m188-01/` 共 28 张（脚本：Playwright 独立 vite 端口 + `data-platform=android` + 注入 `--inset-top:36 / --inset-bottom:24 / --inset-left:20`）：
  - `390-light/390-dark` × home / sheet / drawer / search / settings（10 张）：竖屏与 M187-01 终版一致；深色纸墨金无发灰；面板仍为「今日一问在编辑器上、工具行、发送行」三段。
  - `717-light/717-dark` × home / settings（4 张）：折叠屏宽 717 时主列与输入坞限宽 640 居中、两侧留白对称；设置仍是全屏移动版式（横向分类条）。
  - `844-light/844-dark` × home / sheet / sheet-kb / drawer / settings / search / stats（14 张）：横屏首页仍是手机顶栏（汉堡 + note. · 仅本机 + 搜索图标，无桌面标题/⌘K 框）+ 回看 chips + 卡片流 + 64px 输入坞，主列 640 居中；横屏面板自动紧凑（无今日一问、工具 7 图标与「记下」同一行）；`--kb-h: 170px` 时面板 220 高仍完整露出工具条与发送键；抽屉以 320 宽盖在纸面上 + 遮罩；设置全屏、分类条居中横向滚动；搜索输入行与「关闭」限宽 640 居中；统计页主列居中、页头与汉堡对齐；深色同结构。

## 截图证据（UI / 样式卡必填）

- 参考 `docs/design/ui-checklist.md` 10 条逐项看过 `.screenshots/m188-01/` 28 张：
  1. 一屏一个主行动：面板里只有「记下」是墨金实底胶囊，「完成」为文字按钮；首页无第二个实底按钮。✓
  2. 字阶 ≤ 3 级：横屏设置全屏页为页题 22 / 行题 14 / 说明 12 三级；首页日签、卡片、时间戳三级沿用既有字阶，无新增层级。✓
  3. 间距节奏：宽屏下主列 / 输入坞 / 面板 / 搜索 / 设置统一 40rem 居中，左右留白对称；面板紧凑行用 `--space-1/2` 台阶，无贴边。✓
  4. 交互态：汉堡、抽屉遮罩、返回键收起、长按多选保留既有态与 aria；`user-select: none` 不改语义。✓
  5. 空态 / 错误 / 加载：本轮未新增状态；844 搜索空态仍为「从标签里找」芯片 + 一句说明，限宽居中不散。✓
  6. 无默认控件：未新增原生控件或裸滚动条（设置分类条与搜索区隐藏滚动条）。✓
  7. 图标尺寸：未新增图标；横屏顶栏与工具条沿用 16/18 阶梯，与文字基线对齐。✓
  8. 圆角 / 阴影 / 描边一致：横屏设置分类条 radius-pill 与竖屏移动版一致；卡片 / 坞 / 面板沿用 `--radius-*` 与 `--line-*` 令牌。✓
  9. 极值 / 窄屏：844×390 横屏、`--kb-h` 170 面板 220 高、717 折叠屏、390 竖屏四档均无横向溢出，发送键始终在面板内。✓
  10. 不重复信息：Android 每日回顾提示替换为系统通知一句（不再出现桌面 / 网页说明），界面可见信息不重复。✓
- 机检：`pnpm ui:audit home settings review stats` 桌面 4 / 移动 4 全通过（0 serious/critical、无横向溢出）。

## 涉及文件（预期）

修改：`apps/web/src/styles/mobile-shell.css`、`apps/web/src/components/composer/MobileComposeSheet.tsx`、`apps/web/src/components/settings/SettingsReview.tsx`、`apps/web/src/design/androidCopy.ts`、`e2e/mobile-shell.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险

约 7 文件 / 500 行（CSS 284 行 + 组件 21 行 + 文案 5 行 + E2E 196 行）。风险：`mobile-shell.css` 未分层规则需压过 Tailwind 的 `md:` 工具类（本卡用未分层 + `html[data-platform='android']` 前缀，已核对构建产物里 v4 用 `translate` 而非 `transform`）；设置移动版式在桌面文件里是 `@media (max-width: 767px)` 块，本卡在 Android 范围按宽屏复制关键结构规则；所有新增规则只在 `html[data-platform='android']` 下，桌面与 PWA 零影响。

## 实际改动与偏差



- **宽屏骨架**：`mobile-shell.css` 末尾新增未分层 Android 段——`--android-col: 40rem`；`≥48rem` 时把 `--col-reading/-stats/-map/-tools` 切到 40rem、`--main-gutter` 16px，`.sidebar` 固定离屏（`translate: -100%`，开合 `.translate-x-0` 归零，保持既有 200ms 过渡），`.scrim-in` 恒显示；`.topbar` 内 `[class~='md:hidden']` 恢复显示、`[class~='md:flex'|'md:inline-flex']` 隐藏（覆盖桌面标题、桌面面包屑、`⌘K` 搜索框），`.topbar-inner` 内边距吃 `--inset-left/right`；输入坞 / 面板头与体 / 搜索头与体在 ≥48rem 限宽 40rem 居中；设置弹层在 ≥48rem 复制移动版式（单列全屏、横向分类条、sticky 标题、行控件堆叠）。
- **矮视口面板**：`MobileComposeSheet.tsx` 加 `ResizeObserver` 实测面板高度，`< 420px` 置 `is-compact`；CSS 在紧凑态隐藏 `.composer-qod` / `.composer-hints`，网格改为 `edit / format / pending / tools·actions` 四行（工具 7 图标等分左侧、发送右对齐 40px 高、编辑器 min-height 2.5rem）。
- **安全区与触屏**：`header.topbar.sticky` 全宽度吃 `--inset-top`；`main.app-main` / `.mobile-dock-wrap` / `.mobile-sheet` / `.sidebar` / `.settings-modal` / `.overlay.search-overlay` 吃左右 inset；非 feed 子页 `main` 底部 `7rem + --inset-bottom`；`.toast` 抬到 `--compose-dock-h`（缺省 `inset + 16px`）之上 + 12px；`.tag-select-bar` 底部 `20px + --inset-bottom`；`text-size-adjust: 100%`；顶栏 / 抽屉 / 输入坞 / 面板头 / 回看 chips / 设置分类条 / 多选头 / 非编辑态卡片正文 `user-select: none`；`ANDROID_COPY.androidReviewReminderHint`（新键）+ `SettingsReview.tsx` Android 分支替换 `reviewPrefsHint`。
- **偏差 1**：`pnpm verify:full` 本机两次各出现 1 例既有 flaky——① `e2e/tools.spec.ts:132` 桌面滚动定位断言（`cardTop -22px`，单跑通过，与本卡无关）；② 既有 `mobile-shell.spec.ts:181` 点遮罩中心被 320px 抽屉盖住超时（仅 chromium 桌面上下文、负载下在抽屉 200ms 动画结束后才点）；已把该点击改为点遮罩右侧露出区域（`position:{x:370,y:400}`），语义不变（点遮罩关抽屉）；随后 `--trace=off` 全量 **357 passed / 0 failed**；再跑一次 `pnpm verify:full` → **VERIFY_FULL_OK（299.4s，verify ✓ + 357 passed / 0 failed）**。
- **偏差 2**：本机无 Android 真机 / 模拟器：横屏、切口安全区与键盘用 Playwright 视口 + 注入 `--inset-*` / `--kb-h` 模拟取证；真机横屏键盘高度与挖孔手感留待真机复核（已记入已知缺口）。
- 收尾：8/8 验收已勾并附证据（19 例 E2E / 全量 357 passed / verify / ui:audit / 28 张截图自评）；已知缺口：真机横屏与挖孔未实机验证。
宽屏保持手机骨架 + 矮视口面板 + 安全区与触屏细节；19 例 E2E / verify:full 绿
