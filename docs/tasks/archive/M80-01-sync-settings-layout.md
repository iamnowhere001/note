# M80-01 · 同步设置页布局重排（更紧凑 / 逻辑更顺）

档位：M

何时读我：改设置弹窗「同步」分类（`SettingsSync*` / `SyncDevicesPanel` / `SyncBackupPanel` 与 `styles/settings.css` 同步段）的信息架构或版式时。

## 背景与痛点
- 已登录页在 758px 视口下滚动高度 1712px：云同步分组标题与行标题同名重复，公测说明单独悬浮在分组间。
- 「添加新设备」单独成组，「备一份恢复文件」大卡夹在添加设备与设备列表之间（备份提示却排在设备前），逻辑断裂。
- 设备行把「最近活跃」拆到第二行；云端备份日期 chips 独占带分隔线的底栏；账号与安全章节留白偏大。
- 未登录页登录说明悬浮在卡片外；移动端吸顶标题栏压住首组内容 2px。

## 目标
1. 已登录信息顺序：云同步总开关 → 账号 → 设备（分组头「添加新设备」+ 设备列表）→ 云端备份（云备份 + 恢复文件提示同卡）→ 连接信息与用量 → 账号与安全。
2. 云同步公测说明、登录说明收进卡片底部（`SettingsGroup note`），不再单独悬浮。
3. 设备行单行展示名称 / 平台 / 最近活跃；配对链接在设备卡顶部展开。
4. 同步页专用节奏（分组 20px / 移动 16px）与更紧凑章节；修移动端吸顶标题压住正文。

## 非目标
不改协议 / 数据 / 同步状态机 / 账号安全操作语义；不改其它设置分类版式；不新增依赖。

## 验收标准（可测）
- [x] 「同步」页已登录分组顺序为 账号 → 设备 → 云端备份 → 账号与安全；恢复文件提示位于云端备份卡内，不再有独立 `.settings-nudge`
- [x] 「添加新设备」在设备分组头，点击后在设备列表上方展开配对链接与复制按钮（E2E `sync-simplify.spec.ts`）
- [x] 页内导航（同步概览 / 设备 / 云端备份 / 账号与安全）跳转与高亮保持有效（E2E `account-security.spec.ts`）
- [x] 未登录 / 关闭云同步 / 已登录各态文案不回归；桌面 + 移动、浅色 + 深色截图无溢出、无遮挡
- [x] `pnpm check`、`pnpm verify`、相关 E2E 与守卫通过

## 涉及文件
- `apps/web/src/components/SettingsPrimitives.tsx`（`SettingsGroup` 新增 `note`）
- `apps/web/src/components/SettingsSync.tsx`、`SettingsSyncConnected.tsx`、`SettingsSyncConnect.tsx`
- `apps/web/src/components/SyncDevicesPanel.tsx`、`SyncBackupPanel.tsx`
- `apps/web/src/design/settingsSyncViewCopy.ts`、`apps/web/src/views/SettingsView.tsx`
- `apps/web/src/styles/settings.css`
- `e2e/sync-simplify.spec.ts`

## 验收证据
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts sync-simplify.spec.ts account-security.spec.ts`（7 passed，0 errors）。
- 视口截图：1440×900 浅/深（已登录、未登录、关闭云同步、配对链接展开）、390×844 浅色（已登录含配对、未登录）；已登录页滚动高度 1712 → 1286（-425px），移动端 1768 → 1491；无横向溢出。
- 无障碍：已登录同步页 Axe serious / critical = 0（临时脚本扫描）；`account-security.spec.ts` 内置 Axe 用例通过。
- 命令：`pnpm check`、`pnpm verify:guards`、`pnpm verify` 全部通过。

## 实际改动与偏差


- 已登录页重排为 云同步 → 账号 → 设备（分组头添加新设备 + 单行设备行）→ 云端备份（含恢复文件行）→ 连接信息与用量 → 账号与安全；云同步公测说明与登录说明改为卡片底部 `note`。
- 同步页分组间距 28 → 20px（移动 16px），缩紧章节与设备行；修移动端吸顶标题栏压住正文 2px，并给页内导航加跳转锁避免平滑滚动后高亮被滚动监听改回。
- 验证：见「验收证据」；偏差：无。
同步设置页重排为 云同步 → 账号 → 设备 → 云端备份 → 连接信息 → 账号与安全；补移动端标题栏遮挡与页内导航高亮锁。
