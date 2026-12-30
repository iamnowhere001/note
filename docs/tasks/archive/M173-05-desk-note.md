# M173-05 · 首页「桌边旧笺」：输入台下方一张旧卡，读一读 / 写一句 / 换一张 / 收起今日

档位：M
成本自报：轮次 3 / 返工 2 / 模型 强
何时读我：改首页输入台下方旧笺条、旧笺选卡（`domain/home/deskNote`）、桌边旧笺设置开关或本地 `desk_*` 回看事件时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) 提案 B（W1）；依赖：[ADR-0039](../../adr/0039-recall-events-and-review-feedback.md)。

## 目标

- 首页（全部笔记、未筛选、未多选、有旧笺可露时）在**输入台下方、时间线上方**露一条可收起的**桌边旧笺**：`多久之前 · #标签`（取第一个标签）+ 两行摘要；动作一行：`读一读 / 写一句 / 换一张 / 收起今日`。
- 选卡纯本机确定性：那年今日（往年同月同日，按写入时间从新到旧）→ 30 天前的今天 → 至少 7 天前写的旧卡（按 `日期|笔记 id` 本机哈希排定当天顺序）；「换一张」按当天盐值取下一张；池里只有一张时不给「换一张」。
- 「写一句」在条内展开小输入框，提交后用既有 `buildReviewReply` 落成带原卡 `@提及` 的新笔记；「读一读」打开原卡（`#/note/<id>`）；「收起今日」只收今天，次日再来。
- 设置 › 通用 › 每日回顾末尾加一组「首页旧笺」开关（默认开，设备本地）；新增本机回看事件 `desk_open` / `desk_reply`，**不计入**回顾天数（`countRecall().activeDays` 与统计的回顾天数都不变）。

## 非目标

不改选卡算法 / 回顾页面 / 时间线卡片 / 首页空态；不做今日一问芯片（M173-02）与问句信箱（M173-06）；不进同步、不上报、不推送、无红点；不改 `scripts/verify/*` 与 `docs/spec/*`。

## 视觉目标

- 参考：现有 `.day-head` 日签的「小号疏排 + 衬线 + 发丝线」；回顾卡头「写于 N 天前」的金衬线；`.page-kicker` 的「2px 金短横 + 疏排小字」；回顾卡脚 `.btn-text` 文字钮。
- 版式：输入台纸卡下方、日签头上方（随 feed 滚动）。首行左：2px 金短横 + 衬线小字「N 天前 / N 个月前 / N 年前」+ `· #标签`（accent 色静态文本）；首行右：四枚 `.btn-text` 文字钮（读一读最重、收起今日最轻）；次行摘要用阅读字体、最多两行截断；条底一条发丝线与时间线隔开。**无卡片底、无边框、无阴影**（不抢输入台）。
- 签名细节：不加任何标题（「为什么有这张」由金短横 + 年龄自明）；390 宽时动作行折到摘要上方独占一行、按钮命中区 ≥ 44px；写一句展开的输入框用与回顾回应框同一套纸面控件视觉。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 旧笺纯函数：`deskNotePool`（那年今日 → 30 天前 → 旧卡哈希序）+ `pickDeskNote`（按盐循环）+ 摘要截断 | `domain/home/deskNote.ts`（新）、`deskNote.test.ts`（新） | 单测（红 → 绿） | — |
| 2 | 本机偏好：开关 / 当天盐 / 收起日期（`note.desk.*` 键）+ `desk_open` / `desk_reply` 事件与聚合 | `domain/home/deskNotePrefs.ts`（新）、`deskNotePrefs.test.ts`（新）、`domain/recall/events.ts`、`events.test.ts` | 单测 | — |
| 3 | 文案：`deskCopy.ts`（新）+ `deskAgeLabel` 模板 + 设置文案三键 | `design/deskCopy.ts`（新）、`design/copyTemplates.ts`、`design/copy.test.ts`、`design/settingsCopy.ts` | `copy.test.ts` | 1–2 |
| 4 | UI：`DeskNote` 组件 + 样式、`HomeView` 插槽、`AppViewport` 装配、设置开关 | `components/home/DeskNote.tsx`（新）、`styles/desk-note.css`（新）、`views/HomeView.tsx`、`app/AppViewport.tsx`、`components/settings/SettingsReview.tsx` | 截图 / `ui:audit` | 1–3 |
| 5 | E2E 与收口（截图 / `ui:audit` / `verify`） | `e2e/desk-note.spec.ts`（新）、本卡、`docs/tasks/README.md`、`CHANGELOG.md`、`docs/design/visual-system.md` §8 | `pnpm verify` | 4 |

## 验收标准

- [x] `deskNote.test.ts`：那年今日（往年同月同日）排最前、其次 30 天前的今天、其余 ≥7 天旧卡按 `日期|id` 哈希排；今天与 7 天内的新笔记、已删除不进池；`pickDeskNote` 按盐值循环、池空返回 null；摘要去掉标签与富文本标记并截断
- [x] `deskNotePrefs.test.ts` / `events.test.ts`：开关默认开、写 off 落盘并通知订阅；盐值按日期累加；收起只认当天；`desk_open` / `desk_reply` 可入账并计数，且不增加 `countRecall().activeDays`
- [x] E2E `desk-note.spec.ts`：首页露旧笺且顺序对（那年今日 > 30 天前 > 旧卡）；换一张换下一张；读一读打开原卡并记 `desk_open`；写一句落新笔记（带 `@` 提及）并记 `desk_reply`；收起今日后刷新不再出现；设置关掉后不出现；池里一张时不显示换一张
- [x] 截图（首页桌面浅 / 深 + 390，含旧笺默认态与写一句展开态）+ `pnpm ui:audit home` 桌面 0 违规；`pnpm verify` 全绿；首屏预算不超
- [x] 空库 / 全是新笔记 / 日期或分类筛选 / 多选态 / 无权限存储时首页不露旧笺且不报错（E2E 或单测覆盖）

## 验收证据

- `pnpm --filter @note/web exec vitest run src/domain/home src/design/copy.test.ts src/domain/recall/events.test.ts src/app/appSplit.test.ts`：5 文件 38 例全过（`deskNote.test.ts` 5 例：顺序 / ≥7 天与已删除不进池 / 30 天前跨月跨年按本地日历 / 盐值循环与池空返回 null / 摘要去标签与富文本并截断；`deskNotePrefs.test.ts` 3 例：开关默认开与 off/on 落盘并通知、存储 null 与抛错回退默认不抛错 / 盐值按日期从 0 累加、坏值回退 0 / 收起只认当天、次日重新出现、存储不可用不报错；`events.test.ts` 8 例：聚合对象含 `deskOpen: 2, deskReply: 1`、空账本含两个 0、新增「首页旧笺的读一读 / 写一句计自己的数，但不算回顾天数与看过的笔记」；`copy.test.ts` 20 例：新增 `deskAgeLabel` 0/负数/59/60/364/365/730 边界）。
- `pnpm test:e2e desk-note.spec.ts`：3 例全过（① 顺序：`1 年前` `#读书` → 换一张 `30 天前` `#产品` → 再换到旧卡之一（`10 天前` / `15 天前`）→ 读一读后 hash 为 `#/note/<id>` 且账本 1 条 `desk_open`、`noteId` 对；② 写一句：单卡时不显示换一张、点开输入框聚焦、回车后出现「已记下，留在你的时间线里了。」、时间线首条含回应正文与原卡 `@` 胶囊、账本 1 条 `desk_reply`、无 `desk_open`；③ 空库 → 只有今天的新卡 → 加 40 天旧卡，分类「有图片」/日期筛选 `#/date/<今天>` / 多选态都不露旧笺、回到全部笔记再出现；收起今日落 `note.desk.hidden=<今天>` 且刷新不出现；清掉后重载回来；设置 › 通用 › 每日回顾「桌边旧笺」开关默认 `aria-checked=true` → 关后 `note.desk.enabled=off` 且首页不出现 → 再开后出现；全程无页面报错）。
- `pnpm ui:audit home`：1440×900 通过；390×844 通过（仅提示既有命中区 < 44px 7 处，旧笺四枚按钮走 `touch.css` 的 `.btn-text` 44px）。
- `pnpm verify`：`VERIFY_OK`（guards / check / build / budget / docs-facts 等 15 步全绿，12.9s）。
- `pnpm verify:budget`：首屏 JS 212.8 KB / 240.0 KB OK，首屏 CSS 17.4 KB / 30.0 KB OK（旧笺样式随 `styles.css` 进首屏）。
- 无权限存储：`deskNotePrefs.test.ts` 用 `null` 与抛错 `PrefStorage` 覆盖读回默认（开 / 盐 0 / 未收起）、写不抛错；`DeskNote` 在 `enabled=false` / `hidden=true` / 池空时直接返回 `null`。

## 截图证据

临时脚本 `/tmp/m173-05-shots.mjs`（自启 vite `127.0.0.1:5395` + `__noteTest.store.putNote` 种子：今天新卡、去年同日、30 天前、10 天前、15 天前；输出 `.screenshots/m173-05/`）：

- `home-desk-desktop-light.png` / `home-desk-desktop-dark.png`：桌面 1440×900 浅 / 深默认态——输入台下方无框窄笺（金短横 + 衬线 `1 年前` + `#读书`，右边四枚文字钮右对齐），两行内摘要，底部发丝线与时间线隔开。
- `home-desk-second-desktop-light.png` / `-dark.png` / `-mobile-light.png`：点「换一张」后换到 `30 天前 · #产品`。
- `home-desk-reply-desktop-light.png` / `-dark.png` / `-mobile-light.png`：写一句展开态——纸面输入框获焦并已输入，主按钮「记下」+ 次按钮「收起」，与回顾回应框同一套控件视觉。
- `home-desk-replied-desktop-light.png`：回车提交后条内显示「已记下，留在你的时间线里了。」，时间线顶部出现带 `@三十天前的产品卡…` 胶囊的新笔记。
- `settings-desk-desktop-light.png`：设置 › 通用 › 每日回顾末尾「首页旧笺」组，「桌边旧笺」开关默认开，说明「每天在输入台下方放一张旧笔记；收起后明天再来。」。
- `home-desk-mobile-light.png`：390×844——动作行折到摘要上方独占一行、两端对齐（读一读 / 写一句 / 换一张 / 收起今日），摘要两行内。

自检修正：首版截图发现桌面四枚钮挤在一起且未右对齐，排查为 `desk-note.css` 原先由 `DeskNote.tsx` 组件级 import，开发态注入顺序早于 tailwind 的 `@layer theme, base, components, utilities` 声明，`base` 的 `* { margin: 0 }` 反盖 `components` 层的 `margin-left: auto` 与 `.btn-text` 内边距；改为在 `styles.css` 入口按顺序 `@import './styles/desk-note.css'`、组件不再 import 后截图恢复（与 `composer.css` 等首屏样式一致，也被首屏预算计入）。

## 涉及文件（预期）

`apps/web/src/domain/home/deskNote.ts`（新）、`deskNote.test.ts`（新）、`deskNotePrefs.ts`（新）、`deskNotePrefs.test.ts`（新）、`domain/recall/events.ts`、`events.test.ts`、`design/deskCopy.ts`（新）、`design/copyTemplates.ts`、`design/copy.test.ts`、`design/settingsCopy.ts`、`components/home/DeskNote.tsx`（新）、`styles/desk-note.css`（新）、`views/HomeView.tsx`、`app/AppViewport.tsx`、`components/settings/SettingsReview.tsx`、`e2e/desk-note.spec.ts`（新）、`docs/design/visual-system.md` §8、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 17 文件、~450 行；风险：旧笺组件与样式进首屏闭包（看 `verify:budget` 的 JS / CSS 余量）；`review-reply-input` 类来自懒加载的 `review.css`，旧笺输入框须自带样式；`HomeView` 在空库 / 筛选 / 多选态不能露旧笺；新增事件类型需改 `countRecall` 聚合单测并保证不改回顾天数。

## 实际改动与偏差



- 新增：`domain/home/deskNote.ts`（`deskNotePool` / `pickDeskNote` / `deskNoteExcerpt`）、`domain/home/deskNotePrefs.ts`、`design/deskCopy.ts`（`DESK_COPY`）、`components/home/DeskNote.tsx`、`styles/desk-note.css`、`e2e/desk-note.spec.ts` 及两份单测；改：`domain/recall/events.ts`（`RECALL_EVENT_TYPES` 增 `desk_open` / `desk_reply`，`RecallCounts` 增 `deskOpen` / `deskReply`，`countRecall` 仅非 desk 事件计入 `activeDays`）、`events.test.ts`、`design/copyTemplates.ts`（`deskAgeLabel`）、`design/copy.test.ts`、`design/settingsCopy.ts`（`deskGroup` / `deskSettingLabel` / `deskSettingDesc`）、`views/HomeView.tsx`（可选 `deskNote` 插槽，条件 `!multiSelect && activeDate === null && activeCategory === null && !isEmpty`）、`app/AppViewport.tsx`（装配）、`components/settings/SettingsReview.tsx`（「首页旧笺」组 + 开关，`subscribeDeskEnabled` 让首页未卸载时也即时隐藏 / 出现）、`styles.css`（入口 import）、`docs/design/visual-system.md` §8（样式地图加一行）、`docs/tasks/README.md`、`CHANGELOG.md`。
- 偏差 1（样式入口）：`styles/desk-note.css` 进 `styles.css` 首屏入口而非组件级 import（原因见截图证据）；`HomeView` 的 `deskNote` 插槽由外层条件控制，组件本身在 `enabled=false / hidden / 池空` 时返回 `null`。
- 偏差 2（格式化）：`AppViewport.tsx` 与 `HomeView.tsx` 是 HEAD 存量未 Prettier 化文件，本次只做最小改动、未整文件格式化（否则仅格式化就会把 `AppViewport.tsx` 从 249 行撑到 336 行，触发 `appSplit.test.ts` 的 ≤300 行守卫）；其余改动与新文件均已 Prettier。
- 已知观感：首页同时存在既有「那年今日 · N 条」胶囊行与旧笺；当旧笺选到那年今日那张时两处会并排出现同一张卡（旧笺在上、胶囊行在下），保留既有入口不改，待后续体验反馈再定。
- 设置开关组叫「首页旧笺」、开关行叫「桌边旧笺」，放在「挑选范围」之后（设置 › 通用 › 每日回顾末尾）。
首页输入台下方露桌边旧笺：纯本机确定性选卡（那年今日 → 30 天前 → ≥7 天旧卡哈希序），可读一读 / 写一句 / 换一张 / 收起今日，设置 › 通用末尾可关；desk_open / desk_reply 只计自己的数不计回顾天数。单测 38 例、E2E 3 例、verify 与 ui:audit home 全绿，首屏 JS 212.8/240 KB、CSS 17.4/30 KB。
