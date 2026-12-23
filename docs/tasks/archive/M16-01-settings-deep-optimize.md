# M16-01 · 设置板块功能梳理与深度优化
何时读我：实现/评审设置弹窗、设置分类面板与相关回调时。上游：`docs/design/visual-system.md` §5.2、`docs/product/invariants.md` E2/E4/E5/E6/E8/E9。

## 目标
梳理设置页 8 个分类（通用 / 快捷键 / 同步与设备 / 每日回顾 / 数据 / 账号与安全 / 更新日志 / 关于）及其共用基元，补齐可访问性、状态反馈与边界处理，修复同源 Web 下账号面板不加载等真实缺陷；不新增运行时依赖、不改协议与数据模型。

## 非目标
不新增设置项或产品能力（不改选卡算法、同步状态机、导入导出格式）；不调整首屏预算与视觉令牌；不改通用页现有布局以避免无意义的视觉基线抖动。

## 验收标准（可测）
- [x] 弹窗：Esc 在输入法组合期间不关闭；切换分类右栏滚动复位；按钮 `aria-controls` 指向内容区、标题层级 h1 → h2；左栏支持 ↑↓←→ / Home / End 循环切换并跟随焦点（`settingsNav.test.ts`）。
- [x] 快捷键：Windows / Linux 显示 `Ctrl`，macOS / iOS 显示 `⌘`（`shortcutPrefs.test.ts`）。
- [x] 每日回顾：通知权限回到页面时刷新，已授权 / 已拒绝 / 未决定分别有状态；范围标签已不存在时保留并在选项中明确标注；清空提醒时间不会静默关闭提醒。
- [x] 数据：导出 / 导入有忙碌态与读取失败提示；未登录本地模式使用「清空本地数据」与更强的不可恢复确认文案；导入确认文案不再声称「云端不受影响」；flomo 文案统一走 `COPY`。
- [x] 同步：最近同步与备份相对时间每 30 秒刷新；设备加载中 / 空列表（可重试）/ 已撤销区分；当前设备标记与撤销当前设备专属确认；撤销失败有提示；服务器地址、邮箱支持 Enter 推进；同步中按钮文案一致。
- [x] 账号与安全：修复 Web 同源未手填地址时 Passkey / API Token 列表不请求的问题；两面板有加载 / 失败重试 / 防重复操作；修改密码与删除账号的提示随输入清理。
- [x] 更新日志：README 请求失败显示错误与重试，而不是误报「还没有版本记录」。
- [x] `pnpm verify` 全绿；headless 交互核对（分类切换、Esc IME、滚动复位、回顾、更新日志、关于、移动端无横向溢出）通过。

## 涉及文件（预期）
`apps/web/src/views/SettingsView.tsx`、`apps/web/src/components/Settings*.tsx`、`AccountSecurityPanel.tsx`、`PasskeysPanel.tsx`、`ApiTokensPanel.tsx`、`FlomoImportPanel.tsx`、`apps/web/src/hooks/useSettingsList.ts`、`apps/web/src/design/settingsCopy.ts`、`apps/web/src/domain/prefs/{settingsNav,shortcutPrefs}.ts`、`apps/web/src/app/settingsActions.ts`、`apps/web/src/types.ts` 及对应单测。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：`SettingsSync.tsx` 接近 600 行红线，已拆出 `SettingsSyncConnected.tsx`；同步回调签名（`refreshDevices` / `revokeDevice`）变更仅影响设置页内部。

## 实际改动与偏差

完成：梳理设置 8 个分类与共用基元——弹窗 IME Esc 保护、分类切换右栏滚动复位、左栏方向键/Home/End 与 aria/h2 层级；快捷键按平台显示修饰键；回顾通知权限回窗刷新、缺失范围标签保留、清空时间不关闭提醒；数据导出导入忙碌态/失败提示、本地模式「清空本地数据」强确认与统一导入提示；同步相对时间自动刷新、设备加载/当前设备/撤销失败与 Enter 推进；修复同源 Web 下 Passkey/API Token 列表不加载并共用 useSettingsList 处理加载/失败重试；更新日志失败可重试。；偏差：SettingsSync.tsx 拆出 SettingsSyncConnected.tsx 守住 600 行；refreshDevices/revokeDevice 回调改为返回 Promise；为守 200KB 首屏预算复用现有文案并精简新增文案（JS 200.0/200.0KB、CSS 14.9/15.0KB）；设备最近活跃展示未保留。；验证：pnpm verify 全绿；新增 settingsNav/shortcutPrefs/settingsCopy 单测；headless 13 项设置交互核对与浅/深/移动截图通过。
