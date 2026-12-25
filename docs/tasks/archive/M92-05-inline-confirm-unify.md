# M92-05 · 内联确认统一：一处状态机与一处确认条

何时读我：改 `apps/web/src/hooks/useInlineConfirm.ts`、`SettingsInlineConfirm` 或任何「点击 → 行内二次确认」交互时。

## 背景与痛点
- `useInlineConfirm` 已提供待确认项 + 取消回焦（用于账号安全），但同步设备撤销、设置·去重、回收站文档仍在各自手写 `confirmId` / `confirming` 状态与手动 `setTimeout` 回焦。
- `SyncDevicesPanel` 手写了一份与 `SettingsInlineConfirm` 几乎相同的 `.settings-revoke` 确认条（文案 + 危险按钮 + 取消 + 忙碌态 + Esc）。
- 同一交互分散 4 处，Esc 行为、忙碌禁用、取消后焦点归还容易不一致。

## 目标
1. `useInlineConfirm` 抽出纯状态转移 `nextConfirmId(current, action)`（request / cancel / close，cancel 仅命中当前确认项才退出）并补充单测；hook 内部复用之，对外返回不变。
2. `SyncDevicesPanel` 改用 `useInlineConfirm` 管理 `confirmId` 并用 `SettingsInlineConfirm` 替换手写确认条，去掉 `SettingsRow` 的 row 级 Esc 回调与 `IconSync`/`COPY` 的重复拼装。
3. `SettingsDedupe` 改用 `useInlineConfirm`（`'dedupe'` 单项确认）替换 `confirming` 布尔与 `setTimeout` 手动回焦；`TrashDocs` 改用 `useInlineConfirm` 管理行确认、删除确认按钮取消后回焦原「彻底删除」按钮（确认条内的取消按钮保持首焦点）。

## 非目标
不改 `SettingsInlineConfirm` 的 DOM 与样式；不改 `DocsOverview` / `DocsKbCard` / `DocsTree` 的卡片级 `alertdialog` 确认（保留独立版式与 E2E 断言）；不改 `MemoCard` / `TrashView` 的 `.trash-confirm` 条；不新增依赖。

## 验收标准（可测）
- [x] 新增 `hooks/useInlineConfirm.test.ts`：request 进入/切换、cancel 命中才退出、cancel 不命中保留当前项、close 任意状态退出
- [x] `SyncDevicesPanel` 不再手写 `.settings-revoke` 确认条与 `onKeyDown` Esc 处理，改用 `SettingsInlineConfirm` + `useInlineConfirm`
- [x] `SettingsDedupe` 不再有 `confirming` 布尔状态与 `setTimeout` 回焦；`TrashDocs` 不再用局部 `confirm` 状态
- [x] 既有测试不改并全绿；`pnpm check`、`pnpm verify` 通过
- [x] 定向 E2E：`settings-platform`、`settings-dedupe`、`docs-tree`、`docs-overview`、`account-security` 通过

## 涉及文件（预期）
- 修改：`apps/web/src/hooks/useInlineConfirm.ts`、`components/SyncDevicesPanel.tsx`、`components/SettingsDedupe.tsx`、`components/docs/TrashDocs.tsx`
- 新增：`apps/web/src/hooks/useInlineConfirm.test.ts`
- 文档：`docs/tasks/M92-05-inline-confirm-unify.md`、`docs/tasks/README.md`

## 规模 / 风险
约 7 文件 / 既有文件净减少约 45 行；风险：取消后焦点归还与 Esc 行为必须和既有 a11y 断言一致（取消/确认按钮 autoFocus、Esc 关闭）。

## 验收证据
- 先红：`pnpm --filter @note/web exec vitest run src/hooks/useInlineConfirm.test.ts` 失败（`nextConfirmId` 未导出）→ 绿：3 用例通过
- 样板复核：`SyncDevicesPanel` 已无 `.settings-revoke` / row 级 `onKeyDown`（改走 `SettingsInlineConfirm`）；`SettingsDedupe` 已无 `confirming` 状态与 `setTimeout` 回焦；`TrashDocs` 已无局部 `useState`/`setConfirm`
- 质量门：`pnpm check`（12 tasks successful，0 warnings/0 errors）；`pnpm verify` → VERIFY_OK（17.2s）
- 定向 E2E：`pnpm test:e2e settings-platform settings-dedupe docs-tree docs-overview account-security` 18 passed（去重确认 Esc 只取消行内确认、回收站文档行内确认取消按钮首焦点、知识库卡片内联确认、账号安全）
- 既有测试文件 0 改动；设备撤销无独立 E2E，依赖复用的 `SettingsInlineConfirm` + `useInlineConfirm`（已由 settings-dedupe / account-security 覆盖）

## 实际改动与偏差


`useInlineConfirm` 抽出纯状态转移 `nextConfirmId`（含 3 用例单测），hook 返回结构不变；`SyncDevicesPanel` 用 `useInlineConfirm` + `SettingsInlineConfirm` 替换手写确认条与 row 级 Esc；`SettingsDedupe` 用 `useInlineConfirm('dedupe')` 替换布尔状态与 `setTimeout` 回焦；`TrashDocs` 用 `useInlineConfirm` 管理行确认并在取消后回焦原「彻底删除」按钮（确认条内取消按钮仍为首焦点）。
偏差：取消确认改为回焦触发按钮（与账号安全一致，原 TrashDocs 取消后焦点落回 body）。
useInlineConfirm 抽出纯状态转移 nextConfirmId；同步设备撤销改用 SettingsInlineConfirm，去重与回收站文档确认共用 useInlineConfirm 并统一取消回焦。
