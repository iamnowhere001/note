# ADR-0004 · 每周逻辑备份由客户端生成并分片上传 R2

状态：采纳（2026-12-19）

## 背景
免费层 Worker 无 Cron、CPU 极紧、内存 128MB；在服务端打包全库备份既不现实也容易被 10ms CPU 限制打断。用户需要能恢复整库逻辑备份，防止误操作/误删（D1 Time Travel 只有 7 天）。

## 决策
- 客户端（Web/桌面）每周生成一次逻辑备份：把卡片、设置、附件元数据等序列化为 JSON 分片，单片 ≤ 4MB，连同 manifest 通过 `/api/v1/backups/*` 分片上传到 R2。
- 备份路径 `backups/<manifestId>/...`；保留最近 12 份，旧备份由维护流程清理；`GET /api/v1/backups` 列 manifest，`DELETE /api/v1/backups/:id` 删除。
- Worker 只做鉴权、分片写入、列举与删除，不解析、不打包、不合并分片。
- 恢复方向（`backup:restore` 到空实例并比对计数）在 M4 演练脚本中落地。

## 备选与否决理由
- Worker Cron + 服务端 JSON 导出：免费层 10ms CPU 不可行且需要额外绑定，违背 ADR-0001。
- 只靠客户端手动导出：依赖用户记忆，容易过期；自动每周上传覆盖这一缺口。
- 直接用 D1 Time Travel：仅 7 天，且用户自部署的恢复流程依赖 Cloudflare 控制台。

## 后果
- 备份产物是客户端定义格式；改格式须带版本号并保证旧备份可读。
- 备份传输走 R2 绑定；R2 免费额度（10GB 存储）足以容纳 12 份个人数据。
- 相关实现：`apps/worker/src/backups.ts`、`apps/worker/src/api.test.ts`；客户端定时上传任务在 M2 落地。
