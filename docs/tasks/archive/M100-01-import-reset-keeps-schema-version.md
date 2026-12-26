# M100-01 · 导入 / 清空本地库保留 schema 版本，重开不再退回空库

档位：M
何时读我：修改 `packages/local-db` 的 `clearAllData` / `resetDocsData` / 快照导入 / 迁移逻辑时。上游：§5.6；依赖：无。

## 目标
1. `clearAllData`（被 `importLocalSnapshot`、`LocalDb.clearAll` / `resetLocalData` 调用）不再删除 `local_meta.schema_version`。
2. `LocalDb.resetDocsData` 清理文档域时保留 `schema_version`（与既有保留的 `sync_meta` 一致）。
3. 补「重建 `LocalDb` 重开」单测：导入快照、清空、清文档域后重开都不重跑非幂等迁移，数据与版本保持；`pnpm test:bench` 的 1 万条时间线用例恢复通过。

## 非目标
不改迁移 SQL 与 schema 版本号；不改 `importLocalSnapshot` 的事务与写入顺序；不改 UI 与同步协议。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 先写重开失败单测（导入 / clearAll / resetDocsData 后重建 LocalDb） | `local-db.test.ts`、`docs-local.test.ts` | 修复前失败（红） | — |
| 2 | `clearAllData` 与 `resetDocsData` 保留 `schema_version` | `state-repo.ts`、`local-db.ts` | 上述单测通过 | 步 1 |
| 3 | 回归：`pnpm test:bench` 万条时间线 | `e2e/bench.spec.ts`（只跑不改） | `NOTE_BENCH=1 … -g "1 万条笔记"` | 步 2 |

## 验收标准（可测）
- [x] `importLocalSnapshot` 写入后在同一 exec 上 `new LocalDb(exec)`：不抛错、`getSchemaVersion() === LATEST_LOCAL_SCHEMA_VERSION`、笔记与搜索仍可读到
- [x] `clearAll` / `resetLocalData` 后重建 `LocalDb` 不抛错且版本仍为最新
- [x] `resetDocsData` 后 `schema_version` 与 `sync_meta` 保留、`docs_*` 偏好清除，重建 `LocalDb` 正常
- [x] `NOTE_BENCH=1` 下「1 万条笔记：时间线渲染与滚动帧率」通过（导入 1 万条后重载仍出现 `.memo-item`）
- [x] `pnpm verify` 全绿（`VERIFY_OK`）

## 验收证据
- 修复前（红）：新增 3 例单测全部失败——`new LocalDb(exec)` 在 `importLocalSnapshot` 后重跑迁移抛错、`clearAll` 后 `getSchemaVersion()` 为 0、`resetDocsData` 后 `schema_version` 为 null；旧复现探针 `probe10`：importSnapshot 10/10000 条后重载 `n=0`，`putNote` 10 条重载 `n=10`；`/tmp/note-bench-baseline.log` 万条时间线 60s 超时、截图「0 笔记 0 标签 0 天」
- 修复后（绿）：`pnpm --filter @note/local-db exec vitest run src/local-db.test.ts src/docs-local.test.ts` → 2 文件 38 例通过（新增：`importLocalSnapshot 写入后重开本地库不重跑迁移、导入数据与搜索索引仍在`、`clearAll / resetLocalData 保留 schema 版本，重开本地库不重跑迁移`、`resetDocsData` 用例增补 `schema_version`/`sync_meta` 保留与 `new LocalDb(exec)` 不抛错）
- 基准回归：`NOTE_BENCH=1 pnpm exec playwright test --config e2e/playwright.config.ts bench.spec.ts -g "1 万条笔记"` → 1 passed；`reload→ready 764ms`、`.memo-item count=60`、`avgFrame=16.6ms (~60.3 fps)`、`longFrames(>50ms)=0/95`
- 质量门：`pnpm check`（12 turbo 任务通过、oxlint 0 错）；`pnpm verify` → `VERIFY_OK`

## 涉及文件（预期）
`packages/local-db/src/state-repo.ts`、`packages/local-db/src/local-db.ts`、`packages/local-db/src/local-db.test.ts`、`packages/local-db/src/docs-local.test.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 6 文件 / < 80 行。风险：低——只保留迁移版本键；清空业务数据的语义不变。

## 实际改动与偏差

clearAllData 保留 local_meta.schema_version（importLocalSnapshot / clearAll / resetLocalData 不再抹掉迁移版本），resetDocsData 保留 schema_version 与 sync_meta；补 3 例重开 LocalDb 单测；1 万条时间线基准恢复通过。
