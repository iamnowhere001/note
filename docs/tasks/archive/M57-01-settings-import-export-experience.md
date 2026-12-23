# M57-01 · 设置导入导出：预览校验、图片恢复、合并导入与 flomo 选择体验

何时读我：实现/评审设置「导入导出」分类时。上游：v3.0 §3.10 / §3.12、`docs/product/invariants.md` E6 / E9 / E10；依赖：M1-03、M4-01、M6-08、M23-01、M52-01。

## 目标

把设置 › 导入导出做成可放心执行的备份与迁移工作台：导出前说清打包内容、导出后显示文件名与大小并记住上次导出；导入备份时先解析并展示内容概要、校验结果与样例卡片，支持选择「覆盖恢复 / 合并导入」，确认前可就地先导出当前备份；导入 ZIP 时恢复其中的图片到本机；flomo 导入支持逐条勾选、展开全部预览、导入进度与结果反馈，两处导入都支持把文件拖入行内。

## 非目标

不改导出格式（仍为 ZIP：notes.json + 按月 Markdown + manifest.json + attachments/）与同步协议；不引入第三方 ZIP/解压/哈希依赖；不改服务端；不做云端备份历史合并；不自动覆盖现有卡片或修改设置。

## 验收标准（可测）

- [x] `backupImport.test.ts`：解析 JSON / ZIP（含 deflate）备份；校验 manifest 中 notes.json 哈希与计数；manifest 缺失/损坏/不匹配分别标记；无效文件抛出中文错误；预览计数、日期范围、样例卡片与图片引用/打包数量正确；`planBackupMerge` 按 id 与「创建时间 + 内容」去重、跳过回收站并保留置顶/附件/时间。
- [x] `backupImport.test.ts`：覆盖导入替换本机快照并把 ZIP 中可识别图片写回本机原图与缩略图；合并导入保留本机卡片、只新增缺少卡片（保留 createdAt/pinned/attachmentIds）并恢复其图片；缺失图片与跳过数量正确。
- [x] `exportStamp.test.ts`：上次导出记录时间、文件名与字节数，旧格式仅有时间戳时仍可读取；清除/非法值回退安全。
- [x] `snapshot.test` / `export.test`：旧备份缺字段补齐不变；带 `unlockAt` 的时间胶囊卡片导入后保留解锁时间。
- [x] `settingsCopy.test.ts`：备份预览/完整性/导入方式/结果/flomo 选择与进度文案格式化（含 0 值、缺失日期、缺图片等边界）。
- [x] 设置 › 导入导出交互：选文件先预览再确认（非法文件直接报错且不出现确认区）；覆盖模式保留原有覆盖提示与 Esc 只取消确认；合并模式展示可新增/跳过数量；确认前可「先导出当前备份」；导出结果显示文件名与大小、上次导出带文件名；flomo 预览可勾选/全选/取消全选/展开全部，确认按钮随选择变化，导入中显示进度，结果有状态提示；拖入文件可触发对应导入。
- [x] `pnpm verify` 全绿，首屏 JS/CSS 预算不超（`settings.css` 仍为懒加载，文案放 lazy 模块避免进入首屏）；相关 e2e（`settings-data`、`a11y`、`visual`）通过。

## 涉及文件（预期）

`apps/web/src/domain/transfer/backupImport.ts`（+test）、`zip.ts`、`download.ts`、`export.ts`、`exportStamp.ts`（+test）、`snapshot.ts`、`apps/web/src/app/settingsActions.ts`、`types.ts`、`design/settingsCopy.ts`（+test）、`components/SettingsTransfer.tsx`、`components/BackupImportStage.tsx`、`components/FlomoImportPanel.tsx`、`components/SettingsPrimitives.tsx`、`styles/settings.css`、`e2e/settings-data.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`settingsActions.ts` 与 `COPY` 在首屏包内，新逻辑必须动态加载、新文案放 `settingsCopy` 独立导出以免超 200KB 预算；ZIP 图片恢复需只写本机 Blob、不修改附件登记以免干扰既有同步上传状态；合并导入用引擎 `createNote` 走常规同步队列，不做快照覆盖。

## 实际改动与偏差

完成：新增 backupImport（JSON/ZIP(deflate) 预览校验、manifest 哈希/计数核对、覆盖/合并计划与导入、ZIP 图片恢复原图/缩略图，动态加载）；设置导入导出界面增加内容概要/样例/完整性、覆盖/合并单选、确认前先导出、导出大小与上次文件信息、拖拽导入；flomo 支持逐条勾选/全选/展开/进度/内联结果；snapshot 保留 unlockAt；download 拆出小模块降低首屏体积。
验证：pnpm verify 全绿（JS 198.6/200KB、CSS 14.8/15KB）；新增 backupImport/exportStamp/transferCopy 单测 16 例；settings-data（3 例）、a11y、visual（5 例）E2E 通过，浅/深/390px 与预览阶段截图目检。
偏差：合并导入仅新增备份中未删除且本机不存在的卡片（跳过回收站与重复）；恢复图片只写本机 Blob 不改附件登记，避免干扰同步上传状态；未改导出格式与服务端协议。
