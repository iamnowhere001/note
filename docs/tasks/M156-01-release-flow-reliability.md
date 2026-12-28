# M156-01 · 发版流程可靠性修复（架构无关资产核对 · CI 门禁等待 · 官网同步提示）

档位：M
何时读我：改 `scripts/release*.mjs`、`docs/release.md` 时。上游：`docs/release.md`、M144-01、M150-01。

## 目标
1. 发布资产名与核对不再依赖运行机器的 CPU 架构：默认固定发布目标 `macOS arm64`（`MACOS_ASSET_ARCH`），修复 Linux x64 CI 上 `test:release` 必红、导致发版 `preflight` 的 CI 门禁无法通过的问题。
2. `preflight` 的 CI 门禁更稳：拉取同 HEAD 的全部 `ci.yml` run，任一 `success` 即通过；只有进行中时短轮询等待（默认 180s，`--ci-wait <秒>` 可调，0 关闭）；失败给出 run 链接。
3. `publish` 的分支与 tag 推送合并为一次 `git push --atomic`；Windows 等待轮询间隔 15s → 10s。
4. 发版结束后提示官网 Release 数据同步命令（`pnpm --filter @note/site release:sync`），避免官网停留在旧版本。
5. 文档与单测同步。

## 非目标
不改发布阶段顺序、draft-first 语义与资产命名规范；不改 `latest.json` 结构；不引入新依赖；不放松质量门。

## 涉及文件（预期）
改 `scripts/release-lib.mjs`、`scripts/release-flow.mjs`、`scripts/release-remote.mjs`、`scripts/release.mjs`、`scripts/release-lib.test.mjs`、`scripts/release-remote.test.mjs`、`docs/release.md`、`docs/tasks/README.md`、`CHANGELOG.md`；新增本卡。

## 规模 / 风险
约 9 文件 / 约 150 行。风险：低——只改发布脚本默认值、CI 等待判定与推送方式，纯函数单测覆盖；`release.mjs` 仅在 macOS arm64 运行并显式校验。

## 验收标准（可测）
- [ ] `releaseAssetList` / `releaseAssetPaths` / `missingDualPlatformAssets` 默认按 `arm64` 生成与核对（`process.arch=x64` 模拟下仍为 arm64 资产名）；`pnpm test:release` 全绿
- [ ] `evaluateHeadCiRuns` 纯函数单测覆盖：任一 `success` 通过、进行中 pending、全部失败、空列表；`preflight` 用它替换 `--limit 1` 单 run 判定并支持 `--ci-wait`
- [ ] `publish` 只发起一次 `git push --atomic`（分支 + tag）；Windows 等待轮询间隔 10s（`release-remote.test.mjs` 断言）
- [ ] 发版结束输出含官网 `release:sync` 提示；`docs/release.md` 同步更新
- [ ] `pnpm test:release`、`pnpm check`、`pnpm verify` 全绿

## 实际改动与偏差

## 验收证据