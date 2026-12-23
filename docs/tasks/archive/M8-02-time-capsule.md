# M8-02 · 时间胶囊（协议 V2 · 到期前全读取面不可见）
何时读我：实现/评审时间胶囊时。上游：`docs/M8-plan.md` §3.3、ADR-0016；依赖：M6-07 完成。

## 目标
输入台新增「时间胶囊」模式：选择未来的本地日期，写入后封存；到期前在所有读取面不可见（含搜索、统计、回顾、联想、冲突、服务端 recent），到期后自动按原写入时间成为普通卡片。同步协议升至 V2，服务端与本地 schema 增 `unlock_at`。

## 非目标
不做加密、不做定时推送/红点、不做服务端新通知、不做到期日排序；不改普通卡片交互与时间线布局；年底纸书按用户拍板不做。

## 验收标准（可测）
- [ ] `PROTOCOL_VERSION = 2`、Worker `PROTOCOL = 2`、`MIN_PROTOCOL = 2`；旧协议（1/0/缺失）返回 426（worker 测试更新并通过）
- [ ] 服务端迁移 `0004_time_capsule.sql` 给 `notes`/`note_revisions` 加可空 `unlock_at`；本地 TS/Rust 迁移 v4；push/pull/revision/conflict copy/capture 全链路携带字段
- [ ] `visibility.test.ts`：可见性口径与 `unlockAt` 合并（单边改动取改动方、双方都改取较晚）；`capsules.test.ts`：本地日期零点换算、今天/过去拒绝、可见/封存切分
- [ ] UI：输入台胶囊模式 + 日期校验；首页封存提示与空态；`#/capsules` 管理页只显示锁定占位/日期/删除；回收站封存卡片为锁定占位；标签、主题、回顾、每周、随机、统计、冲突、联想、搜索仅用可见卡片；标签导出 Markdown 不泄封存内容
- [ ] Worker `/api/v1/notes/recent` 过滤未到期胶囊；备份/导出保留封存字段
- [ ] `pnpm verify` 全绿；`deploy/` 刷新后包含 0004 迁移

## 涉及文件（预期）
`packages/core/src/{schemas,visibility,index}.ts`、`packages/db/src/{server,local}.ts`、`apps/worker/migrations/0004_time_capsule.sql`、`apps/worker/src/*`、`packages/sync/src/{store,engine,apply}.ts`、`packages/local-db`（TS+Rust）、`apps/desktop/src-tauri/src/lib.rs`、`apps/web/src/*`、`docs/adr/0016-time-capsule.md`

## 估时 / 风险
约 1–2 个 Agent 工作轮；风险：读取面多，App 层统一用 `visibleNotes` 过滤并在本地搜索结果与标签导出再兜底；旧客户端 426 需升级；自部署实例需先应用 0004 迁移再部署 Worker。

## 实际改动与偏差

完成：协议升至 V2（PROTOCOL_VERSION/PROTOCOL/MIN_PROTOCOL=2，旧客户端 426）；D1 迁移 0004 与本地 TS/Rust 迁移 v4 给 notes/note_revisions 加可空 unlock_at，push/pull/revision/冲突副本/清理迟到写/capture 全链路携带；core 新增 visibility.ts 统一 isUnlocked/isSealed 与 unlockAt 合并（双方改动取较晚）；Web 输入台新增「时间胶囊」模式与本地日期校验（仅未来、本地零点），App 统一用 visibleNotes 过滤时间线/标签/主题/回顾/每周/随机/统计/冲突/联想/搜索，首页封存提示、#/capsules 管理页锁定占位、回收站封存占位、标签导出过滤，Worker recent SQL 过滤未到期；备份/导出保留字段。测试：visibility/capsules/sync history 等新增，worker 协议测试更新并全过，pnpm verify 全绿；deploy 已含 0004。偏差：不加密、不提醒、到期按原 created_at 排序；历史仅本机。旧自部署实例需先应用 0004 迁移再部署 Worker。
