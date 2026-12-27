# M137-02 · 发布双阶段 draft-first 与发布后验收

档位：M
何时读我：改 `scripts/release*.mjs`、`scripts/windows-release*.mjs`、`.github/workflows/windows-desktop.yml`、`docs/release.md` 或 GitHub 发布流程时。上游：`docs/release.md`、M137-01。

## 目标
1. `pnpm release` 拆成 `publish`（建草稿 Release + 传 macOS 产物）→ `windows`（仅 `workflow_dispatch` 触发并等待 Windows 构建）→ `promote`（核对双平台 8 个产物与 `latest.json` 后转正 Latest）；任何失败停在草稿，线上用户与更新器无感知。
2. 发版前置检查补上 HEAD 的 CI 结论（非 success 拒绝，`--allow-red-ci` 可显式放行；`--dry-run` 只告警）；`selfhost:doctor` 对服务端 `version` 与仓库版本判等。
3. 文档与单测同步：`release.md` 拆分出 `release-app-update.md` 保持 ≤200 行并登记索引。

## 非目标
不改桌面构建方式与签名策略；不引入需要付费或绑定信用卡的发布服务；不在本卡执行真实线上发版（合入 main 后首次发版走新流程并观察）。

## 验收标准（可测）
- [x] `scripts/release-lib.mjs`：`planReleaseSteps` 含 `windows` / `promote` 与 `--skip` 连带跳过（`impliedSkips`）；新增 `missingDualPlatformAssets` / `releaseManifestIssues` / `evaluateHeadCiResult` 且单测覆盖
- [x] `scripts/release.mjs` 支持 `--draft`（草稿创建/复用；已正式发布则跳过上传不覆盖合并后的 `latest.json`）；`pnpm desktop:release --publish --draft` 计划正确
- [x] `.github/workflows/windows-desktop.yml` 仅保留 `workflow_dispatch`（inputs: `tag`、`upload_to_release`），上传前校验合并清单双平台、上传后 `windows-release.mjs verify` 下载草稿 `latest.json` 复核
- [x] `scripts/release-remote.mjs` + `scripts/release-flow.mjs`：`publish` 草稿核对、`windows` 触发/复用/轮询超时（`--windows-timeout`）、`promote` 转正与回查；`--allow-red-ci`；`release-remote.test.mjs` 假 gh 覆盖草稿核对 / 等待成功 / 超时 / 转正 / 清单失败
- [x] `scripts/selfhost.mjs` doctor 校验服务端 `version` 与仓库 `package.json` 一致（不一致 fail、缺失 warn）
- [x] `pnpm test:release` 与 `pnpm verify` 全绿；`pnpm release 0.2.2 --dry-run --branch feat/M137-02-release-draft-flow --skip desktop` 输出三个阶段与草稿/转正说明
- [x] `docs/release.md` ≤200 行（拆分 `docs/release-app-update.md` 并在 `docs/README.md` 登记）；`docs/commands.md` 同步；验证与 dry-run 结论写入卡尾

## 涉及文件（预期）
改 `scripts/release-lib.mjs`、`scripts/release.mjs`、`scripts/release-flow.mjs`、`scripts/windows-release.mjs`、`scripts/selfhost.mjs`、`.github/workflows/windows-desktop.yml`、`scripts/*.test.mjs`、`docs/release.md`、`docs/commands.md`、`docs/README.md`、`docs/tasks/README.md`、`CHANGELOG.md`；新增 `scripts/release-remote.mjs`、`scripts/release-remote.test.mjs`、`docs/release-app-update.md`、`docs/tasks/M137-02-release-draft-flow.md`。

## 规模 / 风险
约 15 文件 / 约 700 行。风险：中——`gh release download/edit` 对草稿 Release 的行为、`gh workflow run` 带新 input 需合入默认分支后才可真实触发，本卡以单测 + 假 gh + dry-run 验证，真实链路由合入后的首次发版验收；本机访问 release-assets 受限时 `promote` 的清单复核降级为告警（以 Windows 作业内 `verify` 为准）。

## 实际改动与偏差

release 拆为草稿→Windows 等待→双平台核对转正；前置补 HEAD CI 门禁，selfhost:doctor 版本判等；release.md 拆分并登记新文档。
