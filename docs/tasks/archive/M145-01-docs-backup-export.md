# M145-01 · 知识库与文档纳入导出、备份与恢复

档位：L（触碰备份格式 / 导入导出数据路径 / 跨 transfer、settings、scripts 模块；ADR-0061 先于实现）
何时读我：改导出 ZIP 格式、每周 R2 逻辑备份、`scripts/backup-restore.mjs` 或设置 › 导入导出文案时。上游：`docs/adr/0061-docs-export-backup-restore.md`、`docs/design/knowledge-base-docs.md` §9。

## 场景与目标
- 此前导出 ZIP 与每周 R2 逻辑备份只含卡片笔记与附件，知识库 / 文档只在独立 Markdown 导出里，清空本地数据或换机后文档无法从备份还原。
- 将知识库与文档树纳入同一条可恢复链路：导出 ZIP、每周备份分片、`backup:restore` 演练 SQL、导入预览 / 覆盖 / 合并与清空提示；保留 id、树、排序、时间戳与附件关联，恢复后按新实体走正常同步推送。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | ADR-0061（文档导出、备份格式扩展、恢复语义）独立提交 | `docs/adr/0061-docs-export-backup-restore.md`、`docs/architecture/overview.md`、`docs/README.md` | `pnpm verify:docs-facts` | — |
| 2 | 文档包纯函数：路径清洗、树 Markdown、`knowledge-bases.json` / `docs.json` 解析与附件收集 | `domain/transfer/docs-bundle.ts`、`docs-bundle.test.ts` | `pnpm --filter @note/web exec vitest run src/domain/transfer/docs-bundle.test.ts` | 1 |
| 3 | 导出 ZIP 纳入文档段与文档附件、manifest 计数与哈希；每周备份 JSONL 增加 kb/doc 行与 `docId` 归属 | `export.ts`、`backup.ts`、`backup-docs.ts`、`export.test.ts`、`backup.test.ts` | transfer 单测 + `pnpm check` | 2 |
| 4 | 导入解析 / 覆盖与合并还原文档树与附件、预览计数；`backup-restore.mjs` 生成 `knowledge_bases` / `docs` / `attachments.doc_id` SQL | `backupImport.ts`、`backup-summary.ts`、`backup-docs-import.ts`、`scripts/backup-restore.mjs`、`backupImport.test.ts`、`backupRestore.test.ts` | transfer 单测与恢复 SQL 实库断言 | 3 |
| 5 | 设置页接线与文案：导出包含项、导入结果、清空确认；E2E 导出 → 清空 → 导入还原 | `settingsActions.ts`、`backupRunner.ts`、`types.ts`、`settingsCopy.ts`、`transferCopy.ts`、`BackupImportStage.tsx`、`SettingsTransfer.tsx`、`e2e/settings-data.spec.ts` | 相关 E2E + `pnpm verify` + `pnpm verify:full` | 4 |

## 非目标
不改服务端协议 / D1 schema / 同步状态机；不把 Markdown 文件反解为文档（JSON 是还原权威格式，`attachment:` / `doc:` 引用保持原文）；不改独立的知识库批量 Markdown 导出。

## 验收标准（可测）
- [x] `docs-bundle.test.ts`：路径非法字符 / 尾部点空格 / Windows 保留名 / 空标题兜底；重名加序号；已删文档只留 `docs.json`；缺字段容错与孤儿文档丢弃；活跃附件只取未删库中文档。
- [x] 导出 ZIP 含 `knowledge-bases.json`、`docs.json`、`docs/<库>/<树>.md` 与文档附件，`manifest.json` 计数含 `knowledgeBases/docs` 且哈希覆盖文档文件（`export.test.ts`）。
- [x] 每周备份 JSONL 输出 kb/doc 行与文档附件 `docId`，旧 manifest 缺 `knowledgeBases/docs` 仍通过计数核对（`backup.test.ts`）。
- [x] 导入预览显示知识库 / 文档数；覆盖导入清空旧文档并按新实体还原树与文档附件，合并导入只补缺失并保留本机已有内容（`backupImport.test.ts`）。
- [x] `backup-restore.mjs` 对含文档的 dir 备份生成 SQL，在真实 `SERVER_MIGRATIONS` 空库执行后 `knowledge_bases` / `docs` / `attachments.doc_id` 计数与来源一致（`backupRestore.test.ts`）。
- [x] E2E：导出 ZIP 含知识库 / 文档 → 清空本地数据 → 导入同一 ZIP 还原知识库与文档（`e2e/settings-data.spec.ts`）；`pnpm verify` 与 `pnpm verify:full` 通过。

## 实际改动与偏差


- 已知取舍：`docs.json` 记录 id ↔ 导出路径映射，但导入以 JSON 的 id / 内容为准，不反解 Markdown；文档内 `attachment:` / `doc:` 引用保持原样，附件字节走 ZIP `attachments/<id>` 还原。
- 旧备份（无文档段）完全兼容：解析得空文档段，预览计数显示 0，导入结果不多出文档字段。
- 备份格式只增可选行类型与可选计数字段，`backup-restore.mjs` 兼容缺字段的旧 manifest。
- 首屏预算：备份节奏判断抽到 `backup-schedule.ts`，`useSync` 仅静态带入轻量节奏判断，`backupRunner` 按需加载备份构建器；首屏 JS 240.5 KB → 238.2 KB（预算 240 KB）。

## 验收证据
- 单测：`docs-bundle.test.ts` 4 例；`export.test.ts`（含「导出 ZIP：知识库与文档（ADR-0061）」）；`backup.test.ts`（含「每周逻辑备份：知识库与文档行（ADR-0061）」）；`backupImport.test.ts`（含「备份导入：知识库与文档段（ADR-0061）」3 例）；`backupRestore.test.ts`（含「pnpm backup:restore：知识库 / 文档与文档附件还原（ADR-0061）」）；`pnpm --filter @note/web exec vitest run src/domain/transfer src/design` 26 文件 137 passed；`pnpm check` 绿（typecheck + 全量单测 + oxlint 0 errors）。
- E2E：`pnpm exec playwright test -c e2e/playwright.config.ts settings-data.spec.ts` 4 passed（含「导出 ZIP 含知识库 / 文档，清空本地数据后导入还原」）。
- 全量质量门：`pnpm verify` VERIFY_OK（11.8s，含 `verify:budget` 首屏 JS 238.2 KB / 240 KB）；`pnpm verify:full` VERIFY_FULL_OK（182.5s，E2E 264 passed / 5 skipped，含新增 settings-data 用例与 axe / 视觉快照）。
知识库与文档纳入导出 ZIP、每周 R2 逻辑备份与 backup:restore 恢复，设置页导入预览/清空文案同步文档计数；旧备份兼容，首屏 JS 238.2 KB
