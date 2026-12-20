# M7-02 · 回顾节律（久未回顾加权 · 轻度间隔）
何时读我：实现/评审此卡时。上游：ROADMAP §6 M7、v3.0 §3.6；依赖：M3-01（ADR-0009）。

## 目标
在每日回顾的确定性选卡上叠加「久未回顾加权」与「轻度间隔」：距上次回顾（未回顾过则距创建）越久权重越高；
刚回顾过的卡片在间隔天数内先让位、候选不足时再补位。仍按日可复现（同一设备、同一天、同一份已回顾记录得到同一组），
仍支持「换一批」；不引入连续天数/逾期等焦虑指标。

## 非目标
- 不做跨设备同步的回顾历史（沿用 ADR-0009：回顾偏好/盐值/已回顾记录都存设备本地）。
- 不做间隔重复评分（SM-2/Anki 类）与提醒升级，不改提醒逻辑。
- 不改默认「最短卡片年龄」过滤与范围标签。

## 验收标准（可测）
- [ ] core：`selectRhythmicReview` 同输入多次一致且与候选顺序无关；`weight=0` 时与 `selectDailyReview` 结果完全一致
- [ ] core：间隔内的卡片不进入首选，候选不足时按「上次回顾更早」优先补位；换一批（salt+1）结果变化
- [ ] core：当天记录的回顾日期不参与当天选卡（保证同日复现），只认严格早于今天的回顾日期
- [ ] web：`recordReviewed` 按日期去重、每张最多保留最近 8 个日期、坏数据回退为空；`prefs.rhythm=false` 时走 M6 原算法
- [ ] 设置 → 回顾新增「回顾节律」开关，关掉后行为与 M6 完全一致
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`packages/core/src/review.ts`(+test)、`apps/web/src/domain/review/reviewPrefs.ts`(+test)、`apps/web/src/domain/review/reviewRhythm.ts`(+test)、
`apps/web/src/views/ReviewView.tsx`、`apps/web/src/components/SettingsReview.tsx`、`apps/web/src/design/copy.ts`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：选卡算法改动影响既有快照测试——保留 `selectDailyReview` 原函数不动，节律作为叠加层。

## 实际改动与偏差

完成：core 新增 selectRhythmicReview（久未回顾加权 + 轻度间隔，weight=0 时与 M6 原选卡完全一致）；Web 记录已回顾日期（设备本地，每张最多 8 个日期）并在设置→回顾加「回顾节律」开关，关闭后直接走 selectDailyReview。
测试：core review.test.ts 新增 7 例、web 新增 reviewRhythm.test.ts 6 例、reviewPrefs.test.ts 同步扩展；pnpm verify 全绿（首屏 JS 163.5KB / CSS 13.6KB）。
偏差：ReviewPrefs 新增 rhythm 字段（默认 true），既有偏好测试期望同步更新；回顾记录不跨设备同步（沿用 ADR-0009）。
