# M11-01 · Web 与 macOS 桌面端性能体验优化（快照复用、渐进时间线、桌面批量写入）

何时读我：实现/评审此卡或复跑性能基准时。上游：v3.0 §8 性能预算、`docs/product/invariants.md`；依赖：M9-01、M10-01。

## 目标

让 1 万张卡片的时间线更快首屏、可交互，编辑/置顶/删除/同步不再反复克隆全部卡片或重算整棵标签树；桌面端本地写入合并 IPC 与事务，导入快照不逐条保存点，索引维护避免全表孤儿扫描。保持既有的 `data-note-id`、`#/note/:id` 定位、编辑/菜单/键盘可达与所有现有行为。

## 非目标

不改协议版本、SQLite schema 或同步状态机语义；不新增运行时依赖；不做会卸载卡片的虚拟列表（保留既有 DOM 定位与无障碍语义）；不改 `scripts/verify/*` 阈值与测试断言。

## 验收标准（可测）

- [x] `store/mirror-store.test.ts`：只读快照复用未变化卡片对象，写入只失效被改卡片；`listNotes()` 仍返回隔离克隆。
- [x] `store/store-desktop.test.ts`：同一事件循环内多次写入合并为一次 `db_exec_batch` IPC 并保持顺序；失败/配额事件不丢；后续批次继续。
- [x] Rust/TS 契约：`apply_ops` 批量结果与逐条 `apply_op` 等价；导入快照/更新/删除后搜索、标签与历史清理正确；旧标签清理不误删共享标签。
- [x] `App.tsx` 分钟时钟无胶囊时不重算 `visible/tags/tagTree/stats/mentionNotes/relatedPool`；无 clone 的 `shownNotes`；卡片与列表 memo 化；`MemoCard` 非编辑态不做全文字素解析，关联偏好全局订阅。
- [x] 1 万卡时间线渐进渲染首屏且保留 `.memo-item`、`data-note-id`、`#/note/:id` 定位；`pnpm test:bench` 记录改善后数字（目标 reload→ready 明显低于基线 5496ms，搜索 P95 < 100ms）。
- [x] `pnpm verify` 全绿，首屏 JS ≤ 200KB / CSS ≤ 15KB。

## 涉及文件（预期）

`apps/web/src/{App.tsx,components/MemoList.tsx,components/MemoCard.tsx,components/MemoMenu.tsx,components/rich/RichContent.tsx,components/RelatedPrefs.tsx,store/mirror-store.ts,store/store-desktop.ts,store/web-store.ts,domain/notes/view.ts,styles/cards.css}`；`packages/local-db/src/{local-db.ts,migrate.ts,tags-index.ts}`；`packages/local-db/rust/src/{db.rs,lib.rs,types.rs}`；`apps/desktop/src-tauri/src/lib.rs`；对应测试与任务卡/README。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：渐进挂载与 E2E/视觉快照、深链定位冲突；CSS 预算已顶满；Rust 批量事务需保持逐条失败语义。

## 实际改动与偏差

完成：本地镜像只读快照复用于未改卡片；App 以按日/胶囊时钟稳定派生并去掉全量克隆与重复排序；MemoCard/MemoList 按需解析、memo 化、全局智能开关订阅与 60 张渐进追加（保留 data-note-id 与深链 focusId 首帧渲染）；桌面端合并同事件循环写入为 db_exec_batch + Rust apply_ops 单次外层提交，孤儿标签只清理本次改动候选。基准：1 万卡 reload→ready 5496→912ms、滚动 60.1fps/0 长帧，2 万卡搜索 P95 18.7ms（<100ms 门限）；首屏 JS 184.0/200KB、CSS 15.0/15.0KB，pnpm verify、E2E 15 项（2 skipped）与 cargo check 全过。
