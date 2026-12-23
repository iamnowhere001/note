# M47-01 · 设置「笔记去重」：清理重复导入留下的重复卡片

何时读我：改设置页「笔记去重」分类、去重判定口径、重复清理/撤销或相关文案与测试时。上游：体验不变量 E3/E4/E9/E10、`docs/design/visual-system.md` §5.2；依赖：M23-01、M28-01、M44-01。

## 目标

在设置 › 数据新增独立「笔记去重」分类：扫描创建时间与正文都相同的普通卡片，按组预览重复内容，每组保留一张（优先已同步、置顶、附件多、最近更新），其余移入回收站并支持撤销；重复卡片中的图片与置顶状态合并到保留卡片，同步开启时随后台同步落到云端与其他设备。

## 非目标

不做模糊相似/语义去重；不处理回收站、冲突副本与时间胶囊；不改同步协议、表结构、备份格式或导入解析；不新增运行时依赖；不物理删除卡片（统一先移入回收站，用户可在回收站自行彻底删除）。

## 验收标准（可测）

- [x] `dedupe.ts`：按 `createdAt + 归整正文` 分组；同内容不同时间不合并；忽略换行风格与首尾空白；空正文、回收站、冲突副本、时间胶囊跳过；保留优先级与附件并集/上限确定。
- [x] `dedupeActions.ts`：扫描只读；清理仅把重复组中的多余卡片 `deletedAt` 置为同一时间戳并合并保留卡片置顶/附件；无重复不刷新不排同步；撤销只恢复本批卡片并仅在字段未被再次编辑时还原合并值。
- [x] `SettingsCallbacks` 接入 `scanDuplicates` / `dedupeNotes` / `undoDedupe`，清理/撤销后刷新视图并触发后台同步。
- [x] 设置页新增「笔记去重」独立分类，展示扫描统计与最多 5 组预览（时间、×张数、摘要、保留/回收站/图片/置顶说明）；行内二次确认默认焦点在「取消」，Esc 只取消确认；结果行内反馈并提供「撤销」；无重复时按钮禁用并给出空态说明。
- [x] 文案独立放在 `dedupeCopy.ts`，不挤占 `copy.ts` / `settingsCopy.ts` 行数红线；浅/深/移动截图无溢出。
- [x] `settingsNav.test.ts`、`dedupe.test.ts`、`dedupeActions.test.ts`、`dedupeCopy.test.ts` 与 `e2e/settings-dedupe.spec.ts` 通过。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）

`apps/web/src/domain/notes/{dedupe,dedupe.test}.ts`、`apps/web/src/app/{dedupeActions,dedupeActions.test,settingsActions}.ts`、`apps/web/src/components/{SettingsDedupe,SettingsRail}.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/domain/prefs/settingsNav{,.test}.ts`、`apps/web/src/design/dedupeCopy{,.test}.ts`、`apps/web/src/types.ts`、`apps/web/src/styles/settings.css`、`e2e/{settings-dedupe,settings-smart,a11y}.spec.ts`、`scripts/screenshot.mjs`、`docs/architecture/overview.md`、`docs/design/visual-system.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：上万张卡片扫描需保持 O(n) 且预览不持有全量正文；软删除后重复卡片进入回收站，文案须明确「可在回收站恢复」；保留卡片合并附件后需支持撤销还原。

## 实际改动与偏差

完成：设置 › 数据新增「笔记去重」分类，按「创建时间 + 归整正文（忽略换行风格与首尾空白）」扫描普通卡片并预览最多 5 组；确认后每组保留一张（优先已同步/置顶/附件多/最近更新），合并置顶与附件（≤9），其余移入回收站并支持行内撤销；无重复按钮禁用，文案独立在 dedupeCopy.ts。实现：domain/notes/dedupe.ts 与 app/dedupeActions.ts 承载纯逻辑、扫描/清理/撤销写操作，SettingsCallbacks 增加 scan/dedupe/undo 并在清理/撤销后刷新与后台同步；设置导航数据分组插入 dedupe，E2E 与截图脚本同步。验证：web 单测（dedupe 6 例 + dedupeActions 3 例 + dedupeCopy 2 例）、settings-dedupe/a11y/settings-smart/settings-data E2E、pnpm verify 全绿与浅/深/移动截图目检；偏差：补齐基线缺失的 0.1.4 更新日志摘要以使 verify 全绿。
