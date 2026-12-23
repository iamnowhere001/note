# M61-01 · 同步设置去技术化：note 账号主路径与折叠式账号安全

何时读我：改 `SettingsSync*`、`AccountSecurityPanel` / `PasskeysPanel` 或同步页文案时。上游：`docs/design/sync-friendliness-plan.md` §5、§10。

## 目标
把同步设置页从「服务器 / Worker / D1 / 配对链接」的技术配置面改成普通用户可理解的「登录 note 账号 → 自动同步」：未登录首屏只露邮箱+密码，需要初始化时才出现「创建 note 账号」；已登录首屏只露账号卡、添加设备、备份提醒与设备/备份面板；连接信息、部署与用量收进折叠区。账号与安全默认只显示标题与入口，修改密码、通行密钥（自动命名）、连接令牌、删除账号按需展开。

## 非目标
不做托管账号服务（仍为 BYOC 自建服务上的 note 账号）；不改协议、后端与数据库；不新增运行时依赖。

## 验收标准（可测）
- [x] 未登录：开启云同步后直接显示「登录 note 账号」表单（邮箱 / 密码 / 登录并同步），页面不出现 Worker / D1 / Cloudflare / 空间等字样；需要初始化时才出现「创建 note 账号」，部署口令与连接设置可折叠展开
- [x] 已登录：首屏为账号卡（立即同步 / 账号与安全 / 退出登录）、添加新设备（生成一次性链接）、备份提醒、登录的设备、云端备份；「连接信息与用量」折叠（服务地址、空间用量、复制地址/存连接文件）
- [x] 账号与安全：修改密码默认折叠（点开才出现双输入与实时校验）、通行密钥点一下即添加并自动命名（这台设备 / 这台设备 N）、连接令牌折叠且展开才请求、删除账号行内二次确认
- [x] 文案全部来自 `syncCopy.ts` / `settingsCopy.ts` / `accountSecurityCopy.ts`，无组件内中文；`settingsCopy.ts` 行数不增（同步段迁出至 `syncCopy.ts`）
- [x] 单测与 `pnpm check`、`node scripts/verify/guards.mjs` 通过；`e2e/sync-simplify.spec.ts`（3 例）与 `e2e/account-security.spec.ts`（7 例）通过；`e2e/visual.spec.ts` 通过
- [x] 截图目检：未登录、已登录、账号安全展开、连接信息展开、390px 移动端
- [x] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/src/components/{SettingsSyncConnect,SettingsSyncConnected,AccountSecurityPanel,PasskeysPanel,SyncSpaceRow}.tsx`、`views/SettingsView.tsx`、`design/{copy,settingsCopy,syncCopy,accountSecurityCopy}.ts`、`styles/settings.css`、`e2e/{sync-simplify,account-security}.spec.ts`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：折叠交互改变既有 E2E 选择器（已同步更新 `account-security.spec.ts`）；视觉快照若涉及未登录同步页需确认。

## 实际改动与偏差

完成：同步设置页去技术化（未登录直给 note 账号表单、已登录账号卡 + 添加设备优先、连接信息与用量折叠）；账号与安全改折叠式（修改密码点开才露表单、通行密钥自动命名、连接令牌展开才请求、删除账号行内确认）；同步文案迁至 `syncCopy.ts` 的 `SYNC_SETTINGS_COPY` 以守 `settingsCopy.ts` 行数棘轮；空间用量行拆为 `SyncSpaceRow.tsx`。
验证：pnpm verify 全绿；pnpm check、guards 通过；sync-simplify（3）+ account-security（7）+ visual（3）通过；五张状态截图目检通过。
偏差：参考的豆包线程链接 404 无法读取，方案依据用户截图与仓库现状推断；未做托管账号后端。
