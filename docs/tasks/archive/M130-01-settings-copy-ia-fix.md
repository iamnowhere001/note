# M130-01 · 设置文案收口：缓存分区改名、AI 缓存前缀、云端备份互指

档位：M（4 个 E2E 文件 + 2 个文案文件，文案改动的可测收口）
何时读我：改设置分区名 / 缓存与备份文案前。上游：M128-01 设置信息架构审计（`docs/tasks/archive/M128-01-settings-ia-audit.md`）差异 1、2。

## 视觉目标
- 左栏分类「缓存」改为「存储与缓存」（与副标题「本机存储占用、图片缓存与本地数据」一致）；智能区 AI 区块标题加「AI」前缀，和存储区一眼区分。
- 保持左栏列宽与行高不变，5 字标签不换行、不挤掉图标与状态卡。

## 目标
- 数据区 `缓存` → `存储与缓存`；智能区 `缓存与用量` / `本机缓存` → `AI 缓存与用量` / `AI 结果缓存`；导入导出备份脚注补一句「自动云端备份见 同步 › 云端备份」。
- 同步更新依赖旧文案的 E2E 断言与注释。

## 非目标
- 不改分区结构 / 深链 / 组件行为；不改 `LLM_CACHE_CATEGORIES` 键与存储；不做 `visibleSettingsSections` 死参数清理（另卡 / S 快线）。

## 验收标准（可测）
- [x] `settingsCopy.ts` 改 `settingsSecStorage` 与 `dataBackupFootnote`；`llmControlCopy.ts` 改 `cacheGroup` / `cacheTitle`。
- [x] `settings-data.spec.ts`、`settings-smart.spec.ts`、`a11y.spec.ts`、`settings-llm-controls.spec.ts` 断言同步新文案。
- [x] `pnpm verify` 通过；相关 E2E 实跑通过；设置页截图确认左栏 5 字标签不换行。

## 涉及文件（预期）
`apps/web/src/design/{settingsCopy.ts,llmControlCopy.ts}`、`e2e/{settings-data,settings-smart,settings-llm-controls,a11y}.spec.ts`、任务卡。

## 规模 / 风险
约 8 文件 / 约 30 行。风险：低——纯文案，已核对无单测按值断言。

## 实际改动与偏差


- 文案：`settingsSecStorage: '存储与缓存'`；`dataBackupFootnote` 末尾补「自动云端备份见「同步 › 云端备份」。」；`llmControlCopy.cacheGroup: 'AI 缓存与用量'`、`cacheTitle: 'AI 结果缓存'`；`SettingsLlmCacheUsage.tsx` 首行注释同步。
- 同步更新 E2E 断言与注释：`settings-data.spec.ts`（按钮 / 标题 / 注释）、`settings-smart.spec.ts`（左栏列表）、`a11y.spec.ts`（设置分栏遍历）、`settings-llm-controls.spec.ts`（区块查找）、`settings-llm.spec.ts`（注释）。
- 偏差：无；未改组件行为、存储键与深链。

## 验收证据
- `pnpm check` 0 warning / 0 error；`pnpm verify` 通过。
- E2E：`settings-data`、`settings-smart`、`settings-llm-controls`、`a11y` 4 个 spec 11 passed（含 axe）。
- 截图（本机 `.screenshots/m130/`）：`storage-desktop-light.png` 左栏「存储与缓存」单行不换行、标题与副标题一致；`settings-*`、`smart-*` 共 9 张（desktop-light / desktop-dark / mobile-light）。
设置文案收口：缓存分区改名「存储与缓存」、智能区 AI 缓存前缀、导入导出补云端备份互指
