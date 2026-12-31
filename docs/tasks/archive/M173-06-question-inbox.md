# M173-06 · 问句信箱：每日回顾页头下可收起的一栏未答问题，点一句就写回应

档位：M
成本自报：轮次 3 / 返工 1 / 模型 强
何时读我：改每日回顾页「问句信箱」、问句台账的来源合并（卡里 / 批注 / 周记 / 今日一问）或回顾页预填输入台时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) 提案 D（W1）；依赖：[ADR-0046](../../adr/0046-question-ledger.md)（问句台账）、M173-04 / M173-05。

## 目标

- 每日回顾页头下方（回看台顶部，W1 暂放每日回顾页）一条**可收起**的「问句信箱」入口：收起时一行（金短横 + 衬线「问句信箱」+ `未答 N 问` + 箭头）；展开后列出未答问题，每条带来源小字（`卡里` / `批注` / `周记` / `今日一问`），按「今日一问在前，其余按时间从新到旧」排、同文去重。
- 来源合并：卡里的问号（`memoQuestions`）与批注一问（`annotationQuestions`）沿用既有台账；新增**周记的一问**（扫本机周记批注 `note.annot.week.v2.*` 与本周一页 `note.weekly.page.v1.*` 缓存，每周取最新一条，`source: 'weekly'`，`noteId` 用 `week:<weekKey>` 占位）；模型来源（批注 / 周记）沿用总开关纪律：关掉总开关不读、不显示。
- **今日一问**（`statsDailyQuestion(now)`）接进同一池：作为当天不落台账的虚拟条目排在最前；点开可写一句回应（落成新笔记并记 `review_reply`、当天标记已答，localStorage `note.recall.dailyAnswered = 今日日期`），也可点「去输入台写」回首页并把问题**预填进输入台**（沿用现有 `sharePrefill` 通道）。
- 点一条问句 → 条内展开回应框（与回顾舞台同一套纸面控件视觉），提交后：有原卡（卡里 / 批注）走既有 `buildReviewReply` 落成带原卡 `@` 提及的新笔记并把问句标为已回应；周记 / 今日一问没有原卡，回应正文即新笔记；关闭后该条从列表消失。

## 非目标

不改选卡算法 / 回顾舞台 / 完成页 / 周记与批注的请求逻辑；不改问句台账结构（不加新 `source`、不改 `progressBundle`）；不做输入台今日一问芯片（M173-02）；不做新事件类型、不去重历史台账；不改 `scripts/verify/*` 与 `docs/spec/*`。

## 视觉目标

- 参考：回顾页 `.page-kicker` 的「金短横 + 疏排」、`.review-reason` 来由行、`.review-reply` 回应框；与桌边旧笺同一语言——**无卡片底、无阴影**，只用发丝线分隔。
- 版式：位于 `.page-head` 与 `.review-stage-wrap` 之间、与页头同宽；展开后的列表是一张张「问题窄笺」——左侧来源小字（`今日一问` 用 accent 色）、右侧衬线/阅读字体问句；点开的行有极浅 `--accent-wash`，回应框内缩与问句正文对齐。390 宽时来源折到问句上方、命中区 ≥ 44px。
- 签名细节：收起行只用一条 18×2 的金短横 + 衬线标题（与来由行 / 眉题同一记号），不配电邮图标、不加红点与未读钻。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 周记一问扫描：周记批注 + 本周一页缓存按周取最新一条 | `domain/ai/weeklyQuestions.ts`（新）、`weeklyQuestions.test.ts`（新） | 单测（红 → 绿） | — |
| 2 | 台账来源：`weeklyQuestions` 构造器 + `questionInboxView` 合成（今日一问虚拟条目、总开关过滤、去重、上限、当日已答偏好） | `domain/recall/questions.ts`、`questions.test.ts`、`domain/recall/questionInbox.ts`（新）、`questionInbox.test.ts`（新） | 单测 | 1 |
| 3 | 文案：`reviewCopy.ts` 增信箱键 + `copyTemplates.ts` 计数模板 | `design/reviewCopy.ts`、`design/copyTemplates.ts`、`design/copy.test.ts` | `copy.test.ts` | — |
| 4 | UI 与装配：`QuestionInbox` 组件 + 样式；`useRecallQuestions` 收口台账 effect；`ReviewView` 接入（回应 / 今日一问预填）；`AppViewport` / `App` 透传预填 | `components/review/QuestionInbox.tsx`（新）、`styles/question-inbox.css`（新）、`hooks/useRecallQuestions.ts`（新）、`views/ReviewView.tsx`、`app/AppViewport.tsx`、`App.tsx`、`docs/design/visual-system.md` §8 | 截图 / `ui:audit review` | 2–3 |
| 5 | E2E 与收口 | `e2e/question-inbox.spec.ts`（新）、本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify` | 4 |

## 验收标准

- [x] `weeklyQuestions.test.ts`：扫两类周记缓存（批注 + 本周一页），同一周取最新的那条；坏 JSON / 缺 `question` / 缺 `at` 跳过；按 `at` 倒序并受上限约束；`noteId` 为 `week:<weekKey>`
- [x] `questionInbox.test.ts` / `questions.test.ts`：`weeklyQuestions` 入账为 `source: 'weekly'`；信箱合成把「今日一问」排最前、其余未答按时间倒序，总开关关闭只留卡里 + 今日一问，同文去重、已答不计、超上限 `openCount` 仍为真实总数；`dailyAnswered` 只认当天、存储不可用不报错；回应里的 `@` 提及不算新问句
- [x] E2E `question-inbox.spec.ts`：每日回顾页头下露「问句信箱」并显示未答数；展开见卡里问句、周记的一问与今日一问；点一句展开回应框、回车后新笔记带原卡 `@` 提及且该问句从信箱消失、台账 `answeredAt` 落盘；周记一问落纯文本；今日一问「去输入台写」回首页且输入台已有问题文字；今日一问回应后当天不再出现（刷新后仍隐藏）
- [x] 截图（每日回顾页桌面浅 / 深 + 390，收起 / 展开 / 展开回应 / 已回应）+ `pnpm ui:audit review` 两视口通过；`pnpm verify` 全绿；首屏预算不回归（样式随 ReviewView 懒加载）
- [x] 总开关关闭时不读周记缓存（单测 / E2E 覆盖）；无未答问题时入口仍为一行且展开给安静空态；`ReviewView.tsx` 377 行 ≤ 400、`App.tsx` 359 行 ≤ 360、`AppViewport.tsx` 256 行 ≤ 300

## 验收证据

- `pnpm --filter @note/web exec vitest run src/domain/ai/weeklyQuestions.test.ts src/domain/recall/questionInbox.test.ts src/domain/recall/questions.test.ts src/design/copy.test.ts src/app/appSplit.test.ts`：5 文件 38 例全过（`weeklyQuestions.test.ts` 4 例：周记批注同周取最新、本周一页与批注同池取新、坏 JSON / 缺 question / 缺 at 跳过且不扫单卡批注、上限 12；`questionInbox.test.ts` 5 例：今日一问排最前 / 已答不进 / 时间倒序、总开关关闭只留卡里 + 今日一问、同文去重、超上限 openCount 仍真实、`dailyAnswered` 只认当天与存储异常兜底；`questions.test.ts` 6 例：`weeklyQuestions` 入账与 `memoQuestionOf` 剔除回应 @提及 的回归；`copy.test.ts` 21 例：计数 / 更多模板与四种来源标签）。
- `pnpm test:e2e question-inbox.spec.ts`：4 例全过（① 卡里 / 周记 / 今日一问同池且今日一问在前；点卡里一问回车后落带 `(note:<id>)` 提及的新笔记、台账 `answeredAt > 0`、周记一问落纯文本且 `meta.source=weekly`；② 今日一问「去输入台写」回 `#/` 且输入台含问题文字；直接回应后写 `note.recall.dailyAnswered=<今天>`、信箱空态，刷新后仍隐藏；③ 总开关关闭只显示今日一问 + 卡里、无周记；④ 空信箱收起行仍是一行、`aria-controls` 指向面板、展开给安静空态；全程无页面报错）。
- `pnpm ui:audit review`：1440×900 通过；390×844 通过（仅提示命中区 < 44px 3 个，无 axe serious/critical、无横向溢出）。
- `pnpm verify`：`VERIFY_OK`（guards / check / build / budget / docs-facts 共 13.6s）。
- `pnpm verify:budget`：首屏 JS 213.2 KB / 240.0 KB OK，首屏 CSS 17.4 KB / 30.0 KB OK（问句信箱样式随 `ReviewView` 懒加载，不进首屏）。

## 截图证据

临时脚本 `/tmp/m173-06-shots.mjs`（自启 vite `127.0.0.1:5396` + `__noteTest.store.putNote` 种子：10 天前带问号卡、40 天前旧卡；预置 `note.weekly.page.v1.2026-12-21.shot` 与 LLM 开启；输出 `.screenshots/m173-06/`，10 张）：

- `review-inbox-collapsed-desktop-light.png` / `-dark.png` / `-mobile-light.png`：页头下收起一行——金短横 + 衬线「问句信箱」+ `未答 3 问` + 箭头，无卡片底。
- `review-inbox-expanded-desktop-light.png` / `-dark.png` / `-mobile-light.png`：展开后今日一问（accent 来源字）/ 周记 / 卡里三条，发丝线分隔；390 下来源折到问句上方、命中区走 `--control-touch`。
- `review-inbox-reply-desktop-light.png` / `-dark.png` / `-mobile-light.png`：点开一条的行内回应框（与问句正文对齐、自动聚焦并已输入，`记下` / `收起`）。
- `review-inbox-replied-desktop-light.png`：回车后该条消失、计数 `未答 2 问`、条下显示「已记下，留在你的时间线里了。」，侧栏笔记数 2→3。

自检：桌面展开 / 收起 / 深色 / 390 布局不溢出；回应框与问句对齐、深色下 `--accent-wash` 悬停可见；移动端来源折行、命中区 ≥ 44px。

## 实际改动与偏差



- 新增：`domain/ai/weeklyQuestions.ts`（扫 `note.annot.week.v2.*` 与 `note.weekly.page.v1.*` 按周取最新一问、上限 12、坏缓存跳过）、`domain/recall/questionInbox.ts`（`questionInboxView` 同池 / 去重 / 截断、`note.recall.dailyAnswered` 当日已答读写）、`hooks/useRecallQuestions.ts`（台账 effect 自 `ReviewView` 抽出并接入周记来源）、`components/review/QuestionInbox.tsx`、`styles/question-inbox.css`、`e2e/question-inbox.spec.ts` 及三份单测；改：`domain/recall/questions.ts`（`weeklyQuestions` 构造器；`memoQuestionOf` 剔除 `@[...](note|doc:...)` 提及标记）、`design/reviewCopy.ts`（`INBOX_COPY`）、`design/copyTemplates.ts`（`inboxCountLabel` / `inboxMoreLabel`）、`views/ReviewView.tsx`（信箱渲染、`answerInbox`、今日一问预填、改用 `useLlmReady`）、`app/AppViewport.tsx` / `App.tsx`（`onPrefill` 透传至 `sharePrefill`）、`docs/design/visual-system.md` §8、`docs/tasks/README.md`、`CHANGELOG.md`。
- 偏差 1（模型来源可见性）：改为 `useLlmReady()`（大模型总开关 + 配置完整），总开关关闭时不读不显示批注 / 周记来源，与 ADR-0046 口径一致。
- 偏差 2（回应里的 @提及 不再成新问句）：`memoQuestionOf` 会把 `@[原卡问题？](note:...)` 的纯文本标签当成本卡最后一句问句，回应一问后会立刻多出一条未答问句；已在提取前剔除 note / doc 提及标记并补单测（既有回顾舞台回应同样受益）。
- 偏差 3（存量脏文件）：`App.tsx` / `AppViewport.tsx` 是 HEAD 存量未 Prettier 化文件，只做最小编辑不整文件格式化；`ReviewView.tsx` 保持 Prettier 且 377 行 ≤ 400。`styles/question-inbox.css` 仅由 `ReviewView` import，随懒加载分块。
- 未改台账结构：今日一问不写入 `note.recall.questions`（避免动 ADR-0046 schema），已答只存本机 `note.recall.dailyAnswered = 当天日期`；「今日一问」来源标签与「去输入台写」仅在展开今日一问时出现。
- 已知取舍：周记一问以本机周记缓存为来源，只有周记批注或本周一页生成过且总开关开启才进信箱；`openCount` 为去重后总数，超过 12 条时列表底部给「还有 N 问，先处理眼前这几条。」
新增「问句信箱」：每日回顾页头下可收起一栏，收拢卡里 / 批注 / 周记 / 今日一问的未答问题；点一句就地写回应（原卡带 @提及），今日一问可去输入台预填。新增 weeklyQuestions / questionInbox / QuestionInbox / question-inbox.css / useRecallQuestions / E2E 4 例；memoQuestionOf 剔除回应里的 @提及 防误生新问句；单测 38 例、verify 与 ui:audit review 全绿，首屏 JS 213.2/240 KB、CSS 17.4/30 KB。
