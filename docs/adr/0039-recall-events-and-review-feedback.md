# ADR-0039 · 回看事件账本与每日回顾反馈（R1–R3）

状态：采纳（2026-12-24）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
[设计审查](../archive/recall-loop-review.md) 发现六个「看」的入口各自计算、各自把状态存在本机，彼此没有共同事实：每日回顾在卡片出现时就写「已看过」，节律优化的只是曝光；每周重读是纯哈希；漫步与学习不留痕；统计只量「写」。同时 v3.0 §3.6 仍承诺「各设备回顾组一致」，与默认开启的节律（输入是本机 `note.review.seen`）不一致；§3.8 写「不强调连续」，界面却有「连续记录就能续到 N 天」的损失框架文案。本次先落地第 1 波（口径对齐 + 事件账本 + 每日回顾反馈闭环），不动同步协议、数据库与统计页视图。

## 决策
- **回看事件账本（`apps/web/src/domain/recall/events.ts`）**：本机 `localStorage`（`note.recall.events`）记录最小事件 `{ type, date, at, noteId?, meta? }`，`type` 取 `review_seen | review_skip | review_reply | walk_done | map_start_walk | lesson_practice`；保留最近 2000 条，超出丢最旧；可整体清空；不进入同步 settings，不写服务器，不随备份导出。先接入 `review_seen / review_skip / review_reply / walk_done / lesson_practice`。
- **「已回顾」改为明确动作才记**：翻到卡片不再自动 `recordReviewed`；按「下一条 / 看完了」、或写下回应时，才对当前卡 `recordReviewed(date, [id])` 并记一条 `review_seen`，同时 `markReviewDone(date)`（托盘「今日已回顾」也只在这之后点亮）。「跳过这张」只记 `review_skip`，不计入已回顾，不影响节律。
- **回应闭环**：卡片提供「写一句回应」就地输入，提交后创建一条带 `@[摘要](note:id)` 提及的笔记（`buildReviewReply`），并记 `review_seen + review_reply`；完成页提供「为今天这批写一句」入口，记 `review_reply`（无 `noteId`）。
- **节律口径**：节律保持默认开启；v3.0 §3.6 改为如实描述「开启节律时回顾组设备本地、跨设备可能不同；关闭节律回到跨设备一致的纯哈希选卡」；`reviewPrefs` 设置说明已写明本机。
- **连续记录口径**：保留统计页的连续记录展示，但定位为「温和的现状展示，不惩罚中断、不推送、不排行」并回写 §3.8；`statsTodayBody` 不再用「续到 N 天」的损失框架，`statsStreakText` 改为陈述当前与最长，不再提示「还差 N 天 / 追平纪录」。
- **不改**：选卡算法（`core/review.ts`）、换一批、每周回顾、漫步步法、学习进度、统计计算、同步协议、数据库与 Worker。

## 备选与否决理由
- 直接把节律默认值改为关闭：回归了 M7-02 的用户可见能力，且与设置里「默认开启」的既有行为冲突；改为如实修订规格。
- 把「已看过」写进同步 settings 以求跨设备一致：需要新增可同步字段并改 Worker 校验与协议测试，超出本轮「不改协议」的约束；留待后续 ADR。
- 删掉连续记录卡：仍要改统计计算与多处文案/测试；先统一口径（只展示不惩罚）并去掉损失框架，更符合本轮「口径对齐」的目标。

## 兼容性与后果
- 旧的本机 `note.review.seen / done` 数据保留可读，无需迁移；升级后「已回顾」从下一次明确动作开始累计。
- 事件账本只增不减地占用本机存储（上限 2000 条，约百 KB 级），不产生网络请求。
- 组件层新增文案全部进 `design/copy.ts`（`reviewSkip`、`reviewReply*` 等）；单测同步更新统计文案断言。

## 验收与回滚
- `domain/recall/events.test.ts`：类型白名单、截断、清空、筛选与聚合。
- `domain/review/reviewSession.test.ts`：`buildReviewReply` 的提及格式、去标签摘要与空回复。
- `pnpm verify` 全绿（含 `verify:guards`、`verify:docs-facts` 与首屏预算）。
- 回滚：移除事件账本写入与回顾反馈交互，恢复 `ReviewView` 在卡片出现时记录已回顾即可；旧本机数据未受影响。