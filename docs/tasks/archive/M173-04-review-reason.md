# M173-04 · 回顾有据：卡片「来由行」与完成页「重遇 / 回应 / 问题」关系小结

档位：M
成本自报：轮次 2 / 返工 1 / 模型 强
何时读我：改每日回顾舞台的卡片头、完成页关系小结或回顾来由 / 问句数据来源时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) 提案 D（W1）、[ADR-0039](../../adr/0039-recall-events-and-review-feedback.md)、[ADR-0046](../../adr/0046-question-ledger.md)。

## 目标

- 回顾卡头（写于 N 天前 · 字数）下方、标签上方多一行**来由**，取其一、纯本机确定性：① 这张卡还有没回应的旧问句 → 「上次你在这里问过：…」（取代原卡片下方孤立的旧问句行）；② 上次回顾它（严格早于今天）已满 7 天 → 「N 天没见」；③ 它带的某个标签本周（周一起）还在别的笔记里出现 → 「和本周 #标签 相邻」（取本周出现最多的那个）；都不满足则不给来由，不硬凑。
- 完成页概要句下方多一行**关系小结**：「重遇 / 回应 / 问题」三个数字（重遇 = 这批里之前看过几张；回应 = 这一遍写了几句回应；问题 = 这批里仍未回应的问句条数，关总开关只算卡内问句）；只显示非零项，三项全零不渲染；不出现百分比、连续天数。

## 非目标

不改选卡算法与节律加权（来由只解释、不参与选卡）；不新增协议 / schema / 同步；不做问句信箱入口与今日一问预填（M173-06）；不改 `reviewDoneSummary` 句式；不新增运行时依赖。

## 视觉目标

- 参考：现有 `.page-kicker` 的「18×2px 金短横 + 疏排小字」；卡头「写于 N 天前」金衬线 + 灰色日期；统计卡的「数字在上、标签在下、发丝分隔」。
- 版式：来由行与卡头左对齐、距卡头 10px，一行 13px 小字（`--ink-muted-strong`），前置 2px 金短横；问句类来由前缀灰字 + 问句原文 `--ink`。完成页三格居中横排、最大宽 21rem，格间发丝竖线，数字衬线 18px、标签 11px 疏排 `--ink-muted-strong`。
- 签名细节：全卡只给一条来由、不叠解释；零值不出现，全零整块不渲染（不做成记分牌）；`prefers-reduced-motion` 无关（静态行）；390 宽三格不换行、问句来由自然折行。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 来由纯函数：`reviewReasonFor` + `weeklyTagRanking`（周一 00:00 起、排除自身、按次数倒序 + 名称升序） | `domain/review/reviewReason.ts`（新）、`reviewReason.test.ts`（新） | 单测（红 → 绿） | — |
| 2 | 完成页计数：`countReencounters`（严格早于今天看过）与 `countBatchQuestions`（可见、未回应、属本批） | `domain/review/reviewSession.ts`、`reviewSession.test.ts` | 单测 | — |
| 3 | 文案：来由一行与完成页三格标签（`reviewCopy.ts`）、模板函数（`copyTemplates.ts`） | `design/reviewCopy.ts`、`design/copyTemplates.ts` | `copy.test.ts` | 1–2 |
| 4 | UI：`ReviewStage` 来由行接管旧问句行；`ReviewView` 计算来由与三数；`review.css` 样式 | `components/review/ReviewStage.tsx`、`views/ReviewView.tsx`、`styles/review.css` | 组件 / 截图 | 1–3 |
| 5 | E2E（来由三态 + 完成页小结）与收口（截图 / `ui:audit` / `verify`） | `e2e/review-reason.spec.ts`（新）、本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify` | 4 |

## 验收标准

- [x] `reviewReason.test.ts`：未答问句优先；上次看过 ≥7 天给「N 天没见」（跨月日期按日历日算）；从未看过不给「没见」；本周同标签给「和本周 #标签 相邻」并取本周最多的标签；都不满足返回 null；`weeklyTagRanking` 只算本周、排除自身
- [x] `reviewSession.test.ts`：`countReencounters` 只认严格早于今天的日期；`countBatchQuestions` 只数本批、未回应、开关关时不算批注 / 周记来源
- [x] 回顾卡有问句时来由行显示「上次你在这里问过：问句」且不再渲染原 `.review-old-question`；无问句时按「没见 / 本周标签」显示或没有来由行
- [x] 完成页在写了回应 / 有重遇 / 有未答问句时显示对应三格（非零项），全零不渲染；E2E `review-reason.spec.ts` 通过
- [x] 截图（review 桌面浅 / 深 + 移动、含来由与完成页）+ `pnpm ui:audit review` 桌面 0 违规；`pnpm verify` 全绿；首屏预算不增

## 涉及文件（预期）

`apps/web/src/domain/review/reviewReason.ts`（新）、`reviewReason.test.ts`（新）、`components/review/ReviewDone.tsx`（新，自 `ReviewView.tsx` 抽出的完成页）、`ReviewStage.tsx`、`reviewSession.ts`、`reviewSession.test.ts`、`apps/web/src/design/reviewCopy.ts`、`copyTemplates.ts`、`components/review/ReviewStage.tsx`、`views/ReviewView.tsx`、`styles/review.css`、`e2e/review-reason.spec.ts`（新）、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 12 文件、~260 行；风险：`review.css` 是存量样式文件（零散 px 棘轮只许减不许增，新规则全用 rem / var）；完成页多一行需在 390 宽与矮视口下不挤；`review-old-question` 并入来由行，相关 E2E 或样式引用需同步。

## 验收证据

- **单测**：`pnpm --filter @note/web exec vitest run src/domain/review/reviewReason.test.ts src/domain/review/reviewSession.test.ts src/design/copy.test.ts` → 3 文件 33 例全过（`reviewReason.test.ts` 5 例：问句优先；看过 29 / 7 天给「N 天没见」、今天记过不算（取 10 天前）；不足 7 天或从未看过给 null、24 天前 + 本周同标签落到 `weeklyTag`；本周标签取出现最多；`weeklyTagRanking` 只算本周、排除自身、标签去重、并列按名称。`reviewSession.test.ts` 9 例：新增 `countReencounters` 只认严格早于今天（12-23 → 3，12-21 → 1）；`countBatchQuestions` 只数本批、未回应、关总开关不算批注来源。`copy.test.ts` 19 例：新增两模板键非空）。
- **E2E**：`e2e/review-reason.spec.ts` 3 例全过——①来由取其一（问句卡「上次你在这里问过：这本书里哪一句最让你意外？」；20 天前看过的旧卡「20 天没见」；与本周 `#产品` 相邻「和本周 #产品 相邻」；无任何线索的独行卡不给来由行）；②完成页关系小结 3 格依次「重遇 / 回应 / 问题」各为 1；③三项全零时 `.review-done-facts` 不渲染、完成页原有按钮照常可见。
- **全量门禁**：`pnpm verify:full` → `VERIFY_FULL_OK`（208.1s；verify 10.3s 全绿含 docs-facts / budget；E2E 288 passed / 5 skipped，较上轮 +3；`.metrics/gate.json` 记 head `1046f97` ok）；`pnpm check` 14 任务全过、oxlint 0 错 0 警告；`pnpm verify:guards` → `GUARDS_OK`（1286 文件 / 411 文档）；首屏预算 `JS 209.2 KB / 240 KB · CSS 17.1 KB / 30 KB`（较上轮 JS +0.1 KB，来自 3 个新文案键进入 `COPY` 主包）。
- **机检**：`pnpm ui:audit review` → 1440×900 通过；390×844 通过、命中区提示 3 处为上轮存量（来由行与三格数字均非交互元素）。

## 截图证据

`.screenshots/m173-04/`（临时脚本按 E2E 同款种子：问句卡 10 天前、旧卡 40 天前且 20 天前看过、产品卡 30 天前 + 本周 `#产品` 新卡、独行卡 30 天前；桌面浅 / 桌面深 / 390 宽各 4 张共 12 张）：`review-question-*`、`review-absence-*`、`review-week-tag-*`、`review-done-*`。重点自检：来由行与卡头左对齐、2px 金短横 + 13px `--ink-muted-strong` 一行，问句原文 `--ink` 衬线，深色下金条与文字对比清楚；完成页三格居中、数字衬线在上（18px）、标签 11px 疏排在下的「重遇 / 回应 / 问题」，格间发丝竖线，390 宽一行不折、与概要句、标签、按钮间距均匀。另跑 `pnpm screenshot review --out .screenshots/m173-04-default`（默认 4 条无问句 / 无回顾记录 / 无本周同标签的旧笔记）3 张：来由行不出现，卡片与完成页回到原样，确认无线索时不硬凑。

## 实际改动与偏差



- 新增 `domain/review/reviewReason.ts`（`REVIEW_ABSENCE_MIN_DAYS = 7`、`weeklyTagRanking`、`reviewReasonFor`，入参用 `reviewedDates?: readonly string[]`）；`reviewSession.ts` 增 `countReencounters`、`countBatchQuestions`。
- 文案：`reviewCopy.ts` 增 `reviewDoneReencounter / Replied / Questions`；`copyTemplates.ts` 增 `reviewReasonAbsence(days)`（`N 天没见`）、`reviewReasonWeeklyTag(tag)`（`和本周 #标签 相邻`）；问句来由复用 `reviewOldQuestionPrefix`。
- UI：`ReviewStage.tsx` 的 prop `oldQuestion` 换成 `reason?: ReviewReason | null`，在卡头后、标签前渲染 `.review-reason`（取代原卡片下方 `.review-old-question`）；`ReviewView.tsx` 增 `repliedCount`（写一句回应 +1，换一批 / 再看一遍 / 卡片组变化归零；完成页补写一句不计入）与 `reviewedDates / weekTags / reason / reencounters / batchQuestions` 计算；完成页独立成 `components/review/ReviewDone.tsx`（见偏差 1）；`review.css` 以 `.review-reason*` 替换 `.review-old-question*`，新增 `.review-done-facts / -fact` 及 390 宽收紧，全部 rem / var 无裸 px。
- 偏差 1：收尾时 `verify:guards` 报 `ReviewView.tsx` 446 行超 400 行新文件上限（改前 383 行）→ 把完成页整块（含完成页补写一句的本地状态）抽成 `components/review/ReviewDone.tsx`（137 行），`ReviewView.tsx` 降至 356 行，行为与 E2E 不变。
- 偏差 2：问句卡的测试种子里问句与标题同段时，问句抽取会带上前缀整句（`rotate` 取最后一段含 `？` 的整句），E2E 样例改为整卡就是一个问句，期望随之对齐；产品行为即「来由引用整句原文」。
- 偏差 3：默认 `pnpm screenshot review` 的种子（无问句 / 无回顾记录 / 无本周同标签）不会出现新 UI，新 UI 截图由临时脚本另出（未改 `scripts/screenshot.mjs`，该目录改动需 A2 批准）。
新增回顾来由纯函数（问句/没见 N 天/本周同标签）与完成页重遇/回应/问题关系小结；来由行取代旧问句行；完成页抽成 ReviewDone；E2E 新增 review-reason 3 例，verify:full 288 过。
