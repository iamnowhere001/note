# M80-02 · 同步设置「服务器状态」直接展示（去掉连接信息与用量折叠）

档位：M

何时读我：改设置弹窗「同步」分类已登录页的服务器状态区块或同步页折叠结构时。

## 背景与痛点
- 已登录同步页把「服务器状态」（服务器地址 / 状态 / 版本与延迟 / 已用空间 / 复制地址与存连接文件）收在默认折叠的「连接信息与用量」里。
- 折叠标题与内容分组标题各说一套，用户需要多点一次才能看到服务器状态，和上一轮压紧后的直给版式不一致。

## 目标
1. 去掉已登录同步页的 `<details>`「连接信息与用量」折叠，直接显示「服务器状态」分组卡。
2. 分组内保持原内容与顺序：服务器主机 + 状态/重新检测 → 已用空间 → 连接信息（复制地址 / 存成文件）。
3. 未登录 / 未初始化页的「连接设置」「部署口令」折叠保持不变。

## 非目标
不改协议 / 数据 / 同步状态机 / 账号安全语义；不改其它设置分类；不新增依赖。

## 验收标准（可测）
- [x] 已登录同步页不再有「连接信息与用量」折叠；「服务器状态」标题、`Worker · D1` 与「已用空间」默认可见（E2E `sync-simplify.spec.ts`）
- [x] 服务器状态卡位于云端备份之后、账号与安全之前；页内导航高亮与跳转不回归（E2E `account-security.spec.ts`）
- [x] 桌面 + 移动、浅色 + 深色无溢出、无遮挡
- [x] `pnpm check`、`pnpm verify` 通过

## 涉及文件
- `apps/web/src/components/SettingsSyncConnected.tsx`（去掉 details 包裹，直接渲染 `SettingsGroup`）
- `apps/web/src/design/syncCopy.ts`（删除不再使用的 `syncAdvancedSummary`）
- `apps/web/src/styles/settings.css`（更新 `.settings-advanced` 注释）
- `e2e/sync-simplify.spec.ts`（断言默认直接可见、无折叠入口）

## 验收证据
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts sync-simplify.spec.ts account-security.spec.ts`（7 passed）。
- 截图：1440×900 浅/深、390×844 浅色；服务器状态卡位于云端备份之后、账号与安全之前；面板内容无横向溢出（`scrollWidth - clientWidth = 0`）；已登录页高度 1529（移动 1823），仍低于重排前 1712。
- 页内导航脚本：设备 / 云端备份 / 账号与安全 / 同步概览 各自高亮正确。
- 命令：`pnpm check`、`pnpm verify` 通过。

## 实际改动与偏差


- 已登录同步页去掉「连接信息与用量」`<details>`，直接渲染「服务器状态」分组（主机 + 状态/重新检测、已用空间、保存服务器地址）；未登录/未初始化折叠不变。
- 删除已无引用的 `syncAdvancedSummary` 文案并更新样式注释；E2E 改为断言默认可见与无折叠入口。
- 验证：见「验收证据」；偏差：无（未提交 git，工作区仍有其它未提交改动）。
已登录同步页去掉「连接信息与用量」折叠，直接展示「服务器状态」（主机/状态、已用空间、保存服务器地址）；未登录折叠不变，CHANGELOG 并入 M80-01 同步设置条目。
