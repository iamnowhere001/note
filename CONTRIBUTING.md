# 贡献指南

感谢参与 `note`！这是一个本地优先、BYOC Cloudflare 免费层的小项目，质量靠自动化守卫而不是口头约定。

## 开发环境

- Node ≥ 24（当前 26.x）、pnpm 12.30.1。
- 可选：Cloudflare 账号（`wrangler` 已作为 devDependency）；Rust/cargo 仅桌面端需要。

## 工作流（任务卡驱动）

1. 读 [`AGENTS.md`](AGENTS.md)（红线与命令）和 [`docs/README.md`](docs/README.md)（索引）。
2. 从 [`docs/tasks/README.md`](docs/tasks/README.md) 找任务卡或新开一张卡（目标 / 非目标 / 可测验收 / 涉及文件 / 估时风险）。
3. 先写/改失败测试（红）→ 最小实现（绿）→ `pnpm verify` 全绿 → 勾选验收、写卡尾注、更新 `CHANGELOG.md` 的 Unreleased。
4. 一卡一会话、一卡一提交；提交信息遵循 Conventional Commits（`feat(sync): …`、`fix(search): …`）。

## 提交前检查（Definition of Done）

- [ ] 任务卡验收清单全部勾选；`pnpm verify` 全绿。
- [ ] 没有新增 `any`、`@ts-ignore`、`skip`/`only`；没有删除/放宽测试。
- [ ] 单文件 ≤ 400 行；依赖方向 `core ← db ← sync ← apps` 未被破坏。
- [ ] 涉及数据：迁移只增不改，带迁移测试；涉及协议：先 ADR，旧客户端得到 426 或兼容。
- [ ] 涉及 UI：验证对比度（`verify:ux`）、文案只从 `copy.ts` 取、键盘/IME 可达、不弹成功类 Toast。
- [ ] 新增运行时依赖：在 PR 写明体积（KB）与 CPU 影响，默认拒绝。
- [ ] `docs/tasks/` 卡尾注 + `CHANGELOG.md` Unreleased 已更新；新决策有 ADR。

## 红线

完整清单见根 [`AGENTS.md`](AGENTS.md)，CI 会拦截其中大部分。要点：不把计算搬进 Worker（无服务端 FTS/标签表/多租户字段）、不改历史迁移、不改 `scripts/verify/*` 阈值（需维护者批准，见 `.github/CODEOWNERS`）。

## 外部 PR

外部贡献同样需要通过 CI 与上述 DoD。范围超出一张任务卡的 PR 会被要求拆分；涉及体验不变量（[`docs/product/invariants.md`](docs/product/invariants.md)）的改动请附上证据（测试输出或截图说明）。
