# M66-02 · 知识库文档同步：Worker 新实体、能力协商与 SyncEngine 接入

何时读我：实现/评审知识库文档同步协议、Worker 读写与客户端同步引擎文档分支时。上游：`docs/design/knowledge-base-docs.md` §5–§6、§9；依赖：M66-01、ADR-0050。

## 目标

按 ADR-0050 落地文档域同步全链路：共享 mutation/快照协议类型、Worker push（`kb.put`/`doc.put`/`doc.delete`/`kb.delete`，CAS/冲突副本/附件绑定）、pull 能力协商与 512KB 字节预算、快照分页（一次性文档快照与续跑）、维护任务扩展；`packages/sync` 的 outbox/apply/engine 增加 kb/doc 分支（独立 `DocsStore` 端口），并覆盖新旧客户端混跑与冲突/快照/清理矩阵。

## 非目标

不做 Web 数据层/UI（M66-03 起）；不实现 `docs_fts` 写入与搜索（M69-01）；不做导出/导入/备份（M69-02）；不刷新 `deploy/migrations/`。

## 验收标准（可测）

- [x] 共享协议：`mutationSchema` 接受 4 种文档 mutation；`PushResult`/`PullChange`/`SnapshotResponse` 增加 kb/doc 快照字段；长度/枚举/限额拒绝走 `invalid`（`packages/core` 单测）。
- [x] Worker push：`kb.put`/`doc.put`/`doc.delete`/`kb.delete` 的 CAS、幂等、冲突副本（标题「（冲突副本）」、附件共享 id 并记账 `doc_id`）、软删胜出、gone、invalid、missing 全绿；`kb.delete` 库内有文档返回 conflict。
- [x] Worker pull 能力协商：缺省 `['note','setting']` 不返回 kb/doc 且游标仍越过文档变更；`nextCursor`/`hasMore` 按原始行计算；单页 ≤512KB 截断且保证前进。
- [x] Worker snapshot：`entities` 声明 kb/doc 时按 id keyset 分页返回 `knowledgeBases`/`docs`（含墓碑）与 `kbNextAfter`/`docsNextAfter`，512KB 预算；旧客户端请求形状不变。
- [x] 维护任务：清理 30 天文档墓碑、到期知识库及其文档并解除附件归属；孤儿附件 GC 检查 notes+docs 引用并集（含冲突副本共享引用）。
- [x] SyncEngine/outbox/apply：文档出站顺序（删除栅栏 → dirty kb → dirty docs 按 updated_at 与 200k 重量预算、大文档单批 → 卡片 → setting）、冲突/副本/gone/invalid/missing、拉取 kb/doc 与物理删、`kb.delete` 后本机 dirty 文档挂「已恢复的文档」、一次性文档快照/中断续跑/游标不丢。
- [x] `pnpm test:sync`、`pnpm test:worker` 新旧客户端混跑矩阵、`pnpm verify` 全绿。

## 涉及文件（预期）

`packages/core/src/{uuid.ts,schemas.ts,docs.ts,docs.test.ts}`、`packages/sync/src/{store.ts,docs-store.ts,outbox.ts,outbox-docs.ts,apply.ts,apply-docs.ts,docs-sync.ts,engine.ts,test-fixtures.ts,engine.docs.test.ts}`、`apps/worker/src/{entities.ts,docs-rows.ts,push-plan-docs.ts,push-plan-ops.ts,push-plan.ts,push.ts,pull.ts,snapshot.ts,sync.ts,app.ts,maintenance.ts,docs-sync.test.ts,docs-pull-snapshot.test.ts,docs-maintenance.test.ts,engine.integration.test.ts}`、本卡与索引。

## 估时 / 风险

大卡：按「协议+push → pull/snapshot/维护 → 客户端引擎+混跑」3 个 commit（同卡引用）交付，单 commit ≤30 文件 / 2000 行；风险：游标陷阱与 512KB 截断边界、冲突副本附件归属与 GC 引用并集、旧客户端兼容。

## 实际改动与偏差

- 实际 4 个代码提交：协议+push / pull+snapshot+维护 / core 首屏拆包修复 / SyncEngine+混跑（同卡 M66-02，ADR-0050）。
- core 将请求侧 Zod mutation 与文档常量拆出首屏路径（`mutations.ts`、`doc-constants.ts`、`uuid-schema.ts`），Web 首屏回落 199.5KB。
- `kb.delete` 广播恢复的 dirty 文档改用新 UUID 挂「已恢复的文档」重推，避免原 id rev1 撞 `changes` 唯一约束；`pnpm verify` 全绿（Worker 101 / sync 8 集成 + 60 单测）。