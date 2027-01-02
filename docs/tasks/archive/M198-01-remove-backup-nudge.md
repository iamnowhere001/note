# M198-01 · 移除同步页重复的「备一份恢复文件」提示

档位：M
何时读我：改设置 › 同步已登录页的云端备份卡片或备份入口时。上游：M80-01（同步设置页布局重排）；依赖：无。

## 目标
设置 › 同步已登录页云端备份卡底部的「备一份恢复文件（可选）」整块提示与「备份与迁移 › 导出全部数据」重复（同一个 `exportData` 回调、同一份说明），删除该块、按钮与相关样式 / 文案，保留「备份与迁移」作为唯一离线导出入口。

## 非目标
不改云端备份、手动备份、导出 / 导入逻辑与备份与迁移页；不改协议 / 数据 / 同步状态机；不保留脚注互指。

## 视觉目标（U2）
- 问题 + 改动前后对照：同步 › 云端备份卡只保留「云端备份」一行（状态、日期 chips、立即备份），底部不再出现带盾牌图标的恢复文件行；分组高度随之收紧，其余分组位置不变。

## 验收标准（可测）
- [x] 已登录同步设置页不出现「备一份恢复文件（可选）」「导出备份…」「不用了」，云端备份卡仍有「立即备份」与备份日期
- [x] `settings-recovery` 样式与 `nudge*` 文案键已移除，`SettingsSyncConnected` / `SyncBackupPanel` 无 `recovery` 相关代码与 `IconShield` 引用
- [x] E2E `e2e/sync-simplify.spec.ts` 断言恢复文件提示不存在且通过
- [x] 设置页截图（desktop-light / mobile-light）与 `pnpm ui:audit` 无回归
- [x] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/components/settings/SettingsSyncConnected.tsx`、`SyncBackupPanel.tsx`、`apps/web/src/design/settingsCopy.ts`、`apps/web/src/styles/settings/sync.css`、`apps/web/src/styles/settings/shortcuts.css`、`e2e/sync-simplify.spec.ts`

## 规模 / 风险
约 6 文件 / ~120 行（净删）；风险低：仅删除重复入口，导出能力仍由备份与迁移提供。

## 验收证据
- 验收 1–2：`grep -rn "settings-recovery|nudgeTitle|backupNudge"` 仅剩任务卡与本卡 E2E 负向断言；`pnpm check`（typecheck + 单测 + oxlint）通过。
- 验收 3：更新 `e2e/sync-simplify.spec.ts` 已登录用例为「立即备份可见 + 恢复文件提示 / 导出备份… 按钮 / `.settings-recovery` 计数 0」；隔离运行同路由桩用例 2 passed（见偏差：原 spec 在 195 行既有失败先于本断言）。
- 验收 4：`.screenshots/m198/sync-desktop-light.png`（1440×900 浅）、`sync-mobile-light.png`（390×844 浅）；`pnpm ui:audit settings` → 1440×900 / 390×844 均通过（仅既有命中区提示 7 个）。
- 验收 5：`pnpm verify` → `VERIFY_OK`（13.5s，全部步骤绿）。

## 截图证据
- `sync-desktop-light.png`（1440×900 浅）：云端备份分组只剩「自动备份 / 最近备份 2026-12-31 · 共 2 份 + 日期 chips / 立即备份」，卡底无盾牌图标行；与上下分组间距一致，无横向溢出。
- `sync-mobile-light.png`（390×844 浅）：备份卡单行状态与「立即备份」按钮完整可见，无换行错位与溢出。

## 实际改动与偏差


- 删除 `settings-recovery` 块、`nudgeHidden/nudgeError/exportNudgeBackup/dismissNudge`、`SyncBackupPanel.recovery` 入参、`nudge*` 四条文案、`sync.css` / `shortcuts.css` 对应样式；E2E 改为负向断言。
- 验证：`verify:guards`、`verify:ux`、`check`、`verify`、`ui:audit settings` 通过；`shortcuts.css` 为存量未格式化文件（HEAD 即未过 Prettier），本次未整文件重排。
- 偏差：`e2e/sync-simplify.spec.ts` 已登录用例在 195 行因工作区未提交的 M197-01 改动（账号行已无「账号与安全」按钮）提前失败，属既有失败，非本卡引入；本卡新增断言已用同桩隔离用例实跑通过。
删除同步已登录页云端备份卡底部的「备一份恢复文件（可选）」整块提示、nudge 文案/样式与 SyncBackupPanel.recovery 入参，E2E 改为负向断言；离线导出保留在「导入导出」一处。
