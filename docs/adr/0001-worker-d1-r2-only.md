# ADR-0001 · P0 只用 Worker + D1 + R2；不引入 Durable Objects / Cron

状态：采纳（2026-12-19）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
项目面向个人自部署，硬约束是仅使用 Cloudflare 免费额度（不启用 Workers Paid）。免费层每请求 CPU 10ms（D1 查询执行与结果序列化计入），需要尽量少的产品面与运维面。

## 决策
P0 的后端只有三样：静态资源 + Hono Worker（`/api/v1/*`）、D1（关系状态与 `changes` 日志）、R2（附件与逻辑备份分片）。不引入 Durable Objects、Workers Cron、Queues、KV 等额外绑定。

## 备选与否决理由
- Durable Objects：实时通知（P1）未来可评估；P0 用客户端 15 秒可见轮询 + 手动同步已够，免费层下 DO 增加复杂度与成本不确定性。
- Cron Triggers：清理与备份改为 `POST /api/v1/maintenance/run`，由客户端每日最多触发一次（引擎侧 24h 节流），备份由客户端打包分片上传。
- 自建 VPS/Postgres：违背 BYOC 与零运维目标。

## 后果
- 客户端承担清理编排、备份打包、搜索与标签计算；Worker 只做鉴权、CAS、合并与存储。
- 若数据集长大到单请求 CPU 超限，只能调小批量上限（协议 `limits` 下发），不改协议。
- 新增任何绑定或服务端定时任务前必须新写 ADR 并说明免费层成本。
