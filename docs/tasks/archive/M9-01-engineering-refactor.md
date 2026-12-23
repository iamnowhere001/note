# M9-01 · 工程架构整理：Web 分层目录、样式模块化、文档信息架构与守卫
何时读我：实现/评审此卡或查阅 2026-12-20 结构调整依据时。上游：`docs/architecture/overview.md`、ADR-0017；依赖：M0–M8 全部收口。

## 目标
在不改运行时行为、协议、schema 与 UI 呈现的前提下：把平铺的 `apps/web/src` 按层重组为 `app/ api/ store/ domain/* design/ hooks/ styles/`；把 3132 行 `styles.css` 拆为 12 个按界面区域的模块且构建产物 CSS 哈希不变；重建文档信息架构（新增架构总览与命令总表，主规格/协作架构文档入 `docs/`，README/ROADMAP/AGENTS/spec-index 对账）；补三条只增不减的守卫与 CI 工作流。

## 非目标
不改任何产品行为、UI 呈现与文案；不改依赖版本与 `pnpm-lock.yaml`；不拆 `deploy/` 生成物；不新增功能卡；不删减既有测试或放宽守卫阈值。

## 验收标准（可测）
- [ ] `apps/web/src` 根仅 `main.tsx` `App.tsx` `types.ts` `styles.css` `vite-env.d.ts`；113 个文件按层迁移、导入改写后 `pnpm check`（typecheck + 43 个测试文件）全绿
- [ ] `styles.css` 仅 `@import`；拆分后 `apps/web/dist/assets/*.css` 哈希与拆分前一致（`9cd80c…`）
- [ ] `mirror-store.ts` 不再含字面 NUL，Git 视为文本
- [ ] 文档：`docs/architecture/overview.md`、`docs/commands.md` 新建；规格/协作架构文档移入 `docs/spec/` 与 `docs/architecture/`；`spec-index.md` 行号与 980 行主规格逐条一致；活文档无过期路径与阶段表述
- [ ] `verify:guards` 新增 `BINARY_SOURCE` / `DOC_LINK` / `SPEC_INDEX_STALE`；`.github/workflows/ci.yml` 跑 `pnpm verify`
- [ ] `pnpm verify` 全绿（JS gzip 172.2KB、CSS gzip 14.0KB）

## 涉及文件（预期）
`apps/web/src/**`、`apps/web/AGENTS.md`、`docs/**`、`AGENTS.md`、`README.md`、`CONTRIBUTING.md`、`scripts/verify/guards.mjs`、`.github/**`、`CHANGELOG.md`

## 估时 / 风险
≤ 2 个 Agent 工作轮；风险：机械移动导致相对路径/测试路径失效（已用类型检查 + 单测 + 构建哈希 + 截图对比兜底）；文档路径批量改写可能漏改（新增 `DOC_LINK` 守卫兜底）。

## 实际改动与偏差

完成：apps/web/src 113 个文件按层重组（app/api/store/domain/*/design/hooks/styles），248 处导入自动改写；styles.css 拆为 12 个模块且构建产物 CSS 哈希不变（9cd80c），首屏 JS 172.2KB、CSS 14.0KB。文档：新增 docs/architecture/overview.md 与 docs/commands.md，主规格移入 docs/spec/、协作架构移入 docs/architecture/agent-iteration.md，README/ROADMAP/AGENTS/docs 索引/visual-system/spec-index 对账；修复 mirror-store.ts 字面 NUL 并恢复文本 diff。验证：pnpm verify 全绿（含 Rust 契约 14 项）。偏差：只增不减地扩展了 scripts/verify/guards.mjs 三条守卫（BINARY_SOURCE / DOC_LINK / SPEC_INDEX_STALE，未放宽任何阈值，待维护者复核）；新增 .github/workflows/ci.yml 与 ADR-0017。
