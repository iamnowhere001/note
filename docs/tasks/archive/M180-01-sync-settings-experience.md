# M180-01 · 同步设置页体验优化：设备清单降噪、账号状态可读、文案去行话

档位：M
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：改设置 › 同步已登录页（账号卡 / 设备列表 / 云端备份 / 服务器状态）时。上游：`docs/design/visual-system.md` §5、`docs/design/ui-checklist.md`；依赖：M179-01。

## 目标

在不新增功能与卡片的前提下，重排已登录「设置 › 同步」的信息层级：页头副标题随登录态变化；账号卡以衬线邮箱 + 头像状态圆点让同步状态一眼可读、退出登录降权；设备行改为「名称与胶囊 / 平台与最近活跃」两层并对已含在设备名里的平台去重，移除动作降为文字按钮并改说人话；备份与连接信息去掉行话。

## 非目标

不改同步协议 / Worker / 引擎 / 本地库；不改未登录连接向导与账号安全表单；不新增卡片、入口、开关或后端字段；不改 tokens 色值与设置弹窗骨架。

## 视觉目标（U2 版式重排）

- 参考：现有「纸 · 墨 · 金」设置页（账号卡 + 设备列表现行版）与 Linear / Craft 账号设备页；抄 3 点：① 身份用衬线大字做本页报头，状态与元信息退到说明行；② 列表行两行结构（名称行 / 元信息行）对齐账号卡（邮箱 / 状态）；③ 低频破坏性操作（移除、退出登录）用文字按钮降权，仅「立即同步」保留墨色主行动。
- 版式草图：账号卡 = 头像（带状态点）+ 衬线邮箱 + 状态行 / 右侧 [立即同步 · 账号与安全 · 退出登录(文字)]；设备行 = 平台图标 +（名称 + 当前设备胶囊）上、平台与最近活跃下；右缘「移除」文字按钮。390 宽下账号操作自然换行、设备元信息独占第二行不溢出。

## 验收标准（可测，每条须能指向证据）

- [x] 已登录时页头副标题为已连接描述，未登录仍为登录引导
- [x] `deviceMetaLabel`：设备名已含平台含义（Mac 浏览器 / Mac 桌面端）不再重复平台；通用名（这台 Mac / 自定义）仍展示平台
- [x] 设备行两行结构、网页端地球 / 桌面端显示器图标、当前设备徽记强调；移除为文字按钮「移除」，确认 / 进行中 / 已移除文案同步更新
- [x] 账号卡邮箱衬线展示、头像带状态圆点（已同步 / 同步中 / 出错 / 未同步）；退出登录降为文字按钮
- [x] 备份与连接信息去行话：自动备份 / 最近备份 / 连接信息；`pnpm verify` 全绿
- [x] 截图（desktop-light / desktop-dark / mobile-light）自评 + `pnpm ui:audit` + 相关 E2E 通过

## 验收证据

- 单测：`settingsCopy.test.ts` 16 例全绿（新增 `移除设备确认文案…`、`设备行元信息…`、`同步页文案去行话…`，红→绿）；`pnpm check` 14 tasks 全绿 + oxlint 0 错；`pnpm verify` → `VERIFY_OK（13.5s）`；`pnpm verify:guards` OK；`pnpm verify:ux` 34 passed。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/sync-simplify.spec.ts` 5 passed（已登录用例新增断言副标题、设备元信息去重与「移除」按钮）；`pnpm test:e2e:affected` 102 passed / 1 failed，唯一失败为既有 `e2e/settings-smart.spec.ts:36` 左栏清单未含 M176-01 已并入的「回收站」，与本次改动无关。
- 机检：`pnpm ui:audit '#/settings/sync'` 桌面 1440×900 通过、移动 390×844 通过（提示命中区 <44px 8 个，既有基线）；以已登录 mock 态对 3 profile 复核：axe serious/critical 0、页面与设置面板横向溢出 0、reduced-motion 动画 0（移动端命中区 <44px 13 个为设置页既有控件密度）。
- 截图：`.screenshots/m180-01/` 7 张（desktop-light / desktop-dark / mobile-light 的 top + bottom，以及 desktop-light-confirm 当前设备移除确认）。

## 截图证据

- `desktop-light-top.png`：页头副标题「管理登录设备、云端备份与账号安全。」；账号邮箱为衬线 16px 报头，头像右下角状态点；右侧仅「立即同步」墨色主按钮，「账号与安全」描边，「退出登录」与设备行「移除」为文字按钮；设备行两行（名称+当前设备胶囊 / 最近活跃），网页端地球清晰、桌面端显示器，平台不再与设备名重复；`desktop-dark-top.png` 同层级成立。
- `mobile-light-top.png`（390×844）：账号三个操作一行放下（退出登录仍为文字）；设备行名称行与元信息行分行，不换行错位、不溢出；`mobile-light-bottom.png`：「连接信息」说明独占整行、按钮换到下一行，不再挤压成窄列。
- `desktop-light-confirm.png`：当前设备移除展开行内确认「移除当前设备「Mac 浏览器」会立即退出登录，之后需要重新登录。确定移除吗？」，确认移除（红描边）/ 取消（文字）层级清楚。
- 10 条自评：① 一屏唯一墨色主行动=立即同步；② 字阶页题/衬线邮箱/正文说明三层，不叠加三重区分；③ 卡片间距沿用 is-sync 20px，4 个设备行等高对齐；④ 按钮/移除/刷新均有复用自设计系统的 hover / focus-visible / disabled，开关保留 `aria-checked`，状态点 `aria-hidden` 且由文字兜底；⑤ 加载骨架/失败重试/空态/登录失效警示沿用既有实现（本次未改，未逐态截图）；⑥ 无原生控件；⑦ 图标走 16/14/12 阶梯，网页端地球、桌面端显示器；⑧ 卡片圆角/描边/阴影未改、与其它设置分组一致；⑨ 390 宽账号操作与连接信息不挤压、不溢出（实测 overflow=0）；⑩ 去掉「Mac 桌面端 · 桌面端」「Mac 浏览器 · 网页端」重复平台与「逻辑备份 / 保存服务器地址」行话，页头副标题不再与卡片说明重复。

## 涉及文件

`apps/web/src/components/settings/{SettingsSyncConnected,SyncDevicesPanel,SyncBackupPanel}.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/styles/settings/sync.css`、`apps/web/src/design/{copy,settingsCopy,settingsCopy.test}.ts`、`e2e/sync-simplify.spec.ts`、`docs/design/visual-system.md`。

## 规模 / 风险

约 10 文件 / 约 150 行。风险：设备行结构改动影响移动端换行（已 390 截图 + overflow 实测）；文案改名需核对测试与文档引用（无协议 / 数据层影响）。

## 实际改动与偏差

实际：账号卡邮箱转衬线报头，头像右下角状态点（error/syncing/pending/ok/idle），退出登录降为文字按钮；设备行改为名称+胶囊 / 平台与最近活跃两行，网页端地球、桌面端显示器图标，deviceMetaLabel 去除重复平台，移除改为文字按钮并同步确认/进行中/已移除文案；已登录页头副标题改为页面概述；备份与连接信息文案去行话；连接信息行加 stack 适配移动端。偏差：test:e2e:affected 唯一失败为既有 settings-smart.spec.ts:36 左栏清单未含已并入的「回收站」（M176-01），与本次无关且按红线不改无关测试；M 档未跑 verify:full 全量 E2E，以受影响 E2E + verify 取证。
