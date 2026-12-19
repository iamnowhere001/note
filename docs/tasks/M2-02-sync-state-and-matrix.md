# M2-02 · 同步状态机对齐与 §6.7 场景矩阵

何时读我：实现/评审此卡时。上游：v3.0 §6.3–§6.8、ADR-0006；依赖：M0-02。

## 目标
把 `@note/sync` 与 Worker 的冲突/附件/拉取语义对齐 v3.0 §6.4/§6.7：修正 conflict+在途编辑、附件集合并集优先、客户端时钟夹紧、未上传附件卡片跳过选批、`minCursor` 清库重拉，并补齐 §6.7 缺失自动化场景。

## 非目标
不做实时通知（DO）；不做 `minCursor` 快照压缩（仅预留处理）；不改默认批量 3/50 协议。

## 验收标准（可测）
- [ ] ADR-0008 记录语义对齐；`apply.ts`：conflict 且 `localEditSeq > editSeq` 时冲突副本保存「已发出本地版本」且干净落地，原卡片保留更新后的本地编辑、`serverRev` 推进到远端 rev、保持 `dirty=1` 下轮继续裁决。
- [ ] `mergeAttachments` 并集优先（一方移除、另一方未移除保留引用），超过 9 张退回冲突；核心与 Worker 测试更新。
- [ ] 客户端 `createNote` 用 `normalizeClientCreatedAt` 夹紧 `createdAt`，`clientCreatedAt` 保留原值。
- [ ] push 选批跳过附件未就绪卡片（注入 `isAttachmentReady`），就绪后下一轮入批；普通卡片不被阻塞。
- [ ] pull 遇到 `minCursor > cursor` 清空本地并从 0 全量重拉；分页中断后游标续传；空库重新登录全量拉回。
- [ ] §6.7 缺失用例补齐：同 mutation 重试 3 次、提交后响应丢失、请求中 1102 被杀、并发同 baseRev、在途编辑 + conflict、双方加图/删图、首次同步中断续传、本地库重建全量拉回、未上传附件跳过、旧协议 426 不写数据。
- [ ] `changes` 永不裁剪、维护后重放不复活旧卡片；`pnpm verify` 全绿。

## 涉及文件（预期）
`docs/adr/0008-*.md`、`packages/core/src/merge.ts`、`packages/core/src/merge.test.ts`、`packages/sync/src/{engine,apply,store,test-fixtures}.ts`、`packages/sync/src/*.test.ts`、`apps/worker/src/{sync,api,engine.integration,fault}.test.ts`、`apps/web/src/...`（附件就绪注入）。

## 估时 / 风险
≤ 2 个 Agent 工作轮；风险：状态机语义变更需同步改旧测试；故障注入要避免污染 Node D1 连接。

## 实际改动与偏差
（完成后追加 ≤ 3 行）
