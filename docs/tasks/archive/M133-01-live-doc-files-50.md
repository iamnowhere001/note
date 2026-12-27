# M133-01 · 活文档文件数预算上调至 50 个（已获用户批准）

档位：S（仅改一处守卫阈值 + 文档数字；按用户明确指示执行，建卡留痕）
何时读我：追溯活文档文件数上限为何从 30 调到 50、或再调该阈值前。上游：M129-01 行数调到 7200 后活文档文件数仍 30/30 顶格，新增 design 文档需先腾位。

## 背景与授权
- 现状：活文档 30 个 / 上限 30（行数约 6200 / 7200 有余量）。
- 授权：2026-12-27 用户明确指示「活文档文件数，批准把文件数上限也上调到 50」，据此修改守卫阈值。

## 改动范围
- `scripts/verify/docs-facts-lib.mjs`：`LIVE_DOC_LIMITS.files` 30 → 50。
- `docs/commands.md`：`verify:docs-facts` 说明同步为 ≤ 7200 行 / ≤ 50 个。
- 未改：行数上限（7200）、单文件体量上限、其它任何守卫；不挪动既有文档。

## 非目标
- 不为凑数新建文档；不归档 / 合并旧设计文档。

## 验收标准（可测）
- [x] `LIVE_DOC_LIMITS.files === 50`，`docs/commands.md` 数字同步。
- [x] `pnpm test:docs-facts` 通过。
- [x] `pnpm verify:docs-facts` 与 `pnpm verify` 通过。

## 实际改动与偏差


- 仅两处数字改动 + 本卡；无行为变化。

## 验收证据
- `pnpm test:docs-facts` 6 pass。
- `pnpm verify:docs-facts` DOCS_FACTS_OK。
- `pnpm verify` VERIFY_OK。
活文档文件数上限 30→50（用户批准）；commands.md 同步；行数上限仍 7200
