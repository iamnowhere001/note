# M173-02 · 输入台生活入口：今日一问芯片 + 空态导入直链 + manifest 快捷方式

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：改输入台今日一问芯片、首页空态导入出口、PWA `shortcuts` 或输入台语音按钮时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) 问题 06 / W1；依赖：M173-06（今日一问同池）。

## 目标

- 首页输入台纸卡下方加一枚安静的**今日一问芯片**（与回顾页问句信箱同一问源 `statsDailyQuestion(now)`）：点一下把今天的问题预填进输入台、光标落到末尾，不替用户写；草稿已含该问题时芯片置灰显示「已填入」，草稿清空后恢复可点。
- 首页空态提示第二行给文字链「已有 flomo / 备份？去导入」，直达设置 › 导入导出（`#/settings/transfer`）。
- `manifest.webmanifest` 声明 `shortcuts`：「写一条」（`/`）与「每日回顾」（`/#/review`）。
- 输入台工具行在能力可用时（macOS 桌面端且语音偏好未关）显示「按住说话」复用系统听写；Web / Windows 等不可用环境不渲染该按钮。

## 非目标

不做 Web Speech 云端识别（不满足本地优先）；不改问句台账 / 问句信箱数据；不改设置导航结构；不重排输入台既有按钮；不改 `scripts/verify/*` 与 `docs/spec/*`。

## 视觉目标

- 参考：输入台纸卡与 `.composer-tool` 的轻量文字钮；桌边旧笺 / 问句信箱的「金短横 + 衬线小字」；`.empty-state-hint` 的克制说明行。
- 版式：芯片位于输入台纸卡下方左侧（不占 `.composer` 高度，守住移动端输入台 ≤136 / ≤180 的高度契约），胶囊发丝边（accent 24% 混线）+ 轻微 accent 底；内容为 2px 金短横 + 疏排小字「今日一问」+ 衬线问题（单行省略，窄屏可折两行）+ 尾部小字「填入 / 已填入」。空态文字链在提示第二行居中、纯文字钮，不抢输入台。
- 签名细节：芯片不设关闭按钮、不弹提示；点后问题落进草稿，芯片原地置灰显示「已填入」不造成布局跳动，发完恢复可点。390 宽不横向溢出，命中区 ≥ 44px。

## 验收标准

- [x] `pwa.test.ts` 校验 `manifest.shortcuts` 含「写一条」`/` 与「每日回顾」`/#/review` 及图标；`copy.test.ts` 校验新增文案键与 `composerDailyAria` 模板
- [x] E2E `composer-entry.spec.ts`：首页出现今日一问芯片 → 点击后输入台含当日问题且芯片置灰「已填入」 → 写入回应发出后笔记含问题与回应、芯片恢复可点；多段草稿时点击追加不覆盖原草稿
- [x] E2E 空态：全新库显示「已有 flomo / 备份？去导入」→ 点击打开设置并停在「导入导出」分区
- [x] E2E 不可用环境（Chromium 浏览器）输入台不渲染语音按钮；`dictation.test.ts` 继续覆盖 Web / Windows 不可用与 macOS 桌面可用
- [x] 截图（首页桌面浅 / 深 + 390 含芯片；空态含导入链桌面浅 + 390）+ `pnpm ui:audit home` 通过；`pnpm verify` 全绿；首屏预算不超

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/app/pwa.test.ts src/design/copy.test.ts src/capture/dictation.test.ts src/app/appSplit.test.ts src/design/statsCopy.test.ts` → 5 文件 40 例全过（`pwa.test.ts` 6 例：`manifest.shortcuts` 含「写一条」`/`、「每日回顾」`/#/review` 与 192 图标；`copy.test.ts` 22 例：新增 `composerDailyKicker` / `composerDailyFill` / `emptyImportLink` 快照与 `composerDailyAria` 模板；`dictation.test.ts` 3 例继续覆盖 Web / Windows 不可用与 macOS 桌面可用）。
- E2E：`pnpm test:e2e composer-entry.spec.ts first-run-hint.spec.ts cohesion.spec.ts desk-note.spec.ts question-inbox.spec.ts` → 22 例全过；修复布局后复跑 `composer-entry.spec.ts home-polish.spec.ts cohesion.spec.ts` → 19 例全过（含 `home-polish` 390 / 360 / 320 三个输入台高度契约）；`visual.spec.ts` 更新移动浅色快照基线 1 张后 3 例全过。`composer-entry.spec.ts` 3 例：① 今日一问芯片点击预填且聚焦、不自动发出，芯片置灰「已填入」，已有草稿追加不覆盖，发出后笔记含问题与回应、输入台清空且芯片恢复可点；② 空态第二行「已有 flomo / 备份？去导入」点击打开设置并停在「导入导出」标题；③ Chromium 浏览器输入台不渲染 `.composer-voice` / 「按住说话」。
- `pnpm ui:audit home`：1440×900 通过；390×844 通过（仅提示既有命中区 < 44px 7 处，芯片在 390 宽 `min-height: 2.75rem`、空态文字链走 `.btn-text` 44px）。
- `pnpm verify`：`VERIFY_OK`（12.4s，guards / check / build / budget / docs-facts 等 15 步全绿）。
- `pnpm verify:budget`：首屏 JS 213.8 KB / 240.0 KB OK，首屏 CSS 17.7 KB / 30.0 KB OK。

## 截图证据

临时脚本 `/tmp/m173-02-shots.mjs`（自启 vite `127.0.0.1:5397`，`.screenshots/m173-02/`）：

- `home-qod-desktop-light.png` / `-desktop-dark.png` / `-mobile-light.png`：输入台纸卡下方左侧一枚胶囊芯片——金短横 + 疏排「今日一问」+ 衬线问题 + 尾部「填入」；桌面单行、390 宽铺满换行，不占 `.composer` 高度，时间线正常露出。
- `home-qod-filled-desktop-light.png`：点芯片后问题落进草稿、芯片原地置灰显示「已填入」、光标在末尾，用户写入回应中；右下字数与「记下」亮起。
- `home-empty-import-desktop-light.png` / `-desktop-dark.png` / `-mobile-light.png`：空态第一行提示 + 第二行居中文字链「已有 flomo / 备份？去导入」，不抢输入台与首启提示；深浅主题对比度正常，390 宽不溢出。

自检修正：首版把芯片放进 `.composer` 卡片内顶部，全量 E2E 暴露移动端 `.composer` 高度超契约（390 实测 198 > 136、320 实测 242 > 180）且移动浅色视觉快照差异 5%；第二版将芯片移出 `.composer`、挂在纸卡下方（`touch.css` 复原），并把「点击后隐藏」改为原地置灰「已填入」避免高度跳动，移动浅色快照按有意 UI 变更更新基线，`home-polish` / `cohesion` / `visual` 全过；全量 E2E 又暴露芯片尾部「填入」小字（`--ink-muted` 11px）对比度 4.49 差 0.01，改用 `--ink-muted-strong` 后 `a11y` / `ux-empty-recovery` / `ux-search-recent` 复跑全过。

## 涉及文件（预期）

`apps/web/public/manifest.webmanifest`、`apps/web/src/app/pwa.test.ts`、`apps/web/src/components/notes/Composer.tsx`、`apps/web/src/styles/composer.css`、`apps/web/src/app/AppViewport.tsx`、`apps/web/src/views/HomeView.tsx`、`apps/web/src/design/composerCopy.ts`、`apps/web/src/design/homeCopy.ts`、`apps/web/src/design/copyTemplates.ts`、`apps/web/src/design/copy.test.ts`、`e2e/composer-entry.spec.ts`（新）、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 13 文件、~180 行；风险：首页输入台在首屏闭包，新增芯片 DOM / 文案 / 样式计入首屏预算（余量 ~27KB JS / 12.6KB CSS）；桌面系统听写复用 `capture/dictation.ts`，Web / Windows 不渲染；设置深链依赖既有 `#/settings/transfer` 解析。

## 实际改动与偏差



- 新增/改：`public/manifest.webmanifest`（`shortcuts` 写一条 `/`、每日回顾 `/#/review`）；`components/notes/Composer.tsx`（`dailyQuestion` 芯片、`fillDaily` 追加不覆盖、草稿含问题即隐藏；`voiceOn = dictationAvailable() && readVoiceEnabled()` 时渲染「按住说话」复用系统听写）；`styles/composer.css`（`.composer-qod*`、`.composer-voice.is-active`）；`styles/touch.css`（复原，不再改网格）；`app/AppViewport.tsx`（向首页输入台传 `statsDailyQuestion(now)`）；`views/HomeView.tsx`（空态第二行导入文字链 → `#/settings/transfer`）；`design/composerCopy.ts`、`design/homeCopy.ts`、`design/copyTemplates.ts`、`design/copy.test.ts`；`app/pwa.test.ts`；`e2e/composer-entry.spec.ts`（新）；`docs/tasks/README.md`、`CHANGELOG.md`。
- 偏差 1（语音范围）：只复用 macOS 桌面端既有的系统听写桥（本机识别），不做 Web Speech 云端识别（不满足本地优先 / 隐私边界）；Web / Windows 不渲染按钮，由 E2E 与 `dictation.test.ts` 覆盖；桌面端按住说话的实机外观未在 Web 截图脚本中取得。
- 偏差 2（位置与状态）：芯片最终放在输入台纸卡下方而不是卡片内顶部，点击后不隐藏而是置灰「已填入」（避免布局跳动并守住 `.composer` 高度契约）；`Composer.tsx` / `HomeView.tsx` / `AppViewport.tsx` / `composer.css` 是 HEAD 存量未 Prettier 化文件，只做最小编辑未整文件格式化。
- 偏差 3（视觉快照基线）：`e2e/visual.spec.ts-snapshots/home-mobile-light-chromium-darwin.png` 因首页新增今日一问芯片按有意变更重新生成。
输入台纸卡下方加今日一问芯片（点击预填不覆盖草稿、草稿含问题置灰「已填入」），空态第二行给导入 flomo / 备份直链，manifest 补写一条 / 每日回顾快捷方式，macOS 桌面输入台复用系统听写（不可用环境不渲染）；单测 40 例、E2E composer-entry 3 例，verify、home-polish 高度契约与 ui:audit home 全绿。
