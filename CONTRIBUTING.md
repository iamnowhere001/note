# 贡献指南

感谢参与 `note`！这是一个本地优先、BYOC Cloudflare 免费层的小项目，质量靠自动化守卫而不是口头约定。

## 开发环境

- Node ≥ 24（当前 26.x）、pnpm 12.30.1。
- 可选：Cloudflare 账号（`wrangler` 已作为 devDependency）；Rust/cargo 仅桌面端需要。

## 工作流（任务卡驱动）

1. 读 [`AGENTS.md`](AGENTS.md)（红线与命令）、[`docs/README.md`](docs/README.md)（索引）；第一次接触仓库先看 [`docs/architecture/overview.md`](docs/architecture/overview.md)（架构总览与代码地图），命令记不住查 [`docs/commands.md`](docs/commands.md)。
2. 从 [`docs/tasks/README.md`](docs/tasks/README.md) 找任务卡或新开一张卡（目标 / 非目标 / 可测验收 / 涉及文件 / 估时风险）。
3. 按类型写测试（`core`/`sync`/`worker`/协议先写失败测试；纯 UI/样式/文案卡可先实现后补测试或截图）→ `pnpm verify` 全绿 → `pnpm close-card <卡ID> --summary "…" --changelog "…"` 一次写完卡尾注、索引状态与 `CHANGELOG.md` 顶部 Unreleased 用户语言条目（验收清单有未勾项会拒绝收尾）。
4. 一卡一分支（或 `git worktree`）、一卡一提交；提交信息遵循 Conventional Commits（`feat(sync): …`、`fix(search): …`）；`fix` 提交需带回归测试改动或在提交信息写明 `无需回归: <原因>`；新增或原本已符合 Prettier 的文件改动须先 `pnpm format:changed`；首次克隆先 `pnpm hooks:install` 启用 commit-msg 守卫（单卡、禁入库路径、`deploy/` 仅发版、ADR 先于实现；不限制单提交的文件数 / 行数，确需跳过用 `--no-verify` 并在说明里写原因）。
5. 合入 main / 发版前跑 `pnpm verify:full`（`verify` + E2E + 基准）；CI 另有独立 e2e job 兜底。

## 提交前检查（Definition of Done）

- [ ] 任务卡验收清单全部勾选；`pnpm verify` 全绿。
- [ ] 没有新增 `any`、`@ts-ignore`、`skip`/`only`；没有删除/放宽测试。
- [ ] 新增/移动的文档已在 [`docs/README.md`](docs/README.md) 登记；`pnpm verify:guards` 通过（含文档断链与规格索引行号检查）。
- [ ] 单文件 ≤ 600 行（测试文件豁免）；依赖方向 `core ← db ← sync ← apps` 未被破坏。
- [ ] 涉及数据：迁移只增不改，带迁移测试；涉及协议：先 ADR，旧客户端得到 426 或兼容。
- [ ] 涉及 UI：对比度/文案守卫通过（`check` 已含 `tokens.test.ts`、`copy.test.ts`，也可 `pnpm verify:ux` 独立复跑）、文案只从 `copy.ts` 取、键盘/IME 可达、不弹成功类 Toast；视觉改动跑 `pnpm screenshot` 留图核对。
- [ ] 新增运行时依赖：在 PR 写明体积（KB）与 CPU 影响，默认拒绝。
- [ ] `docs/tasks/` 卡尾注、索引状态与 `CHANGELOG.md` Unreleased 已通过 `pnpm close-card` 更新；新决策有 ADR。

## 红线

完整清单见根 [`AGENTS.md`](AGENTS.md)，CI（`.github/workflows/ci.yml`）会运行 `pnpm verify` 拦截其中大部分。要点：不把计算搬进 Worker（无服务端 FTS/标签表/多租户字段）、不改历史迁移、不改 `scripts/verify/*` 阈值（需维护者批准，见 `.github/CODEOWNERS`）。

## 外部 PR

外部贡献同样需要通过 CI 与上述 DoD。范围超出一张任务卡的 PR 会被要求拆分；涉及体验不变量（[`docs/product/invariants.md`](docs/product/invariants.md)）的改动请附上证据（测试输出或截图说明）。
