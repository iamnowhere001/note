# M163-01 · 文档复核标记与官网方案归档（E1 尾巴）

档位：M
何时读我：调整活文档复核标记、`pnpm docs:budget` 体检项或归档官网设计方案时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E1。

## 目标

27 篇活文档都在头部写「最近复核：YYYY-MM」（行内补，不增行数，守住 design 520 行上限）；`docs/design/official-site.md` 移入 `docs/archive/` 并全仓改链；`pnpm docs:budget` 增「缺最近复核 / 超过 6 个月未复核」清单。

## 非目标

不在 `verify` 里硬拦缺复核标记；不改文档预算 7200 行 / 90% 禁上调规则。

## 验收标准（可测，每条须能指向证据）

- [x] 每篇活文档首部含 `最近复核：2026-12`（`pnpm docs:budget` 缺标记 0 篇）
- [x] `docs/design/official-site.md` 已移入 `docs/archive/official-site.md`，docs/README、README、README_EN 与任务卡归档链接全部更新，docs-facts / 孤儿文档守卫通过
- [x] `pnpm docs:budget` 输出「缺「最近复核」」「超过 6 个月未复核」两段
- [x] 活文档总量下降（归档 507 行后约 5300 行）
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

27 篇活文档首部、`docs/archive/official-site.md`、`docs/README.md`、`README.md`、`README_EN.md`、`docs/tasks/archive/M12*.md`、`scripts/docs-budget.mjs`、`docs/commands.md`

## 规模 / 风险

约 35 文件 / 150 行；风险：多数文档只改一行（内联标记），无逻辑改动。

## 规模说明

- 为何不拆：只是一次性文档标记补齐 + 单篇归档改链，拆卡会重复跑同一套 verify；文件多但每篇仅改一行头部或链接。
- 回滚顺序：单提交可整体 revert；若只回滚归档，`git mv docs/archive/official-site.md docs/design/` 并还原 README / 任务卡链接即可。
- 每步验证：`pnpm docs:budget`（缺复核 0、行数下降）→ `pnpm verify:guards`（无断链 / 孤儿 / 规格索引漂移）→ `pnpm verify`。

## 实际改动与偏差

完成：27 篇活文档首部内联（最近复核：2026-12）（spec 不增行避免索引漂移）；docs/design/official-site.md 归档至 docs/archive 并改链（docs/README、README、README_EN、4 张任务卡归档）；docs:budget 增缺复核 / 超 6 个月未复核清单；commands 与 docs/README 同步。
验证：docs:budget 缺标记 0 篇 / 超期 0 篇、活文档 5298/7200（74%，26 篇）；docs-facts / 孤儿文档守卫与 pnpm verify 全绿。
