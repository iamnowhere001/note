# M172-02 · 本机进度随导出与备份，且不进同步

档位：L
成本自报：轮次 3 / 返工 1 / 模型 强
何时读我：修改导入导出 ZIP、备份恢复或学习 / 回顾 / 问句 / 漫步的本机存储键时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) B 项、[ADR-0064](../../adr/0064-card-doc-bridge-local-progress-stats.md)。

## 目标

把只存在本机的学习进度、学习草稿、回顾节奏、问句与回应、漫步足迹打进导出 ZIP 与备份恢复；同步协议、账号密码、AI 缓存与大模型密钥不参与，导入旧备份也不改动本机现有进度。

## 非目标

不改同步 API / D1 schema / Worker；不备份 AI 缓存与大模型密钥；不把本机进度纳入多端同步。

## 验收标准

- [x] `progress.json` 归集 6 类本机进度键（学习进度 / 学习草稿 / 回顾已看 / 问句 / 回看事件 / 漫步足迹），带 schemaVersion 与计数，按 `replace` / `merge` 可恢复
- [x] 导出 ZIP 默认带 `progress.json` 与 manifest 计数 / 哈希；设置页可取消「包含本机进度」，导入预览显示进度 chip 与说明
- [x] 旧备份无 `progress.json` 时完整性照常通过且不触碰本机进度；进度文件被篡改时完整性校验判为 mismatch
- [x] 单测 `progressBundle` 4 / `progressBackup` 3 / `export` 9 / `backupImport` 13 通过；设置 E2E 4 用例通过；`pnpm verify:full` 全绿（280 passed / 5 skipped）

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 收敛本机存储键并导出解析 / 校验 / 应用 | `domain/learn/progress.ts`、`domain/review/reviewPrefs.ts`、`domain/transfer/progressBundle.ts` | `progressBundle.test.ts` | 无 |
| 2 | 导出 ZIP 写入 progress 与 manifest | `domain/transfer/export.ts`、`app/settingsActions.ts`、`types.ts` | `export.test.ts` | 1 |
| 3 | 备份读取与进度校验拆分 | `domain/transfer/backup-progress.ts`、`backupImport.ts` | `backupImport.test.ts`、`progressBackup.test.ts` | 1、2 |
| 4 | 设置页导出勾选与导入预览提示 | `SettingsTransfer.tsx`、`BackupImportStage.tsx`、文案与样式 | `settings-data.spec.ts` | 2、3 |
| 5 | 文档与索引收口 | 本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify` | 1–4 |

## 规模说明

- **为何不拆**：进度结构同时影响导出、备份解析、导入恢复与设置提示，拆开会重复维护 6 类键的版本与合并语义；已把 ZIP 段读取 / 校验拆到 `backup-progress.ts` 并守住 `backupImport.ts` 基线。
- **回滚顺序**：先停用设置页勾选与导出传入 progress，再移出导入应用逻辑；已导出的旧 ZIP 不含 progress 时仍按旧备份读取。
- **每步验证**：先跑 `progressBundle` 单测，再跑导出 / 备份集成测试，最后跑设置 E2E 与 `pnpm verify:full`；`backupImport.ts` 行数由 guards 守住。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/transfer/progressBundle.test.ts src/domain/transfer/progressBackup.test.ts src/domain/transfer/export.test.ts src/domain/transfer/backupImport.test.ts` → 全部通过。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts settings-data.spec.ts` → 4 passed；`pnpm verify:full` → 280 passed / 5 skipped。
- 守卫：`pnpm verify:guards` → `GUARDS_OK`（`backupImport.ts` 回到基线内）。

## 实际改动与偏差

实际改动：新增 progressBundle 与 backup-progress，导出 ZIP 默认写入 progress.json 并记账 manifest 哈希/计数，导入按 replace/merge 恢复且旧包不动本机进度；设置页加导出勾选与导入预览进度提示。
