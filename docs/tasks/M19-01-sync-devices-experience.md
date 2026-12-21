# M19-01 · 同步与设备深度优化（操作体验 / UI 效果 / 性能体验）

何时读我：改设置「同步与设备」已连接面板、服务器健康检测、设备会话列表或云端备份展示时。上游：`docs/design/visual-system.md` §5.2、`docs/product/invariants.md` E2/E4/E5/E8/E9、`docs/tasks/M16-01-settings-deep-optimize.md`。

## 目标
把设置「同步与设备」从可用的行列表升级为即时反馈、动效克制、无多余请求的精致面板：连接信息一键复制并打开、服务器状态带延迟与缓存复核、设备会话当前置顶/最近活跃/行内二次确认撤销、云端备份展示历史、加载骨架与离线/失败态。

## 非目标
不改同步协议、状态机与数据模型（`packages/sync` 不动）；不新增运行时依赖；不改 `scripts/verify/*` 阈值；不新增设置项；不做服务端备份恢复（无对应接口）。

## 验收标准（可测）
- [x] 连接信息：复制地址按钮带图标与 1.6s 反馈（`aria-live`），URL 行提供新窗口打开；存成文件仍只含地址/邮箱/协议。
- [x] 服务器状态：显示状态点 + 版本/协议/延迟或失败说明，可手动重新检测；健康结果 60s 内存缓存即时显示，过期后后台复核，重开设置不闪空白。
- [x] 账号：同步中旋转图标与状态文案一致；待同步条数独立徽标；相对时间由每 30s 的局部时钟刷新，不整页重渲染。
- [x] 设备：活跃优先、当前设备置顶、撤销沉底（`deviceOrder.test.ts`）；展示最近活跃时间与平台中文名；行内二次确认撤销（替换 `window.confirm`），撤销中禁用，失败可重试；空/加载骨架/失败重试齐备。
- [x] 备份：最近备份文案与总份数（`settingsCopy.test.ts`）；展示最近 4 个备份日期；备份中按钮旋转禁用。
- [x] 备份提醒（可选）重做为带图标与主次按钮的强调卡；不用了后记住关闭。
- [x] 文案全部来自 `copy.ts` / `settingsCopy.ts`；颜色只用 tokens；`prefers-reduced-motion` 下动效收敛。
- [x] `pnpm verify` 全绿；headless 浅/深/移动端截图核对无溢出。

## 涉及文件（预期）
`apps/web/src/components/SettingsSyncConnected.tsx`、`SyncDevicesPanel.tsx`、`SyncBackupPanel.tsx`、`SettingsPrimitives.tsx`、`apps/web/src/hooks/{useNow,useServerHealth}.ts`、`apps/web/src/domain/prefs/deviceOrder.ts`、`apps/web/src/design/settingsCopy.ts`、`apps/web/src/styles/settings.css`、`apps/web/src/api/api.ts`、`apps/web/src/app/settingsActions.ts` 及对应单测。

## 估时 / 风险
≤ 1 个工作轮；风险：`settings.css` 为懒加载内联样式不占首屏预算，新增工具函数在 `settingsCopy.ts` 会进首屏 chunk，需留意 gzip（当前余量充足）。

## 实际改动与偏差


（收尾时由 `pnpm close-card` 追加）
完成：连接信息图标复制反馈+打开链接、服务器状态点/协议/延迟与 60s 缓存复核、账号局部时钟与待同步徽标、设备当前置顶/最近活跃/行内二次确认撤销/Esc 取消/骨架与失败重试、备份历史日期与总数、备份提醒卡重做、轻请求 8s 超时与设备列表失败不再静默吞空；新增 deviceOrder 纯函数与 settingsCopy 文案辅助单测。
偏差：服务器健康检测在 60s 缓存有效期内直接用缓存不再重复请求；api.ts 守住 600 行改用 AbortSignal.timeout 单行超时；设置样式为懒加载内联不占首屏 CSS 预算，首屏 JS 161.9/200KB。
验证：pnpm verify 全绿；headless mock 截图核对浅/深/移动端、确认态、Esc 保留设置、加载骨架与设备/健康失败态通过。
