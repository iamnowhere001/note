# M44-01 · 回收站：清空、单卡彻底删除与删除时间

何时读我：改回收站视图（`TrashView`）、卡片回收站模式（`MemoCard` trashMode）、`TrashMenu`、`SyncEngine.purgeNote`、`note.delete` 协议或 Worker push/pull 删除语义时。上游：ADR-0029、体验不变量 E3/E9/E10、`docs/design/visual-system.md`；依赖：M6-08、M37-01。

## 目标

回收站对所有卡片（含已同步、含时间胶囊）提供「彻底删除」与「清空回收站」，并在每张卡片上补充精确到秒的「删除于」时间；同步层与服务端真正物理删除并通知其他设备，注意破坏性操作的确认、焦点、降级与空态细节。

## 非目标

不改 30 天自动清理保留期与其他维护任务；不改普通删除（移入回收站）与恢复语义；不升协议版本（`note.delete` 为加法）；不新增运行时依赖；不改设置页与导出导入格式（快照内的 pending 原样携带 `kind`）。

## 验收标准（可测）

- [ ] 回收站卡片显示 `删除于 YYYY-MM-DD HH:mm:ss` 与到期倒计时，剩余 ≤ 1 天有 `is-soon` 提醒；`formatDateTimeSec` 单测覆盖补零与秒。
- [ ] 卡片「…」菜单含「恢复 / 彻底删除」；「彻底删除」进入内联确认，焦点默认在「取消」，`Esc` 取消并回焦「…」，确认后卡片立即消失（时间胶囊同样可用）。
- [ ] 页头「清空回收站」展开确认条并说明数量与不可恢复；焦点在「先不清理」，`Esc` 取消；确认后列表清空并展示空态与去向说明。
- [ ] 已同步卡片彻底删除：`purgeNote` 本地立即移除并登记 `kind='delete'` 待发；`syncOnce` 推送 `note.delete` 携带 `baseRev`；网络失败保持同一 `mutationId` 重试；`duplicate` 视为成功。
- [ ] Worker：`note.delete` 物理删除 `notes` / `note_revisions`、解绑附件、写 `changes op='delete'`；重试幂等；远端已恢复且更新时返回 `conflict` 不删除；`pull` 下发无快照的 `op='delete'`；`snapshot` 不再包含。
- [ ] 客户端降级：旧服务端返回 `invalid` 时卡片放回回收站并提示；`pull op='delete'` 删除本地干净副本、保留未同步改动；待发 `delete` 不被旧快照复活。
- [ ] 本地库迁移 v5（`pending_mutations.kind`）TS 与 Rust 同步，待发 `delete` 往返保留；parity 与 Rust 契约测试通过。
- [ ] `e2e/trash.spec.ts` 覆盖删除时间、菜单确认/取消/彻底删除、清空确认/取消/空态与恢复；截图目检浅/深/移动。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）

`packages/core/src/schemas.ts`、`packages/db/src/local.ts`、`packages/sync/src/{engine,apply,store}.ts`、`packages/local-db/src/{state-repo,migrations-parity.test,local-db.test}.ts`、`packages/local-db/rust/src/{migrations,state,types}.rs`、`packages/local-db/rust/tests/contract.rs`、`apps/worker/src/{push,push-plan,pull,sync.test}.ts`、`apps/web/src/views/TrashView.tsx`、`components/{MemoCard,TrashMenu,Icon}.tsx`、`design/{copy,trashCopy,copyTemplates,copy.test}.ts`、`domain/notes/{view,view.test,trash}.ts`、`hooks/{useNoteActions,useSync}.ts`、`styles/views.css`、`e2e/trash.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0029-trash-purge.md`、`docs/design/visual-system.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：协议/同步/本地库迁移属红线改动（已按 ADR-0029 落档）；旧服务端降级与多设备冲突需靠单测固定语义；`copy.ts` 曾触及 600 行红线，本卡将回收站文案拆到 `trashCopy.ts`。

## 实际改动与偏差

完成：回收站卡片与时间胶囊显示「删除于 YYYY-MM-DD HH:mm:ss」+到期倒计时（≤1 天标红），右上角收敛为常显「…」菜单（恢复/彻底删除），单卡彻底删除走内联确认（焦点默认取消、Esc 取消并回焦），页头「清空回收站」展开带数量的不可恢复确认条（Esc 取消、变空自动收起），空态补去向说明；文案拆至 trashCopy.ts 守 600 行红线。
协议与同步：新增 note.delete（加法，不升协议版本）：Worker 物理删除 notes/note_revisions、解绑附件并写 changes op=delete，远端已恢复且更新时返回 conflict；pull 下发无快照删除变更；旧服务端 invalid 时卡片放回回收站并提示。本地库迁移 v5（pending_mutations.kind）TS/Rust 同步，engine.purgeNote + 拉取删除应用 + 待发不复活。
验证：core/sync/worker/local-db（含 Rust 契约）/web 单测与 pnpm verify 全绿（首屏 JS 186.4/200KB、CSS 14.9/15KB）；e2e/trash.spec.ts 3 例（含 axe）通过，浅/深/移动截图目检。偏差：无。
