# M129-01 · 活文档总量行数预算上调至 7200 行（已获用户批准）

档位：M（触及 `scripts/verify/*` 阈值，已获用户明确批准）
何时读我：追溯活文档总量预算为何从 5600 行调到 7200 行、或再调该阈值前。上游：`docs/ROADMAP.md` 第三阶段扩写后活文档超预算；M127-01 / M128-01 审计结论落档需要余量。

## 背景与授权
- 现状：`docs/ROADMAP.md` 第三阶段扩写后活文档 6131 行，超 5600 行预算（M123 记档 6043，M127-01 6131；HEAD 基线即超）。
- 授权：2026-12-27 用户明确指示「上调阈值到 7200 行」，据此修改守卫阈值并在此卡写明。

## 改动范围
- `scripts/verify/docs-facts-lib.mjs`：`LIVE_DOC_LIMITS.lines` 5600 → 7200。
- `docs/commands.md`：`verify:docs-facts` 说明同步为 ≤ 7200 行 / ≤ 30 个。
- 未改：文件数上限（仍 30，当前活文档 30/30）、单文件体量上限（design 520 / architecture 450 / spec 1100 / 顶层 200）、任何其他守卫。

## 非目标
- 不删减 / 合并既有文档；不新增 design 文档（文件数仍封顶，需腾位或另行批准）；不调样式棘轮与首屏预算。

## 验收标准（可测）
- [x] `LIVE_DOC_LIMITS.lines === 7200`，`docs/commands.md` 数字同步。
- [x] `pnpm test:docs-facts` 通过（6 passed）。
- [x] `pnpm verify:docs-facts` 通过（活文档 6131 ≤ 7200）。
- [x] `pnpm verify` 通过。

## 实际改动与偏差


- 仅两处数字改动 + 本卡；文件数上限保持 30（活文档 30/30 已顶格），后续若新增 design 文档需先归档 / 合并旧文档或另行批准上调文件数。

## 验收证据
- `pnpm test:docs-facts`：pass 6 / fail 0。
- `pnpm verify:docs-facts`：`DOCS_FACTS_OK: ADR 59 篇、任务卡 活区 1 + 归档 238、文档体量上限 / 活文档总量预算与首屏声明一致。`
- `pnpm verify` 通过。
活文档总量行数预算 5600 → 7200（用户批准），commands.md 同步；文件数上限保持 30
