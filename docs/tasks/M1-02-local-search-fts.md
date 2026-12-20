# M1-02 · 本地搜索接入 FTS（bigram + 精确后过滤）

何时读我：实现/评审本地搜索时。上游：v3.0 §3.6、§5.5、ADR-0003；依赖：M0-06。

## 目标
搜索筛选语法解析下沉到 `@note/core` 供视图与 LocalDb 共用；`@note/local-db` 用 `notes_fts`（FTS5 bigram）召回候选，再做精确后过滤/筛选/打分，结果与暴力匹配一致；Web 搜索通过 SQLite Worker 调用本地 FTS。

## 非目标
不做服务端搜索（红线）；不改排序语义（分数降序、createdAt 降序、id 升序打破平局）。

## 验收标准（可测）
- [x] `packages/core/src/search.test.ts`：`parseSearchQuery` 解析 `#标签`、`#标签/*`、`has:image`、`is:pinned`、`after:/before:`。
- [x] `packages/local-db/src/local-db.test.ts`：固定样例 + 120 组随机查询，FTS 结果集合与顺序和暴力匹配完全一致。
- [x] `view.ts` 的 `parseQuery` 委托 `parseSearchQuery`；`SearchOverlay` 改为异步 `search(query)`，sqlite 走 Worker FTS，localStorage 回退走暴力匹配。
- [x] `pnpm test:contract` 全绿；`pnpm verify` 全绿。

## 涉及文件（预期）
`packages/core/src/search.ts`、`packages/local-db/src/search.ts`、`packages/local-db/src/tags-index.ts`、`apps/web/src/domain/notes/view.ts`、`apps/web/src/components/SearchOverlay.tsx`、`apps/web/src/store/sqlite-worker.ts`。

## 实际改动与偏差
- `notes_fts` rowid 与 `notes.rowid` 一一对应；`putNote`/`deleteNote` 在事务内同步重写 FTS 与 `tags/note_tags`（孤儿标签自动清理）。
- 浏览器冒烟验证 `睡眠 障碍` 经 Worker FTS 返回 1 条结果；2 万张卡片基准仍待落地（与 M1 非目标一致）。
