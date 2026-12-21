# M32-01 · 设置「本地智能」独立分类与体验优化

何时读我：改设置页「本地智能」分类、卡片联想开关或本地智能示例时。上游：`docs/design/visual-system.md` §5.2 / §5.11、ADR-0015、`docs/product/invariants.md` E4/E6/E8/E9。

## 目标
把「本地智能」从设置 › 通用中独立成一栏（通用 → 本地智能 → 快捷键），做成本机智能能力的归属页：一屏讲清能力边界（不联网、不上传、确定性），用真实本机联想引擎提供可交互只读示例，开关切换即时反映到状态胶囊、示例与已渲染卡片；为后续可选接入大语言模型 API 留好信息架构与落点。

## 非目标
不接入任何网络模型或第三方 API、不新增依赖、不改 `embedText`/`relatedNotes` 算法与协议/schema；不自动打标签、不写摘要、不改变卡片联想的真实行为（关闭后仍是不渲染入口、不做计算）。

## 验收标准（可测）
- [x] `settingsNav.ts`：`SettingsSection` 新增 `smart`，首位分组为 `['general','smart','shortcuts']`；`settingsNav.test.ts` 更新各环境顺序与方向键步进；`SettingsRail` 增加「本地智能」分类与 `IconSparkles` 图标
- [x] `SettingsAppearance` 移除本地智能分组与状态；`SettingsSmart` 渲染概览卡、「智能能力」（状态胶囊 + 开关 + 试一试示例）与「它是怎么工作的」三行说明及后续大模型 API 脚注；`SettingsView` 挂载 `smart` 分类
- [x] 示例使用 `findRelated` 真实引擎：`smartDemo.test.ts` 断言读书/产品/生活三句的命中顺序与阈值、稳定可复现、不串味；`settingsCopy.test.ts` 覆盖相似度展示；`copy.test.ts` 必需键加入 `settingsSecSmart`
- [x] 关闭开关：状态胶囊变「已关闭」、示例不做计算并显示停止说明、偏好写入本机；再开启立即恢复；`e2e/settings-smart.spec.ts` 覆盖
- [x] 浅/深/移动截图核对（`pnpm screenshot smart`）；`pnpm verify` 全绿（首屏预算内）

## 涉及文件（预期）
`apps/web/src/domain/prefs/settingsNav.ts`(+test)、`components/SettingsSmart.tsx`、`components/SettingsAppearance.tsx`、`components/SettingsRail.tsx`、`components/Icon.tsx`、`views/SettingsView.tsx`、`design/settingsCopy.ts`(+test)、`design/copy.test.ts`、`domain/notes/smartDemo.test.ts`、`styles/settings.css`、`scripts/screenshot.mjs`、`e2e/settings-smart.spec.ts`、`e2e/a11y.spec.ts`、`docs/design/visual-system.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：文案与示例数据走 `settingsCopy.ts` 需守单文件与首屏预算；`SettingsSmart.tsx` 行数保持远低于上限。

## 实际改动与偏差

设置「本地智能」从通用独立成左栏分类（通用→本地智能→快捷键），新增 SettingsSmart：纸感概览卡+三枚事实胶囊、能力行状态胶囊+开关、试试示例（读书/产品/生活三句走真实 findRelated 本机引擎，相似度进度条）、「它是怎么工作的」三行说明与后续可选大模型 API 脚注；关闭开关即时变已关闭态且不做计算。
