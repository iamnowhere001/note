# M160-01 · 文档预算归档瘦身（E1）

档位：M
何时读我：调整活文档预算、归档 `docs/` 旧设计或使用 `pnpm docs:budget` 时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E1；用户 2026-12-29 批准按方案落地（`A2-approved`）。

## 目标

把完成历史使命的设计 / 审计文档移入 `docs/archive/`（不占活文档预算），活文档从 6918 行降到 ≤ 5800 行（约 80%）；新增 `pnpm docs:budget` 列出总量占比、最大 10 篇与 90 天未改文档；在 `docs-facts-lib` 与 `docs/README.md` 写清「预算 ≥ 90% 禁止再上调，只能归档 / 合并 / 删减」。

## 非目标

不删除任何文档；不改产品规格 / ADR 正文决策；本轮不逐篇补「最近复核 YYYY-MM」头（留待下一批）。

## 验收标准（可测，每条须能指向证据）

- [x] 6 篇旧设计 / 审计 / 历史记录移入 `docs/archive/`：ai-shell-audit、thinking-tools-atlas-optimization、sync-friendliness-plan、recall-loop-review、agent-governance-review、agent-log-2026-12；迁入后内部相对链接仍可达
- [x] 全仓指向这些文档的相对链接同步改到 `archive/`（`docs/README.md`、`docs/ROADMAP.md`、ADR-0039、M94-01、2027 方案）
- [x] 活文档行数 ≤ 5800（`pnpm verify:docs-facts` 与 `pnpm docs:budget` 实测）
- [x] `pnpm docs:budget` 输出总量 / 预算占比、最大 10 篇、90 天未改文档
- [x] `docs/README.md` 与 `scripts/verify/docs-facts-lib.mjs` 规则说明写入「≥ 90% 禁上调，只能归档 / 合并 / 删减」
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

移动 6 篇 docs、`docs/README.md`、`docs/ROADMAP.md`、`docs/architecture/agent-governance-2027.md`、`docs/adr/0039-*.md`、`docs/tasks/archive/M94-01-*.md`、`scripts/docs-budget.mjs`（新）、`scripts/verify/docs-facts-lib.mjs`、`package.json`、`docs/commands.md`

## 规模 / 风险

约 15 文件 / 归档 1120 行；风险：归档卡片改一处链接（M94-01）仅为守卫可达，不动验收与尾注；移动不改内容决策。

## 实际改动与偏差

完成：6 篇旧设计 / 审计 / 历史记录移入 docs/archive/（1120 行），全仓相对链接改到 archive；活文档 6918 → 5797 行（81%）；新增 pnpm docs:budget；docs-facts 规则说明与 docs/README.md 写清 ≥ 90% 禁上调。
验证：pnpm docs:budget 5797/7200（81%）、verify:guards / docs-facts 通过、pnpm verify 15 步全绿。
偏差：未逐篇补「最近复核 YYYY-MM」头（留待下一批）。
