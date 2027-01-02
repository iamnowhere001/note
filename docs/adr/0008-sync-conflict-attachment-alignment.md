# ADR-0008 · 同步冲突与附件合并对齐 v3.0 §6.4 / §6.7

状态：采纳（2026-12-19）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
M0-02 落地的状态机在「等待响应期间本地又编辑 + 回执为 conflict」时把更新后的编辑转移到冲突副本，并把原卡片覆盖为远端快照；附件集合合并则是「远端骨架 + 本地新增」，远端移除会覆盖本地保留。两者都与 v3.0 §6.4/§6.7 的「冲突副本保存已发出的本地版本、原卡片保留更新编辑」「一方删图另一方未删 → 保留引用（并集优先）」不一致。

## 决策
- `conflict` + `localEditSeq > pending.editSeq`：冲突副本（服务端按已发出的 mutation payload 生成）作为干净卡片落地；原卡片保留更新后的本地正文/置顶/删除/附件，`serverRev` 推进到远端新 rev，保持 `dirty = 1`，下一轮以新 `baseRev` 继续裁决。`localEditSeq <= pending.editSeq` 时原卡片与副本都干净落地。
- `mergeAttachments(base, remote, local)`：以 `remote` 顺序为骨架，再并入 `local` 中所有不在结果里的 id（含 base 中仍被本地保留的 id）；仅双方都移除的 id 才消失。合并后超过 9 张返回 `too_many`，由调用方退回文本冲突路径（原卡片带远端附件、冲突副本带本地附件）。
- 客户端 `createNote` 用 `normalizeClientCreatedAt` 夹紧 `createdAt`，`clientCreatedAt` 保留原始值（与服务端同一规则）。
- push 选批注入 `isAttachmentReady(attachmentIds)`：未就绪（附件未传完）的 dirty 卡片保持本地 dirty 但跳过，不阻塞同批其他卡片；就绪后下一轮自动入批。
- pull 响应 `minCursor > 本地 cursor` 且本地已有游标时清空本地数据并从 0 全量重拉（v1 恒为 0，预留 P2 快照压缩）。
- 批量自适应恢复阈值对齐 §6.3：连续 20 次成功 +1。

## 备选与否决理由
- 把在途编辑转移到冲突副本：会额外产生一张脏副本并让原卡片失去用户最新编辑，与规格冲突。
- 删除优先（任一方移除即移除）：会在「一方删图、另一方改正文」时丢引用，违反 §6.7。

## 后果
- 权威用例更新：`packages/sync/src/engine.push.test.ts`（conflict + 在途编辑）、`packages/core/src/merge.test.ts`（附件并集）、`apps/worker/src/sync.test.ts`（附件合并/删除场景）。
- 后续改动冲突语义必须同步更新本 ADR 与上述测试。
