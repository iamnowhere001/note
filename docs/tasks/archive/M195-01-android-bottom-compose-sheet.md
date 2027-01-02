# M195-01 · Android 底部输入浮层：参考 flomo 移动端重做输入面板样式与交互

档位：L
成本自报：轮次 1 / 返工 1 / 模型 强
何时读我：继续打磨 Android 手机壳的输入体验（输入坞 → 浮层 → 发送的形态、工具取舍、补全停靠、键盘跟手）时。上游：`docs/design/android-mobile-plan.md` §2.2 / §2.5；依赖：M185-04 / M187-01 / M188-01 / M193-01。

## 目标

1. **全屏面板改底部浮层**：点底部输入坞后从底部滑出圆角浮层（约 255px 高、随内容长高），键盘弹起时贴在 `--kb-h` 上沿；上方露出被压暗 + 模糊的时间线（`backdrop-filter: blur`），点遮罩 / 下滑抓条 / 返回键收起，草稿保留在坞上。
2. **去标题栏与「完成」**：去掉「完成 / 写一条」顶栏，只留居中 36×4 抓条（图形与可读「收起输入面板」按钮）；收起路径 = 遮罩 / 抓条下滑 / 系统返回。
3. **底部单行工具 + 圆形发送键**：编辑器下方一行 6 个 ≥44px 图标工具（`#` 标签、图片、Aa 格式、无序列表、@ 提及、隐私锁；有序列表收进 Aa 格式条），右侧 44px 圆形纸飞机发送键（空态灰禁用、有内容金底，不再显示「记下」文字）；今日一问仍是编辑器上方单行胶囊，不换行不挤出屏幕。
4. **补全列表贴底停靠**：`#` / `@` 补全在浮层内改为固定贴底停靠（工具行上方、不遮发送键、不溢出浮层），桌面 / PWA 仍按光标定位。
5. **非目标**：不改桌面端与 PWA（浏览器）任何外观与交互（规则全部收在 `html[data-platform='android']` / `completionDock` 显式开启）；不改发送后连续记录、草稿机制、返回键栈、同步 / 存储；不改横屏判断语义（仅把阈值判定改挂在浮层容器高度上）；不新增运行时依赖。

## 视觉目标（U3）

- 参考：用户提供的 flomo 移动端输入截图（底部圆角浮层 + 上方模糊压暗露出时间线 + 居中抓条无标题 + 底部单行工具 + 右侧圆形麦克风与圆形纸飞机发送键）；对照本应用旧全屏面板截图（顶栏「完成 / 写一条」+ 7 图标行 + 单独「记下」胶囊行）。
- 要抄的 3 个具体点：① 浮层贴底、上圆角、上缘一道柔影 + 遮罩压暗模糊，输入时仍能感知后面的时间线；② 无标题无确认按钮，抓条居中，占位符在左上、编辑器吃剩余高度（空态约 3 行）；③ 底部只有一行：左侧等宽图标（≥44px），右侧圆形发送键（空态灰、有内容金），不再有第二行主按钮。
- 版式草图：区块 = 遮罩层 / 圆角浮层（抓条 → 今日一问胶囊单行 → 富文本编辑区 → 贴底补全 → 工具行 + 发送键）；层级 = 浮层 `--z-top`、阴影 `--shadow-md` 级；对齐与留白 = 浮层左右 `--space-4`，抓条上下 `--space-2`，工具行图标 `flex: 1 1 0` 均分、发送键 44×44 靠右、编辑器与工具行间 `--space-2`。颜色只取 `tokens.css`、文案只取 `copy.ts`；新样式只写 rem / 令牌 / 变量。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 浮层样式迁出独立文件：layer / scrim / sheet / handle / grabber / body、进退场与拖拽状态、紧凑与宽屏限宽、贴底补全 | `styles/mobile-compose.css`（新建）、`styles/mobile-shell.css`、`styles.css` | `verify:guards`（棘轮 / 预算 / 裸 px 0）+ 截图 | — |
| 2 | 浮层组件重写：测量 layer 高度判 compact、遮罩点击 / 抓条拖拽收起、读屏「收起输入面板」、进退场状态机与焦点归还保持 | `components/composer/MobileComposeSheet.tsx`、`design/composerCopy.ts` | E2E 面板手势 / 紧凑 / 安全区用例 | 1 |
| 3 | 工具收束与补全停靠：有序列表仅在 Android 浮层隐藏；`completionDock` 从 Composer → RichEditor → RichCompletionList 透传 | `components/rich/{RichTools,RichEditor,RichCompletionList}.tsx`、`components/notes/Composer.tsx`、`components/composer/MobileComposer.tsx` | 桌面 `rich-editor.spec.ts` 回归 + Android E2E | 1 |
| 4 | E2E 适配与新增：`closeSheet` 走遮罩；底栏 / 抓条 / 紧凑 / 安全区用例改新结构；新增 M195-01 三例（浮动高度 + 键盘 / 补全停靠 / 时间胶囊独占一行） | `e2e/mobile-shell.spec.ts` | `playwright test mobile-shell.spec.ts --project=mobile` | 1–3 |
| 5 | 文档同步：设计文档 §2.2 输入面板段与 §0 / §2.3 / §2.4 措辞、样式文件地图补两行 | `docs/design/android-mobile-plan.md`、`docs/design/visual-system.md` | `verify:docs-facts` | 1–4 |
| 6 | 收尾：截图自评、`ui:audit home`、`pnpm check` / `verify` / `verify:full`、卡尾 / 索引 / CHANGELOG、提交 | 卡与 `CHANGELOG.md` | 命令结果 | 1–5 |

## 验收标准（可测）

- [x] 390×844 Android 打开输入浮层：浮层贴视口底（`padding-bottom` 含 `--inset-bottom`）、上角圆角、上方 `.mobile-sheet-scrim` 有 `blur` 遮罩；无 `.mobile-sheet-title` / `.mobile-sheet-done`
- [x] 工具行 ≥5 个图标均 ≥44px 且与 44×44 圆形发送键同一行（同一 `getBoundingClientRect` 中线 / 底边不换行），发送键空态 `disabled` 且无「记下」文字、有内容后底色变化且可点
- [x] 今日一问胶囊在编辑器上方单行（不换行、不溢出屏幕）；时间胶囊展开时日期框独占一行、发送键仍可点
- [x] 抓条居中略宽于浮层上缘；下滑未达阈值回弹、超过阈值收起；`pointercancel` 不误关；退场 200ms 后卸载且焦点回到 `.mobile-dock`
- [x] 浮层随内容长高不铺满全屏（空态约 255px）；注入 `--kb-h: 320px` 后浮层底边贴键盘上沿、上方仍露出遮罩；贴底补全列表在工具行上方、不盖住发送键，选中后标签落进正文
- [x] 844×390 横屏紧凑：隐藏今日一问、工具与发送同行且全部可见；注入 `--inset-top/left/bottom` 安全区断言通过
- [x] 桌面 1440 / PWA 390 无变化：`rich-editor.spec.ts`、`composer-entry.spec.ts`、`experience.spec.ts`、`home-polish.spec.ts` 等桌面回归全绿；Android 规则全部在 `html[data-platform='android']` 下
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full` 绿；`ui:audit home` 通过；截图 390 浅 / 深 + 横屏自评通过

## 涉及文件

`components/composer/{MobileComposeSheet,MobileComposer}.tsx`、`components/notes/Composer.tsx`、`components/rich/{RichTools,RichEditor,RichCompletionList}.tsx`、`design/composerCopy.ts`、`styles/mobile-compose.css`（新）、`styles/mobile-shell.css`、`styles.css`、`e2e/mobile-shell.spec.ts`、`docs/design/{android-mobile-plan,visual-system}.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险

约 11 文件 / ~1000 行变动（新增样式 327 行，删除旧面板样式 303 行）；风险：E2E 里 15 处「完成」按钮改为点遮罩收起，需同步所有既有面板用例；补全由光标定位改 fixed 停靠依赖 `.mobile-sheet` 的 `will-change: transform` 作为包含块；首屏 CSS 预算（新样式未分层但全在 Android 限定下）。

## 验收证据

- **E2E（本卡新增 3 例 + 底栏 / 抓条 / 紧凑 / 安全区重写）**：`pnpm exec playwright test --config e2e/playwright.config.ts --project=mobile e2e/mobile-shell.spec.ts` → **27 passed**；同项目 `mobile-system.spec.ts`、`critical-path.spec.ts`、`a11y.spec.ts`、`ux-empty-recovery.spec.ts` → 12 passed；桌面回归 `composer-entry.spec.ts`、`rich-editor.spec.ts`、`capture-window.spec.ts`、`experience.spec.ts`、`home-polish.spec.ts`、`cohesion.spec.ts`、`usability-polish.spec.ts`（chromium）→ 51 passed
- **质量门**：`pnpm check` → 14 tasks successful、oxlint 0 warnings 0 errors；`pnpm verify`（guards / budget / docs-facts 等）通过；`pnpm verify:full` 结果见下（卡尾「实际改动与偏差」）
- **UI 机检**：`pnpm ui:audit home` → 1440×900 通过；390×844 通过（提示：命中区 < 44px 4 个，为 PWA 既有项；Android 浮层由 E2E 实测）
- **截图自评**：`.screenshots/m195-01/`（脚本：Playwright + 本地 vite `data-platform=android`，390×844 浅/深、844×390 横屏）：
  - `sheet-empty-light/dark.png`：浮层贴底约 255px 高、上圆角、居中抓条、上方时间线被压暗模糊；占位符在左上、编辑器空态约 3 行；底行 6 个等距图标 + 右侧 44px 圆形发送键，空态为浅灰禁用；深色纸墨金不发灰
  - `sheet-filled-light/dark.png`：输入后发送键变墨金实底圆形可点；`#` 补全贴底停靠在工具行上方、不遮发送键；工具选中态（列表）有浅金底
  - `sheet-capsule-light/dark.png`：时间胶囊展开后日期框独占一整行，不与 6 个工具图标挤在一起，发送键仍靠右可点
  - `sheet-kb-*`（标签页输入浮层，预填 `#当前标签`）、`sheet-landscape-light/kb`（844×390 紧凑：隐藏今日一问、工具与发送同行且完整可见）、`home-light/dark.png`（首页输入坞与旧版一致）
  - 对照旧版 `before-sheet-empty-light.png` / `before-sheet-filled-light.png`：原为全屏「完成 / 写一条」顶栏 + 7 图标行 + 单独「记下」胶囊行，已按参考图替换

## 截图证据（UI / 样式卡必填）

- ① 浮层贴底与遮罩：`sheet-empty-light.png` 可见下方白色上圆角浮层、上方约 2/3 屏时间线被模糊压暗，有明确的前后层级；② 无标题 + 抓条 + 单行工具：浮层顶部只有居中短握把，底行 6 图标等距、右侧圆形纸飞机按钮与图标同行；③ 空 / 有内容状态：空态发送键浅灰禁用，输入后变墨金实心且补全条贴底出现在工具行上方；④ 深色：`sheet-empty-dark.png` 背景墨色、浮层深纸面、抓条与占位符对比度足够；⑤ 横屏：`sheet-landscape-light.png` 浮层收紧为矮布局，工具与发送仍一行完整可见

## 实际改动与偏差

实现与偏差：输入面板改为底部输入浮层（新增 styles/mobile-compose.css 承载浮层 / 遮罩 / 抓条 / 工具行 / 贴底补全，mobile-shell.css 删旧面板 303 行）；MobileComposeSheet 重写为按 layer 高度判 compact、遮罩与抓条拖拽收起、读屏「收起输入面板」；completionDock 经 Composer → RichEditor → RichCompletionList 透传（桌面 / PWA 仍跟随光标）。偏差：合入前误跑 pnpm format:changed 批量格式化了 Composer / RichEditor 等存量文件导致撑破行数预算，已回退为最小逻辑改动；verify:full 只剩两例白名单已知失败（M191-01 / M194-01），verify 步骤通过。
