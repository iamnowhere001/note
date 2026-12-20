# M4-02 · 设置页参考 flomo 双栏改造（分类导航 · 分组行 · 主题预览卡）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md` §5.2、体验不变量 E3/E4/E5/E8/E9；依赖：M1-05、M3-01、M4-01。

## 目标

把设置页从「单列长滚动面板」改为纸页式双栏：左栏分类导航（通用 / 快捷键 / 同步与设备 / 每日回顾 / 数据 / 账号与安全，按环境与登录态收敛）+ 底部状态卡，右栏按「眉题分组 → 白卡行（标题 + 说明 + 右侧控件）」组织；主题改为三张迷你纸页预览卡，回顾提醒改为开关，并新增只读快捷键速查。

## 非目标

不改色板不变量色值/对比度阈值与 11 个 token；不改同步/鉴权/回顾/导入导出行为与数据模型；不新增运行时依赖；不加成功类 Toast；不改路由（仍为 `#/settings`）。

## 验收标准（可测）

- [x] `settingsNav.test.ts`：未登录 Web 显示 5 类、已登录追加账号与安全、桌面本地模式隐藏同步/账号、隐藏分类回退首个可见、分组非空。
- [x] `reviewPrefs.test.ts`：`setReviewReminder` 开启补默认 21:00 并保留已有时间、关闭清空时间且其余偏好不变。
- [x] `copy.test.ts` 新增设置页文案键快照；设置页文案全部来自 `COPY`（新增专属文案在 `settingsCopy.ts` 并入 `COPY`），无技术错误码与成功类提示。
- [x] 桌面 ≥1024px 双栏（左 216px 导航 + 右侧分组行，内容最大 680px）；<1024px 顶部横向吸顶分类胶囊；390×844 无横向溢出；浅/深两套对比度与焦点环正常。
- [x] 控件：主题预览卡（跟随系统/浅色/深色三态，`aria-pressed`）、开关（`role="switch"`）、下拉（原生 select + 自绘箭头）、分段控件、危险操作 `.btn-danger`；行与行之间只用发丝线。
- [x] 新增图标（`IconCheck`/`IconCloud`/`IconArchive`/`IconKeyboard`/`IconShield`/`IconLock`/`IconMonitor`）零依赖、`currentColor`。
- [x] `pnpm verify` 全绿；CSS gzip 10.9KB（预算 15KB）、JS 192.5KB（预算 200KB）。
- [x] headless Chromium 核对浅/深、桌面/平板/移动、未登录/已登录（mock `/api/v1/*`）与提醒开关态，无控制台报错（仅未启动 Worker 的 `/auth/params` 代理 500，被离线态接住）。

## 涉及文件（预期）

`apps/web/src/views/SettingsView.tsx`、`apps/web/src/domain/prefs/settingsNav.ts`（+测试）、`apps/web/src/design/settingsCopy.ts`、`apps/web/src/design/copy.ts`、`apps/web/src/domain/review/reviewPrefs.ts`（+测试）、`apps/web/src/components/Settings{Rail,Primitives,Appearance,Shortcuts,Sync,Review,Data}.tsx`、`AccountSecurityPanel.tsx`、`FlomoImportPanel.tsx`、`ReviewPrefsPanel.tsx`、`Icon.tsx`、`TopBar.tsx`、`App.tsx`、`styles.css`、`docs/design/visual-system.md`、`apps/web/AGENTS.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 实际改动与偏差

- 设置页拆为壳（`SettingsView`）+ 左栏（`SettingsRail`）+ 基元（`SettingsPrimitives`）+ 5 个分区组件；`App.tsx` 在设置路由放宽主列到 1080px 并向 `TopBar` 传 `wide` 对齐。
- 新增 `--raised`（浅 `#ffffff` / 深 `#2a2520`）用于深色下分段控件与左栏激活项的可辨识度；新增 `--switch-knob`。
- 偏差：设置页登录/备份/设备文案从组件硬编码迁入 `settingsCopy.ts`；`ReviewPrefsPanel` 仅保留回顾页内联用的 `ReviewScopeControls`。
