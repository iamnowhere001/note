# M165-01 · ADR 复审机制（G4）

档位：M
何时读我：调整 ADR 头部复审字段、`pnpm adr:review` 或月度 ADR 复审清单时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) G4。

## 目标

ADR 头部约定新增「复审：YYYY-MM（触发：…）」与可选的「保护：路径…」；新增 `pnpm adr:review` 生成本地月度复审清单 `.metrics/adr-review.md`，列出缺复审日期、复审到期、90 天未触碰、保护文件近 30 天改动 > 5 次的采纳 ADR；ADRs 模板与文档同步。

## 非目标

不批量回填 63 篇历史 ADR 的复审日期（清单里标「缺复审日期」，月度逐条补）；不改 ADR 守卫与 `scripts/verify/*`。

## 验收标准（可测，每条须能指向证据）

- [x] `scripts/adr-review-lib.mjs` 单测：解析状态 / 复审 / 保护字段；分类出「缺复审 / 到期 / 90 天未改 / 保护文件热点」
- [x] `pnpm adr:review` 生成本地 `.metrics/adr-review.md` 并打印摘要（采纳 / 提议 / 废弃计数与需处理数）
- [x] ADR 模板（`agent-iteration.md` §10.1）、`docs/tasks/README.md`、`docs/commands.md`、`AGENTS.md` 写入复审约定与命令
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`scripts/adr-review-lib.mjs`、`scripts/adr-review-lib.test.mjs`、`scripts/adr-review.mjs`、`package.json`、`docs/architecture/agent-iteration.md`、`docs/tasks/README.md`、`docs/commands.md`、`AGENTS.md`

## 规模 / 风险

约 8 文件 / 190 行；风险：低（新增脚本与文档，不改变现有门禁）。

## 实际改动与偏差

完成：新增 adr-review-lib（解析状态 / 复审 / 保护字段，分类缺复审 / 到期 / 90 天未改 / 保护文件热点）与 adr-review 脚本（写 .metrics/adr-review.md 不入库）；ADR 模板、tasks README、commands、AGENTS 写入复审约定与 pnpm adr:review。
验证：adr-review-lib 2 例全过；pnpm adr:review 输出 63 篇（采纳 61 / 废弃 2）需处理 61 张（缺复审日期）；pnpm verify 全绿。
