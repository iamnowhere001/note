# ADR-0035 · 协议 v3 增量：单往返同步 `POST /api/v1/sync`

状态：采纳（2026-12-23，M60-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

协议 v3（ADR-0023）把一次同步拆成两个端点：`POST /api/v1/sync/push` 与 `GET /api/v1/sync/pull`。客户端 `SyncEngine.syncOnce` 因此维护两段循环：先 push 到清空或退避，再 pull 到 `hasMore=false`。两段循环各自有一套 401/426/429/5xx/网络异常分支与限额减半逻辑，且一次「有改动 + 远端也有改动」的同步至少需要 2 次往返。Quiet.md 的 `commit`/`changes` 以单次提交返回双方增量，复杂度明显更低。

## 决策

1. **新增 `POST /api/v1/sync`（纯加法，协议版本保持 3）**。请求体 `{ deviceId, after, limit?, mutations? }`：
   - `mutations` 可省略或为空数组（`≤ MAX_PUSH_LIMIT`）；服务端逐条 Zod 校验，非法条目仍按条返回 `invalid`，不拖累其它条目；
   - 服务端先执行 `handlePush`（有 mutation 时，整批原子 / CAS / 幂等语义完全复用），再执行 `handlePull(after, limit)`；push 返回 400/403 时直接透传，不再 pull；
   - 响应 `{ results, changes, nextCursor, hasMore, minCursor, reset?, limits }`：`results` 是 push 回执（无 mutation 时为 `[]`），其余字段与 `PullResponse` 相同。push 后立即 pull 保证客户端在同一响应里看到自己刚提交的变更（重复应用是幂等的）。
2. **保留旧端点** `/api/v1/sync/push` 与 `/api/v1/sync/pull`，复用同一套处理器；不维护第二份语义。
3. **客户端传输层收敛为 `sync` + `snapshot`**：`SyncTransport` 只留这两个方法；`httpTransport.sync` 在 `/api/v1/sync` 返回 404 时回退为「旧 push（有 mutation 时）+ 旧 pull」两次请求并合并为同一响应（兼容尚未升级的自部署 Worker，升级后自动走新端点）。
4. **`SyncEngine.syncOnce` 收敛为单循环**：每轮取一批出站（delete 待发 → dirty 卡片 → setting，合计 ≤ `pushLimit`）连同当前 cursor 发一次 `sync`；先应用 push 回执，再处理 pull 页（`reset` / `minCursor` 前进时清空本地、`cursor=0` 并重走快照）；仍有待发或 `hasMore` 时继续下一轮，否则结束。单次 `syncOnce` 最多 400 轮。
5. **失败语义不变**：网络错误 / 429 / 5xx → 本次尝试同时尝试减半 push 与 pull 限额并置 `needsRetry`；401 → `AuthError`，426 → `ProtocolError`；单条 `retry` 保留整批待发与同一 `mutationId`。

## 备选与否决理由

- **升协议 v4 并删除 push/pull**：会强制所有自部署实例与全部端侧同时升级；保留旧端点零成本（同一套处理器），升级可渐进，故不升版本。
- **只有在没有 dirty 时才 pull**：请求数会回到 N+M；每轮顺带 pull 一页使请求数为 max(N, M)，批量上传时也不增加额外请求。
- **服务端在同一个 SQLite 事务里 push+pull**：D1 的 `batch()` 只覆盖 push 的写语句，pull 是只读查询；push 先提交、pull 后读已满足「读到自己的写」，无需跨阶段事务。

## 兼容性与后果

- 协议版本仍为 3：老客户端无需改动；新客户端配老 Worker 经 404 回退；老客户端配新 Worker 走旧端点不受影响。
- CPU：一个 `/sync` 请求内顺序执行 push 与 pull，D1 查询数约为两者之和（push 预取 ≤5 读 + 1 batch，pull ≤3 读），仍低于每次调用 50 查询上限；单请求 CPU 约为旧单端点的 2 倍，客户端限流减半会在超限/429/5xx 时把批量降下来。
- `apps/web/src/api/api.ts`、`packages/sync`、`apps/worker` 与协议文档同步更新；不新增表、不改冲突裁决与状态机语义。