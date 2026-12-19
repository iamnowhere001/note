# ADR-0002 · `changes` 追加式永不裁剪；`minCursor` 只为 P2 预留

状态：采纳（2026-12-19）

## 背景
多设备增量拉取依赖单调递增的 `changes.seq` 游标。若裁剪历史变更，落后设备会被迫全量重拉或漏数据；但个人笔记数据量小，长期保留成本可接受。

## 决策
- `changes` 行只追加、永不删除/裁剪；seq 单调递增。
- pull 响应始终携带 `minCursor`（当前固定为 0），客户端按 `nextCursor` 前进并持久化到 `meta.cursor`。
- 服务端清理（软删到期、孤儿附件）不删除 `changes`；被物理清理的卡片通过 `note_revisions`/`notes` 缺席让迟到写得到 `gone` + 冲突副本。

## 备选与否决理由
- 定期裁剪 `changes` + 快照压缩：P2 备选（`minCursor` 已预留语义），P0 不做，避免同步正确性被压缩逻辑拖累。
- 逻辑删除 `changes`：游标空洞仍需要额外协议，收益不足。

## 后果
- D1 中 `changes` 随编辑线性增长；个人规模（数万次编辑）远低于 500MB 上限。
- 未来做压缩时必须先改协议/测试并新增 ADR；`minCursor > cursor` 时客户端需触发首次同步流程（P2 实现）。
- 维护任务不得对 `changes` 执行 DELETE（`maintenance.ts` 注释与测试锁定）。
