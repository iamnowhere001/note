# M105-01 · 设置：通用去掉桌面客户端下载、并入每日回顾

档位：M
何时读我：改设置页分类导航（`domain/prefs/settingsNav.ts`）、通用页（`SettingsAppearance` / `SettingsReview`）、`SettingsView` / `SettingsRail`、`platformCopy.ts` 或设置章头样式时。上游：ADR-0009 回顾本地偏好、`docs/design/visual-system.md` 设置页。

## 目标
- **通用去掉「桌面客户端」**：设置 › 通用 不再出现下载 macOS 客户端的分组（安装到主屏按条件保留）；关于页的下载入口保留。
- **每日回顾并入通用**：左栏去掉「每日回顾」独立分类，通用页在显示偏好之后以「每日回顾」分章承载提醒 / 挑选节律 / 挑选范围；旧深链 `#/settings/review` 兼容落到 `general`。

## 非目标
不改回顾偏好的存储键、选卡与提醒逻辑；不改关于页下载入口、快捷键 / 网络 / 存储的按平台措辞；不改协议 / 服务端 / 依赖。

## 视觉目标
- 参考：现有设置页纸·墨·金语言（分组头衬线小标题 + 向右渐隐发丝线；页内卡片圆角 16、受光边）。
  1. 通用页只剩显示偏好（可安装时多一组安装到主屏），不再出现「桌面客户端」分组。
  2. 每日回顾作为通用页内第二分章：章头用衬线小标题 + 副题与上方拉开呼吸，章内三组沿用原卡片与行节奏，不再带独立页头。
  3. 窄屏不溢屏、深浅主题对比一致，不新增零散 px / !important。

## 验收标准（可测）
- [x] 左栏分类顺序为 通用 / 智能 / 快捷键 / 同步 / 网络与隐私 / 导入导出 / 笔记去重 / 缓存 / 更新日志 / 关于，不再出现「每日回顾」
- [x] 深链 `#/settings/review` 解析为 `general`（旧链接不落空）
- [x] 网页版通用页不再出现「桌面客户端」下载分组；关于页仍提供「前往下载」入口；macOS 客户端在通用与关于都不出现下载引导
- [x] 通用页含「每日回顾」分章（标题 + 副题），并承载每日回顾提醒开关、回顾节律开关、范围标签 / 每日数量 / 天数控件
- [x] `pnpm check`、settings-platform / settings-smart E2E、截图自评通过

## 涉及文件（预期）
`apps/web/src/domain/prefs/settingsNav.ts`（+ 测试）、`views/SettingsView.tsx`、`components/settings/{SettingsRail,SettingsAppearance,SettingsReview}.tsx`、`design/{settingsCopy,platformCopy}.ts`（+ 测试）、`styles/settings/account-sync.css`、`e2e/{settings-platform,settings-smart}.spec.ts`、`docs/design/visual-system.md`、`docs/tasks/{README,M105-01-settings-general-merge-review.md}`、`CHANGELOG.md`

## 规模 / 风险
约 13 文件 / 约 180 行。风险：旧深链与 E2E 对「通用」内容的既有断言（switch 数量、桌面客户端标题）需同步更新；样式新增只用令牌避免触发零散 px 棘轮。
## 验收证据
- 单测：`apps/web/src/domain/prefs/settingsNav.test.ts`（9 例：四环境分类顺序不含 review、方向键从通用到智能、深链 `#/settings/review` → `general`）；`design/platformCopy.test.ts`（2 例：下载入口文案只在关于侧保留）；`design/copy.test.ts` / `copyBoundary.test.ts` 全绿。
- E2E：`e2e/settings-platform.spec.ts` 2 例（网页版通用无桌面客户端标题 / 下载链接、含每日回顾标题与两枚开关、关于仍可前往下载；macOS 客户端通用与关于均无下载引导且含每日回顾）；`e2e/settings-smart.spec.ts` 3 例（左栏十项无每日回顾、通用不含智能开关、移动端无横向溢出）。
- 截图（`.screenshots/m105-01/`）：`settings-desktop-light.png` / `settings-desktop-dark.png` / `settings-mobile-light.png`（通用页首屏：显示偏好 + 每日回顾分章头与提醒组）、`desktop-light-review.png` / `desktop-dark-review.png` / `mobile-light-review.png`（下滚至每日回顾章内：提醒 / 挑选节律 / 挑选范围，深浅对比与 390 宽无横向溢出）。
- 自评：① 通用只留显示偏好（可安装时安装到主屏），桌面客户端下载组不再出现；② 每日回顾以衬线章头 + 副题另起分章，与显示偏好 52px 呼吸，下方三组原卡片节奏不变；③ 390 宽与深色主题无溢出、对比与既有卡片一致。

## 实际改动与偏差

设置 › 通用 去掉桌面客户端下载（关于页保留），每日回顾并入通用页内分章（旧深链 #/settings/review 落通用）；verify 与 settings-platform / settings-smart E2E 全绿，截图自评通过。
