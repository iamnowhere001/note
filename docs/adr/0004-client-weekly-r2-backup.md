# ADR-0004 · 每周逻辑备份由客户端生成并分片上传 R2

状态：采纳（2026-12-19）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
免费层 Worker 无 Cron、CPU 极紧、内存 128MB；在服务端打包全库备份既不现实也容易被 10ms CPU 限制打断。用户需要能恢复整库逻辑备份，防止误操作/误删（D1 Time Travel 只有 7 天）。

## 决策
- 客户端（Web 主标签，在线且已同步到最新游标）每周生成一次逻辑备份：把当前状态按实体最新快照去重导出为 JSONL（meta / notes / 当前 revision / settings / attachments 元数据 / changes），逐片 gzip，单片 ≤ 4MB；manifest 记录分片 SHA-256/bytes 与计数（notes、words、attachments、lastSeq）。`lastBackupAt` 存在本地同步 meta。
- 备份路径 `backups/<YYYY-MM-DD>/parts/<n>.gz` + `backups/<YYYY-MM-DD>/manifest.json`（M2 落地格式 v1）；保留最近 12 份，旧备份在 complete 时清理；`GET /api/v1/backups` 列日期与分片数，`DELETE /api/v1/backups/:date` 删除。
- Worker 只做鉴权、分片写入、列举与删除，不解析、不打包、不合并分片。
- 恢复方向由 `scripts/backup-restore.mjs`（`pnpm backup:restore --from dir|r2 --date YYYY-MM-DD`）在 M2 落地：校验分片与 manifest 计数，生成并（默认 r2 来源时）执行恢复空 D1 的 SQL，核对卡片数/字数/附件数/changes 末尾 seq。

## 备选与否决理由
- Worker Cron + 服务端 JSON 导出：免费层 10ms CPU 不可行且需要额外绑定，违背 ADR-0001。
- 只靠客户端手动导出：依赖用户记忆，容易过期；自动每周上传覆盖这一缺口。
- 直接用 D1 Time Travel：仅 7 天，且用户自部署的恢复流程依赖 Cloudflare 控制台。

## 后果
- 备份产物是客户端定义格式；改格式须带版本号并保证旧备份可读。
- 备份传输走 R2 绑定；R2 免费额度（10GB 存储）足以容纳 12 份个人数据。
- 相关实现：`apps/worker/src/backups.ts`、`apps/worker/src/api.test.ts`、`apps/web/src/domain/transfer/backup.ts`、`apps/web/src/store/backupRunner.ts`、`scripts/backup-restore.mjs` 及对应测试。
