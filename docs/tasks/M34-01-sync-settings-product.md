# M34-01 · 同步设置页产品化（云同步开关默认关、BYOC-only 布局）

何时读我：改 `SettingsSync*` / `useSync` 的同步开关与连接页时。上游：`docs/design/sync-friendliness-plan.md` §5.1–5.3；依赖：M35-01、M36-01。

## 目标
把「同步与设备」从技术设置页改为 BYOC-only 产品页：顶部云同步开关（Beta，默认关闭且关闭时零网络请求），关闭显示「数据只保存在这台设备」；开启后未连接展示 Deploy 主推 + 一次性配对链接 + 服务器地址登录/初始化，已连接展示服务器卡片（Worker · D1 · 区域、状态 pill、重新检测）、空间用量条、添加设备、同步内容、登录设备数与导出/断开。不出现托管账号页签。

## 非目标
不做托管同步服务；不改协议/后端；不新增运行时依赖。

## 验收标准（可测）
- [x] `useSync` 新增 `syncEnabled`（localStorage `note.syncEnabled`，默认 `false`）与 `sessionChecked`；关闭时不调用 `fetchMe`、不轮询、不备份（零网络请求），断开/注销后开关自动置 false
- [x] `SettingsSync` 开关卡片（`role=switch`，Beta pill）；关闭态「数据只保存在这台设备」；开启未登录显示 `ConnectSync`
- [x] `ConnectSync`：桌面无地址时显示 Deploy 主推与 `CloudflareDeploy`；配对链接输入；服务器地址测试（`/api/v1/health` 协议校验）后按 `needsSetup` 显示初始化（可选初始化口令）或登录/Passkey
- [x] `ConnectedSync`：服务器卡片 host + `Worker · D1 · 区域` + 状态 pill + 重新检测 + 复制地址/存连接文件；空间 `已用 X / 5 GB` + 进度条；添加设备生成一次性链接并显示有效期；同步内容行；`登录的设备 N 台`；导出数据、修改密码（跳到账号与安全）、断开连接
- [x] 文案全部来自 `copy.ts` / `settingsCopy.ts`（新增 `pairRemainingLabel` / `serverStackLabel` / `spaceUsedLabel` / `syncDevicesGroupLabel`），旧 60 分钟 setup 文案键清理
- [x] Web 单测（348 例）与 `pnpm --filter @note/web exec tsc --noEmit` 通过，`pnpm verify` 全绿
- [ ] 真机截图目检浅色/深色/移动端（本机 headless 未纳入 verify）

## 涉及文件（预期）
`apps/web/src/hooks/useSync.ts`、`components/SettingsSync.tsx`、`SettingsSyncConnect.tsx`、`SettingsSyncConnected.tsx`、`SyncDevicesPanel.tsx`、`views/SettingsView.tsx`、`app/settingsActions.ts`、`App.tsx`、`types.ts`、`design/settingsCopy.ts`、`design/copy.ts`、`api/api.ts`、`hooks/useServerHealth.ts`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：`settingsCopy.test.ts` 快照与 `copy.test.ts` 必填 key 需要同步；首屏预算影响小（设置页样式按需加载）。

## 实际改动与偏差

完成：同步设置页 BYOC-only 产品化：云同步开关（Beta、localStorage 默认关，关闭时零网络请求）、关闭态「数据只保存在这台设备」；未连接页 Deploy 主推/配对链接/地址测试+登录或初始化；已连接页服务器卡片（Worker · D1 · 区域、状态 pill、重新检测、复制地址/存文件）、空间用量条、添加设备一次性链接、同步内容、登录设备数、导出/修改密码/断开。偏差：api.ts 拆出 http.ts/accountApi.ts、settingsCopy 拆出 settingsSyncCopy.ts/formatBytes.ts 守 600 行；移除 hash-wasm/authParams/setupApi/setupLink 旧流程与 60 分钟 setup 文案键；首屏 JS 179.6/200KB、CSS 14.6/15KB。验证：web 单测 348 例 + typecheck 通过；pnpm verify 全绿；真机截图目检待补。
