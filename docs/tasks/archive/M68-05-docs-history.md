# M68-05 · 文档本机版本历史：抽屉 + 就地 diff + 恢复

何时读我：实现/评审知识库文档本机版本历史（抽屉、差异、恢复、命名、删除）时。上游：`docs/design/knowledge-base-docs-experience.md` §5；`docs/design/knowledge-base-docs.md` §8.4、§10；依赖：M66-03（本机历史数据层）、M68-02（编辑器自动保存）。

## 目标

在文档阅读页「更多 → 历史版本」打开本机历史抽屉（右侧，窄屏底部）：按时间列出每条快照的字数变化（`+N / −M`）与首行预览，支持**命名**（只存本机 `entry.name`）、**单条删除**与空态说明；选中一条在正文区**就地显示只读差异**（段落级对齐 + 段内行级 LCS，纯函数放 `domain/docs/historyDiff.ts`，不引第三方 diff 依赖）；「恢复此版本」写入正文并刷新，且以**强制新快照**保留恢复前的当前版本（可再次恢复反悔）；「复制此版本」复制 Markdown 源。新增 `--diff-add` / `--diff-del` 派生令牌（浅深两套均过对比度测试 ≥4.5:1）。历史合并/裁剪规则沿用 `packages/core/src/doc-history.ts`（首条基线、60s 合并、30 条 / 2MB、稀疏化）。

## 非目标

不做跨设备历史同步与云端历史；不做逐字符级 diff；不记录文档结构操作（移动/置顶）进历史；不改同步协议；不新增运行时依赖。

## 验收标准（可测）

- [x] 「更多」菜单含「历史版本」；打开抽屉列出条目（时间、`+N / −M`、首行预览），空历史给一句说明。
- [x] 选中条目后正文区就地显示只读差异：新增行用 `+` 与 `--diff-add`，删除行用 `−` 与 `--diff-del`，无编辑入口；操作条提供「恢复此版本 / 复制此版本 / 返回当前文档」。
- [x] 恢复此版本写回标题与正文并刷新；恢复后旧版本仍在历史里，且恢复前版本作为新快照保留（可再次恢复反悔）。
- [x] 重命名只改本机名称并即时刷新；单条删除后列表减少且选中被清除。
- [x] 抽屉打开时 Esc 先取消选中再关闭；覆盖层打开时阅读快捷键（E 等）不生效。
- [x] 令牌 `--diff-add` / `--diff-del` 写入 `tokens.css`（浅/深）并经 `tokens.test.ts` 对比度校验；文案均取自 `docsCopy.ts`。
- [x] 测试：`historyDiff.test.ts`、`tokens.test.ts`、`docsCopy.test.ts`、`doc-history.test.ts`、`docs-local.test.ts`、`mirror-docs.test.ts` 通过；E2E `e2e/docs-history.spec.ts` 通过；`pnpm check`、`verify:guards`、`build`、`verify:budget` 通过。

## 涉及文件（预期）

`apps/web/src/domain/docs/{historyDiff.ts,historyDiff.test.ts,localActions.ts}`、`apps/web/src/components/docs/{DocPage.tsx,KbPage.tsx,DocHistoryDrawer.tsx,DocHistoryDiff.tsx,DocHistoryActions.tsx,useDocHistoryPanel.ts}`、`apps/web/src/design/{tokens.ts,tokens.test.ts,docsCopy.ts,docsCopy.test.ts}`、`apps/web/src/styles/{tokens.css,docs.css}`、`apps/web/src/store/{mirror-docs.ts,mirror-store.ts,local-storage-docs.ts,store.ts,sqlite-protocol.ts,sqlite-worker.ts}`、`packages/{core/src/doc-history.ts,local-db/src/doc-history-repo.ts,local-db/src/local-db.ts,sync/src/docs-store.ts}`、`e2e/docs-history.spec.ts`。

## 估时 / 风险

中等。风险：60s 合并窗口会让紧接着的「恢复」覆盖最新快照导致无法反悔（已用 `forceNew` 可选参数贯通内存/本地存储/SQLite 持久层解决）；E2E 需绕过 60s 合并窗口（用 Playwright `page.clock` 快进 61s 制造独立快照）。

## 实际改动与偏差



- 恢复语义：`updateDoc` 新增可选 `WriteCtx.forceHistory`，`recordDocHistory` / `appendDocHistory` / `addDocHistory` 增加可选 `forceNew`，恢复时强制追加新快照而不与最近一条合并，从而保留被覆盖前版本供再次恢复反悔。
- 为守住新文件 400 行上限，DocPage 新增逻辑拆到 `useDocHistoryPanel.ts` 与 `DocHistoryActions.tsx`；diff 渲染为只读段落块（修改段落内用行级 LCS），不引入第三方 diff 依赖。
- E2E 用 Playwright `page.clock.install()` + `fastForward(61_000)` 制造两条独立快照；`docs-editor.spec.ts` 在全量并行时偶发重挂载超时，单独复跑与 `docs-history` 同跑均通过。
历史抽屉/就地 diff/恢复与命名删除上线；恢复以 forceNew 新快照保留当前版本可反悔
