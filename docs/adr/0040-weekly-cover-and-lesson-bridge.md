# 0040 · 回看回路第 2 波：每周重读覆盖优先、探索利用桥接语义召回与讲次标签（R4–R5）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §5 第 2 波（R4、R5）；任务卡 `M62-02`

## 背景

1. **每周回顾的选卡与每日回顾互不知情**：`selectWeeklyPicks` 只按周哈希选题，同一张笔记可能连续几周被每周回顾反复选中，而用户其实刚在每日回顾里重看过它。
2. **探索利用的「回到你的笔记」只做关键词子串匹配**：措辞不同、主题相同（同义、改写）的笔记永远进不了桥接；高频关键词（整理、工具、文具）却能把不相关的笔记顶上来。
3. **练习卡只打 `#学习` 标签**：一旦积累几十张就无法按讲次区分，也没有明确的回归路径。
4. **下一讲推荐不看体检弱项**：学习地图的体检已经指出弱项讲次，推荐却只按线性顺序，两套信号各说各话。

## 决策

1. **每周重读覆盖优先**（`domain/review/weekly.ts`）：`selectWeeklyPicks(notes, userId, weekKey, count, reviewed?)` 增加可选的 `reviewed: ReviewedDates`（日期 → 已回顾笔记 id）。最近 `WEEKLY_COVER_WEEKS = 3` 周内被回顾过的笔记排到后面，组内仍按周哈希；`buildWeeklyReview` 增加第 5 个可选参数并透传；`WeeklyView` 传入 `readReviewedDates()`。不传 `reviewed` 时行为与旧版一致（便于旧测试与纯函数复用）。本周足迹来自回看事件账本：`reviewedNotes` 落在本周的条数显示为「本周你重新看回了 N 张笔记」（仅非「看全部」且 N > 0 时显示）。
2. **桥接统一为「向量召回 + 关键词解释」**（`domain/learn/bridge.ts`）：新增 `lessonProfileText(lesson)`（标题 + 命题 + 概念 + 要点 + 桥接关键词）；每条笔记去标签写法的纯文本（`plainOf`）本机向量与讲义画像求余弦，`similarity ≥ BRIDGE_SEMANTIC_MIN (0.12)` 即入选；排序分 = `similarity + 0.05 × min(命中关键词数, 3)`，避免高频词只靠子串压过语义更近的笔记。`pickBridgeNotes` / `countBridgeMatches` 增加可选 `profileText`，不传时保持纯关键词旧行为。`BridgeHit.similarity` 为新增只读字段。关键词为空但语义入选的卡片，高亮行显示文案 `learnBridgeRelated`（「主题相近」）。
3. **练习卡标签 `学习/<讲名>`**（`domain/learn/lessons.ts`）：新增 `lessonTagName(title)`（剔除空白与标签边界字符，限长 16 字）与 `lessonTag(title)`，空讲名回退 `学习`；`LearnLesson` 写卡改为 `#${lessonTag(lesson.title)}`，写入提示如实说明「会加上「#学习/讲名」标签；默认 7 天后进入每日回顾候选」。标签仍以 `学习` 开头，可被现有标签树与标签筛选识别。
4. **下一讲推荐参考最近体检弱项**：`suggestLesson(read, practiced, weakLessonIds = [])` 的优先序为：弱项中未读 → 第一讲未读 → 弱项中未练 → 第一讲未练 → 回到第一讲；非法 id 忽略。`LearnHome` 传入 `lastCheck.recommended.map(r => r.lessonId)`。

## 兼容性与回滚

- 均为客户端纯函数与展示改动，不涉及同步协议、数据库 schema、Worker、D1/R2。
- 旧调用签名全部保留（新增参数均可选）；回滚只需还原对应函数与视图。
- 学习写卡标签从 `#学习` 变为 `#学习/<讲名>` 属于用户可见行为变化：旧卡片不受影响，新卡片带讲次；标签树里 `学习` 仍是父级。
- 本地向量缓存沿用 `related.ts` 的 `cachedEmbed`，无新增依赖。

## 验收

- `weekly.test.ts`：最近 3 周回顾过的笔记让位给未回顾的；缺省 `reviewed` 保持旧选卡；`buildWeeklyReview` 透传。
- `bridge.test.ts`：无关键词命中但主题相近的笔记入选（`matched = []`、`similarity ≥ 0.12`），无关面馆笔记被排除，仅命中高频关键词的笔记靠后；不传画像时仅关键词。
- `lessons.test.ts`：`lessonTag` 清洗边界字符与限长、空讲名回退；`suggestLesson` 弱项优先与非法 id 忽略。
- `pnpm verify` 全绿；组件无硬编码中文（`copyBoundary`）。