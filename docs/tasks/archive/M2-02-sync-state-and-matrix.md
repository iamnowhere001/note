# M2-02 · 同步状态机对齐与 §6.7 场景矩阵

何时读我：实现/评审此卡时。上游：v3.0 §6.3–§6.8、ADR-0006；依赖：M0-02。

## 目标
把 `@note/sync` 与 Worker 的冲突/附件/拉取语义对齐 v3.0 §6.4/§6.7：修正 conflict+在途编辑、附件集合并集优先、客户端时钟夹紧、未上传附件卡片跳过选批、`minCursor` 清库重拉，并补齐 §6.7 缺失自动化场景。

## 非目标
不做实时通知（DO）；不做 `minCursor` 快照压缩（仅预留处理）；不改默认批量 3/50 协议。

## 验收标准（可测）
- [x] ADR-0008 记录语义对齐；`apply.ts`：conflict 且 `localEditSeq > editSeq` 时冲突副本保存「已发出本地版本」且干净落地，原卡片保留更新后的本地编辑、`serverRev` 推进到远端 rev、保持 `dirty=1` 下轮继续裁决。
- [x] `mergeAttachments` 并集优先（一方移除、另一方未移除保留引用），超过 9 张退回冲突；核心与 Worker 测试更新。
- [x] 客户端 `createNote` 用 `normalizeClientCreatedAt` 夹紧 `createdAt`，`clientCreatedAt` 保留原值。
- [x] push 选批跳过附件未就绪卡片（注入 `isAttachmentReady`），就绪后下一轮入批；普通卡片不被阻塞。
- [x] pull 遇到 `minCursor > cursor` 清空本地并从 0 全量重拉；分页中断后游标续传；空库重新登录全量拉回。
- [x] §6.7 缺失用例补齐：同 mutation 重试 3 次、提交后响应丢失、请求中 1102 被杀、并发同 baseRev、在途编辑 + conflict、双方加图/删图、首次同步中断续传、本地库重建全量拉回、未上传附件跳过、旧协议 426 不写数据。
- [x] `changes` 永不裁剪、维护后重放不复活旧卡片；`pnpm verify` 全绿。

## 涉及文件（预期）
`docs/adr/0008-*.md`、`packages/core/src/merge.ts`、`packages/core/src/merge.test.ts`、`packages/sync/src/{engine,apply,store,test-fixtures}.ts`、`packages/sync/src/*.test.ts`、`apps/worker/src/{sync,api,engine.integration,fault}.test.ts`、`apps/web/src/...`（附件就绪注入）。

## 估时 / 风险
≤ 2 个 Agent 工作轮；风险：状态机语义变更需同步改旧测试；故障注入要避免污染 Node D1 连接。

## 实际改动与偏差
- ADR-0008 落地：`apply.ts` conflict+localNewer 保留原卡片更新编辑 dirty、副本保存已发出本地版本；`merge.ts` 附件并集优先并更新核心/Worker 用例。
- `engine.ts`：新建卡片时间夹紧、附件就绪过滤、`minCursor` 重置、批量恢复阈值 20；`halve/rampUp` 拆至 `limits.ts`；`store.ts`/`InMemoryStore`/`MirrorNoteStore`/`LocalDb` 增加可选 `resetLocalData`。
- 新增 `apps/worker/src/matrix.test.ts`（6 条）与 `engine.integration.test.ts` 墓碑重放/附件双设备用例；`engine.pull/push.test.ts` 补 minCursor、分页中断、全量拉回、附件跳过、时钟夹紧。
- 偏差：1102 中断以 D1 batch 第 2 条抛错模拟（请求返回 retry 而非进程级断连）；`minCursor` 仅预留清理重拉逻辑，v1 服务端恒为 0。
