# ADR-0016 · 时间胶囊：协议 v2、`unlockAt` 全链路与到期前不可见

状态：采纳（2026-12-20，用户拍板升协议至 V2）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
M8-plan §3.3 评估的时间胶囊进入实施（M8-02）。它不是加密保险箱，而是「写一张给未来某天的卡片，到日子才出现在时间线」；需要改数据模型、同步协议与合并语义，且最怕到期前从某个读取面提前泄露。用户已拍板：**年度纸书不做；时间胶囊做并把协议升到 V2；补 M6-07；立即执行 M8-00。**

## 决策
1. **数据模型**：`notes` 与 `note_revisions` 增可空列 `unlock_at INTEGER`（毫秒时间戳，NULL = 普通卡片）；`NoteSnapshot.unlockAt?: number | null`、本地 `LocalNote.unlockAt`。服务端 D1 迁移 `0004_time_capsule.sql`；本地 TS/Rust 迁移 v4。版本历史另加本地表 `note_history`（本地迁移 v3）。
2. **协议 v2（强制升级）**：`PROTOCOL_VERSION = 2`、`PROTOCOL = 2`、`MIN_PROTOCOL = 2`；除 `/api/v1/health` 外，`X-Note-Protocol` 缺失或不为 `2` 一律 426 `protocol_unsupported`。理由：旧客户端不认识 `unlockAt`，会把封存胶囊当普通卡片显示，编辑回写时还可能丢掉解锁字段。所有同步入口（Web 与桌面端）统一读取 `PROTOCOL_VERSION`。
3. **可见性唯一口径（`packages/core/src/visibility.ts`）**：
   - `unlockAt` 为 null/缺省：普通卡片，始终可见；
   - `unlockAt <= now`：已到解锁时间，按普通卡片显示；
   - `unlockAt > now`：封存中（`isSealed`），在时间线、标签树与标签计数、搜索（含本地 FTS 与拼音派生）、主题视图、每日/每周回顾、随机漫步、热力图与统计、卡片联想、冲突处理台、回收站卡片正文、标签导出 Markdown 中**一律不可见**；`GET /api/v1/notes/recent` 的 SQL 也加 `unlock_at IS NULL OR unlock_at <= now` 防 PAT 泄露。
   - 管理入口 `#/capsules` 只显示锁定占位与解锁日期（可删除进回收站）；首页只显示「时间胶囊 · N 张封存中」按钮；不做到点推送/红点/提醒（守 E9）。
   - 本地备份/导出仍保留封存卡片（数据属于用户）；备份恢复沿用该字段。服务端仍存明文，与所有卡片一致；**不做加密**。
4. **日期语义**：输入台「时间胶囊」模式选择本地日期 `YYYY-MM-DD`，换算为**本地自然日零点**；必须严格晚于当前时刻（今天及过去不接受）。到期后自动成为普通卡片，按原 `created_at` 参与时间线排序（像一封旧信浮上来），不置顶、不提醒、不弹 Toast。
5. **合并与冲突（`packages/worker/src/adjudicate.ts`、`packages/sync/src/apply.ts`）**：`unlockAt` 与正文一样参与状态比较与复制；一方改动取改动方，双方都改且不同取**较晚**（更不易提前泄露；null 视为无约束）；冲突副本、清理后迟到写（gone）分支、push payload、revision/capture 全链路携带。
6. **版本历史（M6-07，随本次一并补齐）**：
   - 本地迁移 v3 新增 `note_history(id, note_id, content, saved_at)`；每次编辑正文且内容变化时，把**编辑前**的正文写入历史（`SyncEngine.editNote` → `store.recordHistory`），每张卡片保留最近 30 条；置顶/删除/改 `unlockAt` 不记历史。删除卡片（彻底删除）时清理其历史；`clearAll` 一并清空。
   - **仅本机**：历史不参与同步、不参与备份/导出（保持简单与隐私）；Web（OPFS/LocalStorage 两套存储）与桌面端（Rust LocalDb + Tauri `db_history` 命令）都在本机持久化。冲突副本/远端覆盖不写历史；弹窗标题下明示「仅保存在这台设备」。
   - 卡片「…」菜单新增「历史版本」入口（非只读、非回收站视图），弹窗展示当前版本与按时间倒序的旧版本，可一键恢复；恢复走普通编辑，会把当前正文再存为一条历史，因此可反悔。空态文案说明改过一次后才会出现历史。
   - 「那年今日」：纯函数 `onThisDayGroups(notes, now)` 只取往年（年份 < 今年）同月同日、未删除的可见卡片，按年份从近到远分组、组内按创建时间从新到旧；首页有内容时显示「那年今日 · N 张」轻提示按钮，进入 `#/onthisday` 复用 MemoList/MemoCard；无提醒、无红点。
7. **本地存储通道**：Web 存储协议增加 `putHistory` 操作与 `history` 查询；桌面 Rust `StoreOp::PutHistory`、`record_history` / `list_history`、`Job::History`；`MirrorNoteStore.listHistory` 合并主线程缓存与持久层。

## 与 M8-plan / ROADMAP 文字的偏差
- M8-plan 提到「按需单独拍板到期后排序」：采纳原 `created_at` 排序（写入 ADR 与任务卡，不改时间线排序算法）。
- M8-plan 提「先在守卫里加部署包新鲜度检查（可选，需批准）」：本次未获批，未修改 `scripts/verify/*`；仅在 M8-00 手工核对 deploy 与源目录一致。
- M8-plan 验收里的迁移编号写 0001–0003；本卡新增时间胶囊迁移 `0004_time_capsule.sql`，故 deploy/migrations 实际为 0001–0004。
- 版本历史采用「本机编辑历史」而非服务端 revision 历史：服务端仅保留当前 revision，历史只存放在产生编辑的设备上，弹窗内明确标注。

## 后果
- 协议 v2 使旧客户端被 426 拒绝并提示升级；自部署实例必须先 `pnpm selfhost:upgrade`（或 `wrangler d1 migrations apply --remote`）应用 0004 迁移，再部署新 Worker。
- 新增可见性口径后，任何新读取面都必须从 `visibleNotes`（App 层已统一过滤）取数，或显式调用 `isUnlocked`；后续评审按本 ADR 检查。
- 本地库升级到 v4（TS 与 Rust 一致）；旧本地库打开时自动迁移，升级前 Rust 侧沿用 `.bak` 备份策略。
- 时间胶囊内容在到期前不在任何读取面出现，但仍存在于本机库与服务端同步数据中，适合「给未来的自己一个惊喜」，不应用来存秘密。
