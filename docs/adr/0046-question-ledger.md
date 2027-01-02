# 0046 · 问句台账（R8）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §4 图 C、§5 R8；任务卡 `M62-08`

## 背景

批注缓存里的「一问」和用户自己卡里的问号，用过一次就沉在缓存里；回看回路缺一个把「值得追的问题」带到下一次回顾的入口。AI 时代稀缺的不是答案，是问题——台账要把这些问句从缓存垃圾变成下一轮输入。

## 决策

1. **数据边界**：新本机键 `note.recall.questions`（`domain/recall/questions.ts`），上限 200 条、按 `createdAt` 倒序截断；条目 `{id, noteId, text, source: 'memo' | 'annotation' | 'weekly', createdAt, answeredAt}`，`id = source:noteId:hash(source+text)`；只存本机 localStorage，不上报、不进同步 settings、不联网。结构不合法的条目读回时跳过，坏 JSON 回退空表。
2. **两个来源**：
   - `memoQuestions(notes)`：用户卡正文（`richToPlain` 去标记、去标签）最后一句以 `?` / `？` 收尾、长度 4–80 字者；已删卡不算。
   - `annotationQuestions(entries)`：批注一问（`readAnnotationQuestions()` 在 `annotation.ts` 扫描本机 `note.annot.v2.` 单卡槽位，跳过 `pair.`，只取 `looksLikeQuestion` 的条目，不触发任何模型请求）。
3. **总开关纪律**：`ReviewView` 只在 `readLlmEnabled()` 为真时才读批注缓存并纳入台账；`visibleQuestions(list, llmEnabled)` 在关掉大模型总开关后只保留 `source === 'memo'`——关总开关不读、不显示任何模型问句。
4. **回顾里的使用**：当前卡若在台账里有未回应的问句（`unansweredForNote`），`ReviewStage` 在回应区上方显示「上次你在这里问过：……」（`reviewOldQuestionPrefix` 进 `copy.ts`）；用户写一句回应（既有 `buildReviewReply`，落成带 `@[原卡](note:id)` 的新笔记，零新协议）时 `markQuestionAnswered` 把该问句标为已回应并写回台账，之后不再出现。
5. **合并语义**：`mergeQuestions` 同 id 保留已有条目（不重置 `answeredAt`），只补新问句。

## 兼容性与回滚

- 新增独立本机键，不动协议、schema 与同步；清掉该键即回到零。
- 回滚：移除 `ReviewStage` 的旧问句段与 `ReviewView` 的台账 effect 即可，笔记与批注缓存不受影响。

## 验收

- `questions.test.ts`：问句提取、富文本与标签剥离、删卡排除、合并保留已回应状态、上限截断、坏数据回退、总开关关闭只留卡内问句。
- `pnpm verify` 全绿（VERIFY_OK）；`annotation.ts` 480 行仍在存量基线 497 内。

## 尚未完成

- R10 可选语义联想（L1）：需单独 ADR 并重看 v3.0 §3.15；只发本地候选池有限摘要、模型只返候选池 id + ≤20 字理由、写本机缓存标来源、关总开关零请求。
