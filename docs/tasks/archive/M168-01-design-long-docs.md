# M168-01 · design 两篇长文瘦身到 ≤ 450 行（E4 尾巴）

档位：M
何时读我：调整知识库 / 大模型批注设计文档结构或历史落地记录归属时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E4。

## 目标

`docs/design/knowledge-base-docs.md`（519 行）与 `docs/design/llm-annotation.md`（517 行）各降到 ≤ 450 行：把已完成的历史落地计划、已拍板项 / 开放问题、实施对照表移入 `docs/archive/` 对应历史附录，主文档保留当前有效的设计与指向附录的链接。

## 非目标

不改设计正文的行为规则；不归档主文档；不动 `visual-system.md`（已 437 行）。

## 验收标准（可测，每条须能指向证据）

- [x] 两篇主文档均 ≤ 450 行，且仍保留 `最近复核：2026-12` 与「何时读我」
- [x] 新增 `docs/archive/knowledge-base-docs-history.md`、`docs/archive/llm-annotation-history.md` 承接历史章节与相对链接
- [x] `pnpm verify:guards`（断链 / 孤儿）、`pnpm docs:budget`、`pnpm verify` 全绿
- [x] 活文档总量进一步下降（约 -140 行）

## 涉及文件（预期）

两篇 design 文档、两篇 archive 历史附录、`docs/README.md`（如索引需补归档说明）

## 规模 / 风险

约 5 文件 / 140 行（净搬移）；风险：搬移时链接断裂，由 `verify:guards` 断链检查兜底。

## 实际改动与偏差

完成：knowledge-base-docs.md 519→445 行（§11 性能预算、§12 落地计划、§13 风险、§14 修订记录迁入 docs/archive/knowledge-base-docs-history.md）；llm-annotation.md 517→415 行（§10 文案草案、§13 分阶段落地记录、附录 A 迁入 docs/archive/llm-annotation-history.md）；主文档保留指向历史附录的链接。
验证：pnpm docs:budget 活文档 5132/7200（71%，26 篇）；pnpm verify:guards 无断链 / 孤儿；pnpm verify 全绿。
