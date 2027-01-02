# M194-01 · 修复随机漫步 E2E 对卡片时间格式的过时断言

档位：M
何时读我：`e2e/walk.spec.ts` 的「页头不再有标签范围下拉…」用例在 `stageText.slice(0, 10)` 处失败时。上游：M192-01 卡片时间全端精简后暴露的既有失败；依赖：无。

> 状态：已完成（2027-01-02 修复并移出白名单）。

## 目标
让 `e2e/walk.spec.ts` 刷新续走断言依赖卡片正文而非时间文案：M192-01 把桌面卡片时间由完整日期精简为 `HH:mm` 后，原 `stageText.slice(0, 10)` 会跨过 `innerText` 换行，与 `toContainText` 的 `textContent` 比较不一致。

## 非目标
不改产品行为与时间格式；不放宽整条用例；不删除断言。

## 验收标准（可测）
- [x] 改为断言刷新后 `.walk-stage .memo-item` 仍包含当前步骤笔记正文 / `data-note-id`，与时间格式无关
- [x] `e2e/walk.spec.ts` 全量通过；从 `e2e/known-fails.json` 移除本卡条目
- [x] `pnpm verify:full` 全绿

## 涉及文件
`e2e/walk.spec.ts`、`e2e/known-fails.json`

## 规模 / 风险
约 2 文件 / 10 行；风险：修改测试断言需 A2 批准。

## 实际改动与偏差


- 刷新前抓 `.walk-stage .memo-item` 的 `data-note-id`，刷新后断言同 id 卡片存在并含正文「重复的力量」；不再对 `innerText` 切片。
- `e2e/known-fails.json` 仅移除 M194-01 条目（M191-01 保留）。
- 证据：walk.spec.ts chromium 3 passed；`pnpm verify:full` 见门禁记录。
随机漫步 E2E 刷新续走断言改用卡片 note id + 正文，移出 known-fails 白名单
