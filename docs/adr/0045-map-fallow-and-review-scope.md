# 0045 · 地图荒高地标记与「把这片当今天的回顾范围」（R7 收尾）

- 日期：2026-12-24
- 状态：已采纳
复审：2027-04（触发：季度规则审计或相关决策调整）
- 上游：`docs/design/recall-loop-review.md` §5 R7；承接 ADR-0041/0044；任务卡 `M62-07`

## 背景

时间窗与最近足迹已让地图能看「什么时候」和「走过哪里」，但俯瞰时看不出哪片高地已经荒了（近 30 天无新笔记），也不能从地图把注意力直接收回今天的每日回顾——地图仍然只是看，不是回看回路的入口。

## 决策

1. **荒高地标记**：判定沿用建图口径 `region.recentCount === 0`（最近 30 天无新增）。总览高地一览行在原本显示 `+N` 的位置改显「荒高地」小签（`title` 给出「近 30 天没有新笔记」）；详情面板事实行追加「荒高地」徽标，并加一句中性说明 `mapFallowNote`（安静/适合重新翻开，不用损失框架）。
2. **设为今天的回顾范围**：仅标签高地（`kind === 'tag'` 且有 `tagKey`/`tagName`）在详情操作区新增「把这片当今天的回顾范围」按钮，点击调用 `onScope(tagKey, tagName)` → `withScopeTag(readReviewPrefs(), tagKey)` + `writeReviewPrefs(...)`；只写本机回顾偏好（`scopeTag` 用标签 key，与设置页下拉、`filterReviewScope` 口径一致），不联网、不改同步 settings。按钮就地变为「已是今天的回顾范围」并显示一行 `role="status"` 确认（说明可在设置 › 回顾改回）；不弹保存成功 Toast（E9）。
3. **组件拆分**：`MapDetail.tsx`（存量基线 494 行）接近上限，先把选中态 `RegionPanel` 整体拆到 `components/map/MapRegionPanel.tsx`（162 行），`MapDetail.tsx` 降至 358 行后再加新逻辑；Props 新增可选 `onScope` / `scopeNotice`，其余调用方不变。
4. 文案全部进 `design/mapCopy.ts`：`mapRegionFallow` / `mapRegionFallowHint` / `mapFallowNote` / `mapScopeReview` / `mapScopeReviewDone` / `mapScopeNote(tagName)`；样式 `.map-region-fallow` / `.map-fallow-badge` / `.map-fallow-note` / `.map-scope-note` 只用 `--line`、`--ink-muted` 等既有 token，进 `styles/map.css`。

## 兼容性与回滚

- 纯客户端、本机偏好；清回全部范围仍走设置页（`scopeTag: ''`）。`withScopeTag` 对空串/空白/`null` 统一归一为 `null`，其余偏好原样保留。
- 回滚：移除详情操作区按钮与列表荒高地小签即可；已写入的 `scopeTag` 可在设置里改回。

## 验收

- `reviewPrefs.test.ts`：`withScopeTag` 去空白、空值清回全部、其余偏好不变。
- `pnpm verify` 全绿（VERIFY_OK），`MapDetail.tsx` 行数低于存量基线，新组件 ≤ 400 行。
- 纯样式/交互卡按 AGENTS 允许先实现后补测试；本轮未加 jsdom 组件测试。

## 尚未完成（第 3 波）

- R8 问句台账（先写 ADR；关掉大模型总开关后不读不显示任何模型问句、只存本机）。
- R10 可选语义联想（单独 ADR，重看 v3.0 §3.15；只发本地候选池有限摘要、模型只返候选池 id + ≤20 字理由、写本机缓存标来源、关总开关零请求）。
