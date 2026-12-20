# M12-03 · 发版流程极速化：一条命令发布与并行质量门
何时读我：发版、改发布脚本或排查发版失败时。上游：`docs/release.md`、`scripts/release-flow.mjs`；依赖：M5-04、ADR-0019。

## 目标
把「改五处版本号 → 手改 CHANGELOG/README → pnpm verify → selfhost:bundle → 桌面构建 → 手动拼 gh release upload → 推 note-deploy」的人工流程收敛为一条命令 `pnpm release <版本>`：版本号/CHANGELOG/README 自动同步、并行质量门、复用 dist 生成部署包、commit+tag、桌面产物、GitHub Release 幂等上传、推送部署仓库；失败可按阶段 `--from` 续跑。

## 非目标
不改产品行为、协议、schema、迁移与依赖；不动 `scripts/verify/*` 阈值；不引入 GitHub Actions 自动发版（签名私钥与账号归属待定）；不改 Apple 签名/公证策略（仍待拍板）。

## 验收标准（可测）
- [ ] `pnpm release minor --dry-run` 输出完整计划（版本变化、CHANGELOG 条目数、写入文件、阶段与产物）且不写盘
- [ ] `scripts/release-lib.test.mjs` 覆盖版本递增/拒绝回退、五处版本号替换、CHANGELOG 归档（空段/缺段/重复拒绝）、README 下载段、产物清单
- [ ] `pnpm verify` 改为并行质量门（守卫 → 并行 6 步 → 预算），全绿且打印每步耗时；`NOTE_VERIFY_SERIAL=1` 可串行排障
- [ ] `selfhost:bundle --reuse-dist` 与 `selfhost:upgrade --reuse-dist` 复用 `apps/web/dist`，版本不一致时拒绝
- [ ] `desktop:release --publish` 幂等创建/更新 GitHub Release 并上传 5 个产物（`--dry-run` 打印计划）
- [ ] 端到端实跑 `pnpm release 0.2.0 --skip desktop,publish,deploy`：一次完成 bump/verify/bundle/commit/tag，工作区干净，随后回退测试改动
- [ ] 空 Unreleased 时 bump 拒绝并提示先写 CHANGELOG

## 涉及文件（预期）
`scripts/release-lib.mjs`、`scripts/release-lib.test.mjs`、`scripts/release-flow.mjs`、`scripts/verify-parallel.mjs`、`scripts/release.mjs`、`scripts/selfhost-bundle.mjs`、`scripts/selfhost.mjs`、`package.json`、`docs/release.md`、`docs/commands.md`、`docs/deploy.md`、`AGENTS.md`、`README.md`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：并行 verify 在低核 CI 上可能变慢（可 `NOTE_VERIFY_SERIAL=1` 回退）；发布涉及对外动作（push / gh release / note-deploy），默认 `--dry-run` 可预览、`--skip` 可分段，全部步骤幂等可续跑。

## 实际改动与偏差

完成：新增 scripts/release-lib.mjs（纯函数 + 10 例单测）与 scripts/release-flow.mjs（preflight → bump → verify → [e2e] → bundle → commit → desktop → publish → deploy，支持 --dry-run / --from 续跑 / --skip 跳阶段）；版本号五处 + Cargo.lock 自动同步、CHANGELOG 归档、README 下载段更新；release.mjs 支持 --publish 幂等上传 GitHub Release；selfhost:bundle 与 selfhost:upgrade 支持 --reuse-dist 复用 dist（校验 dist/version.json）；verify 改为并行质量门。
偏差：turbo build 输入补根 package.json（否则版本变化仍命中旧缓存，实测发现并修复）；e2e 默认不纳入发版（main 当前 experience.spec 390/320px 有 2 例既有失败），需 --e2e 显式开启；未新增 CI 自动发版（签名私钥与账号归属待定）。
验证：本地阶段实跑 pnpm release 0.2.0（bump → verify → bundle → commit + tag，随后回退）；desktop/publish/deploy 通过 --dry-run 验证（本机 gh 未登录、未配置自部署实例），pnpm verify 全绿。
