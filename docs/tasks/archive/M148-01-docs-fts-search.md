# M148-01 · 文档全文搜索接入搜索浮层（docs_fts + 文档分组）

档位：L（跨 `packages/core` 查询/片段纯函数、`packages/local-db` FTS 查询、Web store 传输协议与搜索浮层 UI；实现 ADR-0050 / 设计文档 P0 已定的搜索能力，不改数据模型与同步协议）
何时读我：改 `docs_fts` 维护/查询、搜索浮层「文档」分组或本地 store 搜索传输前。上游：`docs/adr/0050-knowledge-base-docs-data-sync.md`、`docs/design/knowledge-base-docs.md` §搜索。

## 目标
- 接上已建好的 `docs_fts`：`LocalDb.searchDocs(query)` 用 FTS5 bigram 召回 + 归一化后过滤，中文 1–2 字可搜，结果与内存暴力匹配一致；只返回未删文档且所属知识库未删。
- 搜索浮层新增「文档」分组（知识库图标 + 名称、文档标题、去 Markdown 命中片段 `<mark>`），带 `#标签` / `has:image` / `is:pinned` / `after:` / `before:` 等卡片筛选语法时隐藏；点击或零笔记命中时回车打开对应文档。
- localStorage 回退与桌面端（transport 无文档搜索）使用同一套纯函数暴力搜索兜底；不联网。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 核心纯函数：文档查询解析（筛选语法隐藏）、字段归一化计分、内存搜索、命中片段 | `packages/core/src/docs-search.ts`、`docs-search.test.ts` | `pnpm --filter @note/core exec vitest run src/docs-search.test.ts` | — |
| 2 | LocalDb 文档 FTS：`docs_fts` 召回 + 后过滤 + 未删过滤 + 排序 | `packages/local-db/src/docs-search.ts`、`local-db.ts`、`index.ts`、`docs-local.test.ts` | `pnpm --filter @note/local-db exec vitest run src/docs-local.test.ts` | 1 |
| 3 | Web 传输协议与 store：`searchDocs` 消息、worker client/store、mirror 与 localStorage 兜底 | `web-store.ts`、`sqlite-protocol.ts`、`sqlite-worker.ts`、`worker-client.ts`、`mirror-store.ts`、`store-sqlite.ts`、`store.ts`、`localSearch.ts` | `pnpm --filter @note/web typecheck` + `pnpm check` | 2 |
| 4 | 搜索浮层文档分组与接线 | `SearchOverlay.tsx`、`App.tsx`、`copy.ts`、`e2e/search-docs.spec.ts` | `pnpm exec playwright test -c e2e/playwright.config.ts search-docs.spec.ts` | 3 |
| 5 | 全量质量门与收尾 | 文档 / CHANGELOG / 任务卡 | `pnpm verify`、`pnpm verify:full` | 4 |

## 非目标
不改 Rust LocalDb（桌面端走内存镜像兜底搜索，结果一致；Rust parity 留待后续）；不改同步/备份/导出；不把文档结果并入笔记结果排序与 `searchResultSummary` 计数。

## 验收标准（可测）
- [x] `docs-search.test.ts`：空查询与 `#标签` / `has:image` / `is:pinned` / `after:` / `before:` 返回 null；中文 1 字 / 2 字 / 多字与多项词 AND 匹配；已删文档与已删知识库不返回；片段去 Markdown 并围绕命中截取。
- [x] `docs-local.test.ts`：`searchDocs` 走 `docs_fts`，标题与去 Markdown 正文可搜，更新后旧词失效、新词可搜，已删文档 / 库与卡片筛选语法排除。
- [x] 搜索浮层显示「文档」分组（知识库名 + 图标、标题、命中 `<mark>` 片段），笔记结果与排序保留；带 `#标签 睡眠` 时文档分组隐藏；单字「眠」可命中。
- [x] 点击文档结果关闭浮层并打开 `#/docs/<kb>/<doc>`，页面渲染标题与正文（`e2e/search-docs.spec.ts`）。
- [x] 首屏 JS 仍在 240 KB 预算内（239.8 KB）；`pnpm check`、`pnpm verify`、`pnpm verify:full` 通过。

## 实际改动与偏差


- 桌面端 Rust 查询与 `docs_fts` 尚未接：`MirrorNoteStore.searchDocs` 在 transport 无能力时回退 `searchDocsInMemory`，行为一致但不是 FTS；Web 主路径（sqlite-wasm）已实走 `docs_fts`。
- 搜索浮层键盘上下仍只在笔记结果间移动；文档项可 Tab 聚焦与点击，零笔记命中时回车直接打开第一个文档。
- 文档分组不参与主题保存 / 最近搜索计数（沿用现有 `searchResultSummary` 只统计笔记）。
- 首屏预算从 238.2 KB 升到 239.8 KB：文档搜索纯函数、协议与浮层分组进入入口闭包；后续可再拆懒加载。
- `SearchOverlay.tsx` 红线基线 412 行：拆出 `SearchDocsGroup.tsx`、`SearchNoteResults.tsx`、`useDocSearch.ts`，SearchOverlay 降至 395 行。

## 验收证据
- 单测：`packages/core/src/docs-search.test.ts` 6 passed；`packages/local-db/src/docs-local.test.ts` 9 passed；`pnpm check` 绿（全量 1241 单测通过）。
- E2E：`pnpm exec playwright test -c e2e/playwright.config.ts search-docs.spec.ts` 1 passed（睡眠 2 字命中文档分组、笔记同现、单字「眠」命中、`#健康 睡眠` 隐藏文档、点击打开文档）。
- 质量门：`pnpm verify` VERIFY_OK（12.4s，首屏 239.8 KB / 240 KB）；`pnpm verify:full` VERIFY_FULL_OK（194.1s，E2E 266 passed / 5 skipped，含 search-docs 与 ux-search-recent）。
接线 docs_fts 本地文档搜索：LocalDb.searchDocs + worker 传输 + 搜索浮层文档分组（知识库名/标题/高亮片段），卡片筛选语法隐藏，桌面与 localStorage 走纯函数兜底
