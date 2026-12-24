# ADR-0012 · 个人 API Token 与开放接口（capture / 只读最近 N 条）

状态：已废弃（2026-12-24，ADR-0048 下架连接令牌与开放接口；本文仅作历史决策追溯）

## 背景
M7-03 需要给 Shortcuts、Raycast、脚本与 Agent 一个稳定的写入/读取入口：`POST /api/v1/capture`（一条纯文本卡片，幂等、限流）与只读最近 N 条。约束：单请求仍守免费层 6ms CPU 预算；Token 可撤销；不引入运行时依赖；服务端不存派生数据。

## 决策
- **迁移 m0002（只增不改）**：新增 `api_tokens(id, name, token_hash UNIQUE, created_at, last_used_at, revoked_at, rl_window_start, rl_count)`；`apps/worker/migrations/0002_api_tokens.sql` 与 `packages/db/src/server.ts` 的 `m0002` 保持同一份 SQL。删除账号时一并清空 `api_tokens`。
- **Token 形态**：`note_pat_` + 32 字节随机（base64url）；服务端只存 `SHA-256(token)`，明文只在创建响应返回一次。管理接口（`GET/POST /api/v1/tokens`、`DELETE /api/v1/tokens/:id`）**只接受会话鉴权**，PAT 不能用于生成/撤销 Token（避免提权）；同时最多 10 个可用 Token，撤销是软删除（`revoked_at`）。Token 独立于设备/会话：撤销设备或改密不会连带撤销 PAT，需在设置里单独撤销。
- **开放接口鉴权**：`identifyApi` —— 请求头 `Authorization: Bearer note_pat_…` 只查 `api_tokens`（1 条 SELECT，不再走 sessions）；其余（Cookie / 桌面 Bearer）走现有会话 `authenticate`。两类身份都可以调用 `capture` 与 `notes/recent`。
- **写请求 Origin 例外**：非 GET 的 Origin 校验对所有请求保持原样，唯一例外是携带 `Bearer note_pat_…` 的请求（外部脚本天然没有 Origin；Token 不会被浏览器自动附带，跨站脚本仍需先拿到 Token 才能发出，且 CORS 预检不放行未知来源）。会话 Cookie / 桌面会话 Bearer 仍必须带合法 Origin（既有测试不变）。
- **协议版本**：不升 `PROTOCOL`（仍为 1），开放接口属于 `/api/v1` 的**只增**表面；继续要求 `X-Note-Protocol: 1` 头（统一由现有中间件校验，缺省 426）。错误体沿用 `{ error, message }`。客户端旧版本不受影响。
- **`POST /api/v1/capture`**：JSON `{ text: 1–10000 字（去首尾空白后非空）, idempotencyKey?: 1–128 字符, createdAt?: 正整数（走 `clampCreatedAt` 时钟夹紧） }`。
  - 写入与普通卡片同一套表：`note_revisions(rev=1)` + `notes` + `changes(op=upsert)`，在**一个 D1 batch** 内完成（与 push 单 mutation 同量级）；`last_device_id` 记为 `api:<tokenId>` 或 `dev:<deviceId>`。
  - 幂等：提供 `idempotencyKey` 时以 `capture:<key>` 作为 `mutation_id` 写 `mutation_results`；重复请求直接返回已保存回执（`200` + `duplicate: true` + 原 `note`），不新增卡片；并发主键冲突同样回读回执。不提供 key 则每次都新建（由调用方决定是否去重）。
  - 限流：按 Token 的固定 60 秒窗口，`CAPTURE_PER_MIN = 30`，窗口状态（`rl_window_start/rl_count/last_used_at`）在同一 batch 里更新，不增加查询轮次；超限返回 `429` + `retry-after` 秒数，不消耗写入。会话身份不额外限流（等同普通登录客户端）。
  - 响应：`201 { ok: true, note }`（note 与 pull 的卡片快照同形：`id/content/createdAt/clientCreatedAt/updatedAt/pinned/deletedAt/conflictOf/attachmentIds/rev`）。
- **`GET /api/v1/notes/recent?limit=N`**：默认 10、夹紧 1–30；只读未删除卡片，`ORDER BY created_at DESC, id DESC LIMIT ?`（命中 `idx_notes_created`），返回 `{ notes: [{ id, content, createdAt, updatedAt, pinned, attachmentIds, rev }], limit }`；不做游标分页（需求只是「最近 N 条」）。
- **CPU 预算**：capture 为 1 次鉴权 SELECT + 1 个 batch（4–5 条语句），recent 为 1 次鉴权 SELECT + 1 次索引查询；与 `push(1)` 同级，低于 `LIMITS` 实测口径（`docs/reports/M0.md`），不新增服务端计算/派生数据。

## 备选与否决理由
- 新增独立 `api_events`/限流表或 Durable Objects：免费层无 DO，多一张表多一次写入；把窗口计数放在 Token 行上最省。
- 用 JWT 无状态 Token：无法即时撤销，违背「Token 可撤销」。
- 把 capture 放进 push 通道（客户端伪造 mutation）：会把 PAT 变成全量同步凭证，权限过大。
- 要求外部脚本带 Origin / 升级协议版本：无收益且给快捷指令制造无谓摩擦；只增接口对旧客户端零影响。

## 后果
- 新增 D1 迁移 v2：旧实例需执行 `pnpm selfhost:upgrade`（或 `wrangler d1 migrations apply`）才能使用 Token 接口；未升级时相关接口会因缺表报错（登录/同步不受影响）。
- 单实例单账号下 `idempotencyKey` 是全局命名空间（前缀 `capture:` 与 push 的 `mutationId` 隔离）；`mutation_results` 仍按 90 天窗口由维护任务清理，超期后同一 key 会再次创建卡片。
- 语义锁定在 `apps/worker/src/tokens.test.ts` 的中文用例名。
