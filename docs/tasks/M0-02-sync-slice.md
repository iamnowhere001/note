# M0-02 · 同步纵向切片（Worker API + 客户端状态机 + 双设备收敛）

何时读我：实现/评审此卡时。上游：v3.0 §5.7、§6.3–§6.8、ADR-0002、ADR-0006；依赖：M0-01。

## 目标
实现一条完整可用的同步链路：Hono Worker `/api/v1/*`（鉴权、push、pull、设置、文件、备份、维护、设备、me）与 `@note/sync` 客户端状态机（push/pull、自适应批量、冲突/清理/非法回执应用），并用集成测试证明两台设备最终收敛。

## 非目标
不做服务端搜索/标签/派生数据；不做实时推送（轮询即可）；不做附件字节在客户端的分片上传 UI；不改动已锁定的默认批量 3/50。

## 验收标准（可测）
- [x] `pnpm --filter @note/worker exec vitest run` 全绿：CAS 冲突裁决、幂等 `duplicate`、`gone` + 冲突副本、软删/清理、pull 游标分页、CORS/OPTIONS、协议头 426、附件 R2、备份分片、维护、设备撤销。
- [x] `pnpm --filter @note/sync exec vitest run` 全绿：applied/merged/conflict/gone/invalid/retry、push 期间并发编辑不覆盖、重试复用 mutationId、批量 3+2、pull 跳过 dirty、旧 revision 不回退、设置同步、自适应减半与恢复、每日维护节流、401/426 映射。
- [x] `apps/worker/src/engine.integration.test.ts`：两台设备编辑同一卡片后收敛（冲突原卡 rev = remote.rev + 1，副本 rev 1）；清理后迟到写得到 `gone` 且保留冲突副本；设置跨设备同步。
- [x] `changes` 永不裁剪；服务端 schema 无 FTS/标签表/user_id（`pnpm verify:guards` 拦截）。
- [x] `pnpm test:sync` 与 `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/worker/src/{app,push,setting,adjudicate,pull,notes,auth,files,backups,maintenance,types,util}.ts`、`apps/worker/src/test/*`、`packages/sync/src/{store,engine,apply,errors,index}.ts`、`packages/sync/src/*.test.ts`、`packages/core/src/schemas.ts`。

## 估时 / 风险
≤ 1–2 个 Agent 工作轮；风险：Hono 5 类型、node:sqlite 对 D1 API 的模拟差异、冲突副本的 `conflictOf` 语义。

## 实际改动与偏差
- 2026-12-19：完成 Worker + sync 引擎；`push.ts` 的 `handleSettingPut` 拆到 `setting.ts`，`apply.ts`/`errors.ts`/`test-fixtures.ts` 拆出以满足单文件 ≤ 400 行。
- D1 测试适配器用 `node:sqlite`（`src/test/node-d1.ts`），R2 用内存 `fake-r2.ts`；真实 Cloudflare 账号 CPU 实测见 M0-05。
- 同步回归共 39 个用例（sync 15 + worker 24），高于 §6.7 的 18 场景矩阵；矩阵逐条对照在 M0 报告中补全。
