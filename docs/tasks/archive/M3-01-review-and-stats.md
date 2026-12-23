# M3-01 · 每日回顾、随机漫步、统计与提醒

何时读我：实现/评审 M3 回顾相关改动时。上游：v3.0 §3.6–3.8、§3.10、§3.11、§9.1；依赖：M1-05、M1-09、ADR-0009。

## 目标
把已有的回顾/随机/统计视图补齐为可交付状态：选卡算法对齐 §3.6（64 位哈希 + 本地盐按日持久化）、回顾偏好（范围标签/每日数量/最短年龄/提醒时间）在设置页可调并生效、到点与启动轻提示提醒、回顾卡片可定位原时间线、随机漫步最近 20 条持久化、文案与空态完整。

## 非目标
不做 AI/相关笔记/主题聚合；不做分享、点赞、连续天数；不做服务端推送；不做设置页快捷键修改（属 M3-02 记录的后续项）。

## 验收标准（可测）
- [x] `packages/core/src/review.test.ts`：同日同数据确定、与顺序无关、排除未满 `minAgeDays`、不足 N 返回全部、`salt` 变化重选、`userId` 不同结果不同、固定输入哈希快照。
- [x] `apps/web/src/domain/review/reviewPrefs.test.ts`：偏好读取容错/写回、盐按日读写与 +1、到期判断与当日去重。
- [x] ReviewView 使用偏好（范围/数量/年龄）、换一批按日持久化、底部「换一批」「范围设置」、每张卡片可跳 `#/note/:id`。
- [x] SettingsView 新增「回顾」区块（范围标签、每日数量 3/5/7、最短年龄 3/7/30 天、提醒时间与关闭）。
- [x] 提醒：运行时到点/启动后已过点且当日未提醒 → 桌面走 `show_notification`，Web 已授权走 `Notification`，否则轻提示带「去回顾」；当天只提醒一次。
- [x] 随机漫步最近 20 条展示 ID 跨视图保留。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`packages/core/src/review.ts`、`packages/core/src/review.test.ts`、`apps/web/src/domain/review/reviewPrefs.ts`、`apps/web/src/domain/review/reviewPrefs.test.ts`、`apps/web/src/views/ReviewView.tsx`、`apps/web/src/views/RandomView.tsx`、`apps/web/src/components/ReviewPrefsPanel.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/hooks/useReviewReminder.ts`、`apps/web/src/design/copy.ts`、`apps/web/src/App.tsx`、`docs/adr/0009-review-selection-and-local-prefs.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：`SettingsView.tsx` 已 334 行，新增区块必须拆组件避免超 400 行；提醒测试需注入时钟与存储避免依赖真实时间。

## 实际改动与偏差
- `packages/core/src/review.ts` 改为 64 位 FNV-1a（`noteId:userId:date`，盐值 >0 追加 `:salt`），`review.test.ts` 5 条用例（含固定哈希快照 `e0ab1f68ce7e2383`）；`merge.test.ts` 旧 opts 同步为 `userId/salt:number`。
- 新增 `reviewPrefs.ts` + 5 条单测（默认值/容错、写回、按日盐值、提醒到期与当日去重）；设置页新增 `ReviewPrefsPanel`（拆组件避免 `SettingsView.tsx` 超 400 行）；`ReviewView` 底部「换一批/范围设置」+ 卡片「在原时间线查看」；`RandomView` 最近 20 条存 `note.random.recent`。
- 提醒由 `useReviewReminder` 每 30s + 启动检查：桌面走 `show_notification`，Web 已授权走 `Notification`，否则带「去回顾」的轻提示；偏好/盐值/已提醒标记存 localStorage（设备本地，与 ADR-0009 一致）。
