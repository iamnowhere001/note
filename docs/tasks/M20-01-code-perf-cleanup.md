# M20-01 · 代码深度优化（性能热路径 / 冗余清理）

何时读我：改同步轮询、镜像存储克隆、搜索/标签热路径、Worker 鉴权查询或清理重复工具函数时。上游：`docs/architecture/overview.md`、`docs/tasks/M18-01-engineering-quality-push.md`、`docs/product/invariants.md`。

## 目标
按「数据流最热处优先」做一轮可验证的代码深度优化：消除空闲同步每 15s 的全量深拷贝与重复刷新、降低镜像库克隆成本、收紧搜索/标签派生索引热路径、合并 Worker 鉴权查询，并清理确认无引用的重复工具与死代码。

## 非目标
不改同步协议、schema、状态机语义与 UI 行为；不新增运行时依赖；不改 `scripts/verify/*` 阈值；不动样式与文案；不做需要 ADR 的模型变更。

## 验收标准（可测）
- [x] `useSync` 空闲轮询不再调用会深拷贝全部卡片的 `listNotes()`；成功且无变更时不再触发 `refresh()`；成功路径只刷新一次。
- [x] `InMemoryStore` / `MirrorNoteStore` / `LocalStorageNoteStore` 使用浅拷贝 + `attachmentIds` 数组拷贝替代 `structuredClone`，隔离性测试（卡片与附件数组）保持通过。
- [x] `splitCardTags` 不再二次解析标签并缓存结果；`searchNotes` 兜底路径每个词只编译一次正则、正文只归一化一次。
- [x] 拼音搜索按卡片对象缓存派生索引、正文只归一化一次、正则预编译；编辑一张卡片后不重算其余卡片。
- [x] `local-db` 搜索消除纯标签/筛选查询的重复全表查询，预编译评分正则并缓存标签解析；与 Rust 契约测试保持通过。
- [x] Worker `authenticate` 用单条 JOIN 查询替代 3 次串行 D1 查询；鉴权/会话/设备/Passkey 测试全部通过。
- [x] 合并 3 处 `sha256Hex`、2 处 `startOfLocalDay`；删除确认无引用的 `revokeAttachmentUrl`、`snapshotOfState`、`applyLocalEdit`、`settingSnapshotOf` 等死代码。
- [x] `pnpm verify` 全绿，首屏预算不退化。

## 涉及文件（预期）
`apps/web/src/hooks/useSync.ts`、`apps/web/src/store/{mirror-store,store,web-store,localSearch}.ts`、`apps/web/src/domain/notes/{view,capsules}.ts`、`apps/web/src/domain/search/pinyin.ts`、`apps/web/src/domain/transfer/{hash,attachment-format,backup,export}.ts`、`packages/sync/src/store.ts`、`packages/local-db/src/search.ts`、`apps/worker/src/{auth,notes}.ts` 及对应单测。

## 估时 / 风险
≤ 1 个工作轮；风险：克隆改浅拷贝需保证 `attachmentIds` 同时复制（已有隔离测试兜底）；Worker JOIN 需与三张表字段逐一对应（鉴权测试兜底）；拼音/兜底搜索只做等价改写。

## 实际改动与偏差



（收尾时由 `pnpm close-card` 追加）
完成：useSync 空闲轮询不再克隆全量卡片、零变更不刷新且成功路径只刷新一次（引擎摘要补 reset 标记）；InMemory/Mirror/localStorage 改用 cloneNote/clonePending 浅拷贝并把 hasNotes 降为 O(1)；splitCardTags 去重不再二次解析并缓存，兜底/拼音/local-db 搜索预编译正则且正文只归一化一次，拼音按卡片对象缓存并可失效。
清理：Worker authenticate 3 次串行 D1 查询合并为单条 JOIN；合并 3 处 sha256Hex 与 2 处 startOfLocalDay；删除无引用的 revokeAttachmentUrl / snapshotOfState / applyLocalEdit / settingSnapshotOf，收紧 5 个仅文件内使用的辅助函数导出。
验证：pnpm verify 全绿（guards/check/test:sync/test:contract/build/budget）；新增镜像附件数组隔离与拼音缓存失效回归断言；微基准 1 万卡片克隆 14.1ms→0.4ms（Node）。
