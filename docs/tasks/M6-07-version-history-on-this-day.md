# M6-07 · 版本历史界面 + 那年今日
何时读我：实现/评审此卡时。上游：ROADMAP §5 M6-07；依赖：M1-08 卡片菜单、M3-01 回顾。

## 目标
补齐 M6 最后一张卡：卡片「…」菜单新增「历史版本」，弹窗可查看本机保存的旧正文并一键恢复（每次正文变化保存编辑前版本，最多 30 条）；首页提供「那年今日」轻提示，`#/onthisday` 按年份展示往年同月同日写下的卡片。

## 非目标
不做服务端 revision 历史、不做跨设备历史同步、不做历史差异 diff、不做提醒/红点；不改正文排序、不改时间线卡片布局。

## 验收标准（可测）
- [ ] 本地 TS/Rust 迁移 v3 新增 `note_history`；TS/Rust SQL 一致（`migrations-parity.test.ts`、Rust contract 通过）
- [ ] `SyncEngine` 编辑正文且内容变化时保存编辑前正文（30 条上限），只改置顶/改期/同文不记；彻底删除卡片清理历史（`history.test.ts`）
- [ ] 卡片菜单出现「历史版本」（非只读/非回收站）；弹窗展示当前版本与按时间倒序旧版本，恢复后写回正文并提示；无历史有空态；Web 与桌面端均可用
- [ ] `onThisDay.test.ts`：只收往年同月同日未删除卡片、分组年份从近到远、组内时间从新到旧、空结果
- [ ] 首页有往年卡片时显示「那年今日 · N 张」入口；`#/onthisday` 路由与视图可返回时间线
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`packages/db/src/local.ts`、`packages/local-db/src/history-repo.ts`、`local-db.ts`、`state-repo.ts`、Rust `migrations.rs`/`types.rs`/`db.rs`/`state.rs`、`apps/desktop/src-tauri/src/lib.rs`、`packages/sync/src/{engine,store}.ts`、Web 存储通道与 `HistoryDialog.tsx`、`MemoMenu.tsx`、`onThisDay.ts`、`OnThisDayView.tsx`、`router.ts`、`App.tsx`

## 估时 / 风险
约 0.5–1 个 Agent 工作轮；风险：历史只在本机（换设备看不到），已按事实在弹窗标注；Rust 与 TS 本地库需同步迁移并做 parity 测试。

## 实际改动与偏差

完成：本地迁移 v3 新增 note_history（TS/Rust 一致，上限 30 条），SyncEngine 正文变化时把编辑前正文写入本机历史、彻底删除清理；MemoCard「…」菜单新增「历史版本」弹窗（当前版本 + 倒序旧版本 + 一键恢复，恢复走普通编辑可反悔），Web OPFS/LocalStorage 与桌面 Rust/Tauri db_history 均接通；新增 onThisDay.ts 纯函数、首页「那年今日 · N 张」轻提示与 #/onthisday 视图。测试：core/sync/web 新增 history、onThisDay、router 等用例，Rust contract 14 例、migrations parity V1–V4、pnpm verify 全绿（首屏 JS 172.2KB / CSS 14.0KB）。偏差：历史仅保存在产生编辑的设备、不参与同步/备份/导出（弹窗明示）；不做 diff 与服务端 revision 历史。
