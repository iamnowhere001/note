# M2-03 · 客户端每周逻辑备份与 backup:restore 演练

何时读我：实现/评审此卡时。上游：v3.0 §7、ADR-0004；依赖：M0-02、M0-06。

## 目标
客户端（Web 主标签）在距上次备份 ≥ 7 天且已同步到最新游标时，把当前状态按实体去重导出为 JSONL 并逐片 gzip（≤ 4MB）上传 R2；提供 `pnpm backup:restore` 从 R2/本地目录恢复到空实例并核对卡片数、字数、附件数与 `changes` 末尾 seq。

## 非目标
不在 Worker 打包/解析备份；不备份 FTS、标签、图片字节；不做服务端定时任务。

## 验收标准（可测）
- [ ] `backup.ts` 纯函数：从本地 store 生成 JSONL（notes / 当前 revision / settings / attachments 元数据 / changes 按实体去重），gzip 分片每片 ≤ 4MB，manifest 含分片 sha256/bytes 与计数（notes、words、attachments、lastSeq）。
- [ ] 解析/恢复计划：解压校验分片哈希与 manifest，重建空实例计数与原库一致（`backup.test.ts` 往返对拍）。
- [ ] API：`PUT /backups/:date/parts/:n` + `POST complete` 上传；`GET/DELETE /backups` 列出/删除；失败不阻断本地同步。
- [ ] 同步成功后满足「已登录 + 在线 + 距上次 ≥ 7 天 + 主标签可见」自动备份一次并记录 `lastBackupAt`；设置页显示上次云端备份与「立即备份」。
- [ ] `pnpm backup:restore --from dir --dir <dir> --date YYYY-MM-DD --sql-out <file>` 生成恢复 SQL 并输出核对计数；`--from r2` 通过 wrangler 拉取分片（无真实账号时如实记录未实测）。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/web/src/{backup,api,settingsActions,types,copy,App}.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/backup.test.ts`、`scripts/backup-restore.mjs`、`scripts/backup-restore.test.mjs`（或 vitest 覆盖）、`package.json`、`docs/adr/0004-*.md`。

## 估时 / 风险
≤ 1–2 个 Agent 工作轮；风险：浏览器 `CompressionStream` 与 Node 兼容；备份格式版本化；恢复 SQL 与 D1 schema 对齐。

## 实际改动与偏差
（完成后追加 ≤ 3 行）
