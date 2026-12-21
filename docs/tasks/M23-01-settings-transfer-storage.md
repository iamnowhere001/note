# M23-01 · 设置「数据」拆分为「导入导出」「缓存」与体验深度优化

何时读我：改设置页数据相关分类、导入导出流程、本地缓存/存储占用或清空确认时。

## 目标
把设置 › 数据拆成「导入导出」「缓存」两个页签：导入导出聚焦备份包预览、导出/导入/ flomo 写入状态与行内确认；缓存聚焦存储占用概览、持久存储保护、图片缓存清理与本地数据清空。所有破坏性操作用行内二次确认替代 `window.confirm`，状态反馈留在操作位置，文案全部走 `settingsCopy.ts`。

## 非目标
不改同步协议、schema 与导出 ZIP 格式；不新增后端/运行时依赖；不引入浏览器权限提示以外的弹窗；不改桌面端「在访达中显示」的路径逻辑。

## 验收标准（可测）
- [x] `settingsNav.ts` 的 `SettingsSection` 改为 `transfer | storage`，数据分组未登录为 `['transfer','storage']`、登录后追加 `account`；`settingsNav.test.ts` 覆盖新分组与文案键
- [x] `SettingsTransfer`：导出忙碌态与「已导出 文件名」；导出包预览（卡片/图片数、manifest、上次导出时间）；导入选中文件后行内确认区（文件名/大小/类型/覆盖警告、自动聚焦、Esc 只取消确认、成功/失败行内提示、焦点归还）；flomo 区分解析/写入忙碌态
- [x] `SettingsStorage`：存储占用概览（已用/配额/进度条/百分比与三枚计数 chip）；持久存储保护申请与结果提示；图片缓存统计与清理行内结果；本地数据清空为行内二次确认（云模式文案区分、本机模式提供「先导出备份」、Esc/焦点管理、清空结果行内反馈）
- [x] `attachmentCacheStats()` 统计图片缓存条数与字节；`exportStamp.ts` 记录上次导出；`storage-facts.ts` + `useStorageFacts` 读取占用与持久状态；`dataSummaryOf` 统计卡片/回收站/图片引用数（`view.test.ts` 覆盖）
- [x] `settingsCopy.test.ts` 覆盖字节格式化、占用百分比与模板；`copy.test.ts` 必需键更新；无裸色值、无成功类 Toast
- [x] `e2e/settings-data.spec.ts` 覆盖导出→导入确认、Esc 取消、缓存进度条/清理/清空与先导出备份；`critical-path`/`a11y`/`visual` 通过；`pnpm verify` 全绿（首屏 JS/CSS 预算内）

## 涉及文件（预期）
`apps/web/src/domain/prefs/settingsNav.ts`（+测试）、`design/settingsCopy.ts`（+测试）、`design/copy.test.ts`、`types.ts`、`app/settingsActions.ts`、`App.tsx`、`views/SettingsView.tsx`、`components/SettingsTransfer.tsx`、`components/SettingsStorage.tsx`、`components/SettingsData.tsx`（删除）、`components/{SettingsRail,FlomoImportPanel,SettingsSyncConnected,Icon}.tsx`、`domain/transfer/{attachment-blobs,exportStamp,storage-facts,flomo.test}.ts`、`hooks/useStorageFacts.ts`、`domain/notes/{view,view.test}.ts`、`styles/settings.css`、`e2e/settings-data.spec.ts`、`scripts/screenshot.mjs`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：`App.tsx` 接近 600 行红线需把概况统计抽到 domain；`settingsCopy.ts` 文案增长需关注首屏 JS 预算；行内确认与 Esc 行为需 e2e 回归。

## 实际改动与偏差

完成：设置「数据」拆为「导入导出」「缓存」两个页签并深度优化——导入导出补齐导出忙碌态/包预览与上次导出时间、选文件后行内确认（自动聚焦/Esc/焦点归还/行内结果）、flomo 解析/写入分阶段；缓存补齐存储占用概览（进度条/计数 chip）、持久存储保护申请、图片缓存统计与清理、本地数据行内二次确认（本机模式可先导出备份）；新增 storage-facts/exportStamp/useStorageFacts、attachmentCacheStats 与 dataSummaryOf。
；偏差：破坏性确认统一改行内替代 window.confirm；清空/导入/导出不再弹成功 Toast，改行内反馈（flomo 仍保留 toast）；App.tsx 为守 600 行把数据概况统计抽到 view.ts，并在设置回调压缩行数；新增 e2e/settings-data.spec.ts 与 transfer/storage 截图场景。
；验证：web 单测 59 文件 323 例全过（view/settingsNav/settingsCopy/copy 新增用例）；settings-data/critical-path/a11y/visual e2e 通过；build + verify:budget 通过（JS 169.0/200KB、CSS 13.8/15KB）；verify:guards 全绿；全量 web typecheck 受工作区并行桌面自动更新改动影响有 9 个既有错误，本任务文件无错误。
