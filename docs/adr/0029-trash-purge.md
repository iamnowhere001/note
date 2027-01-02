# ADR-0029 · 回收站彻底删除：`note.delete` 协议操作与服务端物理删除

状态：采纳（2026-12-22）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

M6-08 给回收站加了到期倒计时与就地二次确认，但「永久删除」只对本机新建、从未上传过的卡片可用（`neverSynced`）：已同步的卡片在服务端以 `deleted_at` 墓碑保留 30 天，由维护任务物理清理。产品与参考体验要求回收站对**所有**卡片都能「彻底删除」，并新增「清空回收站」。只删本地会让已同步卡片在下次快照 / 其他设备上复活，不是真正的彻底删除；因此需要一条从客户端到服务端的物理删除语义。

## 决策

1. **协议新增操作 `note.delete`（加法，不升协议版本）**
   - `mutationSchema` 新增分支：`{ mutationId, type: 'note.delete', noteId, baseRev, editSeq?, clientAt? }`，无 payload。
   - 保持 `PROTOCOL_VERSION = 3`：旧客户端不会发送 `note.delete`；新服务端下发 `op: 'delete'` 且不带 `note` 快照时，旧客户端按既有 `change.note` 判空直接忽略，不报错。
   - 新客户端 + 旧服务端：`note.delete` 校验失败返回 `invalid`；客户端把卡片从待发快照**放回回收站**（仍带原 `deletedAt`，30 天后照常清理）并提示「升级服务器后可再试」，不静默丢内容。
2. **服务端裁决（Worker `push-plan.ts` / `pull.ts`）**
   - 幂等：同一 `mutationId` 重试返回 `duplicate`（`note: null`）；换新 id 再删仍返回 `applied`（主表已无行时只记 `mutation_results`）。
   - 物理删除：删除 `notes` 行与 `note_revisions`，把该卡片的附件 `note_id = NULL, detached_at = now`（交由维护任务清理 R2 对象）；写入 `changes` 行 `op = 'delete', rev = existing.rev + 1`，整批仍在单次 `db.batch` 原子提交内。
   - 冲突保护：若远端卡片仍在使用（`deleted_at IS NULL`）且 `rev !== baseRev`（另一台设备已把它恢复并修改），**不删除**，返回 `conflict` + 远端快照；客户端以远端为准把卡片放回时间线并提示「已在另一台设备恢复」。远端仍在回收站（`deleted_at` 非空）或 `rev === baseRev` 时直接删除。
   - `pull` 对主表已无行的 `op='delete'` 变更下发 `{ seq, entityType:'note', entityId, op:'delete', rev }`（无 `note` 字段）；`snapshot` 天然不再包含该卡片；维护任务对 30 天到期的旧墓碑逻辑不变。
3. **客户端待发队列与本地库**
   - `PendingMutation` 增加可选 `kind?: 'put' | 'delete'`（缺省 `put`）；`delete` 仍保存卡片快照作为 `payload`，用于旧服务端降级时原样放回回收站。
   - 本地库迁移 **v5**：`ALTER TABLE pending_mutations ADD COLUMN kind TEXT NOT NULL DEFAULT 'put';`（`packages/db/src/local.ts` 与 Rust `migrations.rs` 同步，parity 测试与契约测试覆盖）。
   - `SyncEngine.purgeNote(id)`：本地立即删除；`neverSynced` / `serverRev === 0` 的卡片只删本地；其余登记一条 `note.delete` 待发并计入 `remainingDirty` 与顶栏「待同步」。
   - push 批处理与普通写入共用 `pushLimit`：先排 `delete` 待发，再排 dirty 卡片与设置。
   - 回执：`applied` / `duplicate` / `gone` 清掉待发；`conflict` 以远端快照恢复并通知 `restored`；`invalid` 用待发快照放回回收站并通知 `purgeUnsupported`。
   - 拉取：`op='delete'` 且无快照时，本地**干净**副本直接删（含同卡过滤掉待发的 `delete`）；本地有未同步改动则保留，等推送时按 `gone` 生成冲突副本；本地有待发 `delete` 时忽略旧快照，避免旧页把卡片复活。
   - 回执清理只删 `mutationId` 与当前待发一致的行，避免在途 `note.put` 回执误删用户刚点的 `delete` 待发。
4. **回收站界面（`TrashView` / `MemoCard` trashMode / `TrashMenu`）**
   - 卡片元信息在回收站改为「删除于 YYYY-MM-DD HH:mm:ss」（精确到秒，`title` 仍给完整中文日期），后接到期倒计时；剩余 ≤ 1 天标红提示。
   - 每张卡片（含封存中的时间胶囊）右上角收敛为「…」菜单：恢复 / 彻底删除（危险项带分隔线）；桌面端在回收站常显「…」，不再等悬停。
   - 单卡彻底删除走卡片内联确认条「彻底删除后不可恢复，确定吗？」+ 取消 / 确认彻底删除；焦点默认落在**取消**，`Esc` 取消并焦点回到「…」；不再区分 `neverSynced`。
   - 页头右侧「清空回收站」：点击展开确认条「确定清空回收站中的 N 张笔记吗？清空后不可恢复。」+ 先不清理 / 确认清空；焦点落在「先不清理」，`Esc` 取消，列表变空时自动收起；清空后直接进入空态并补一行去向说明。
   - 不新增成功类 Toast（E9）：破坏性操作的结果由列表即时变化与空态反馈；只有跨设备恢复 / 旧服务器降级这类「用户意料之外」的结果才用 Toast 说明。

## 后果

- 服务端彻底删除会留下 `changes` 里的 `op='delete'` 墓碑用于其他设备增量拉取，随后由既有 changes 裁剪与 30 天保留策略清理；D1 行与 R2 附件对象在删除时即释放。
- 旧客户端（协议 v3 但未升级）会忽略 `op='delete'`，回收站里可能残留一张无法恢复的幽灵卡片；恢复它会在下一次推送时得到 `gone` + 冲突副本，内容不会静默丢失。
- 冲突策略是「远端仍在用则保留远端」：另一台设备在删除方离线期间恢复了卡片时，彻底删除不会生效并会明确告知，而不是强行删除。
- 本地库 schema 升到 v5，桌面端升级时会按既有迁移备份策略自动备份旧库。