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
- [x] `releaseAssetList` / `releaseAssetPaths` / `missingDualPlatformAssets` 默认按 `arm64` 生成与核对（`process.arch=x64` 模拟下仍为 arm64 资产名）；`pnpm test:release` 全绿
- [x] `evaluateHeadCiRuns` 纯函数单测覆盖：任一 `success` 通过、进行中 pending、全部失败、空列表；`preflight` 用它替换 `--limit 1` 单 run 判定并支持 `--ci-wait`
- [x] `publish` 只发起一次 `git push --atomic`（分支 + tag）；Windows 等待轮询间隔 10s（`release-remote.test.mjs` 断言）
- [x] 发版结束输出含官网 `release:sync` 提示；`docs/release.md` 同步更新
- [x] `pnpm test:release`、`pnpm check`、`pnpm verify` 全绿

## 实际改动与偏差

- `scripts/release-lib.mjs`：新增导入期常量 `MACOS_ASSET_ARCH = 'arm64'`；`macosAssetArch` / `macosAssetNames` / `releaseAssetList` / `releaseAssetPaths` / `missingDualPlatformAssets` / `assetArch` 默认值改为固定发布目标架构（不再取 `process.arch`）；新增 `evaluateHeadCiRuns`（同 HEAD 多次 CI 运行汇总）与 `releasePushArgs`（`push --atomic origin HEAD:<branch> refs/tags/<tag>`）。
- 新增 `scripts/release-ci.mjs`（`runCiGate`：查询同 HEAD 全部 `ci.yml` 运行、按 10s 轮询等待，gh / sleep / now 可注入）与 `scripts/release-ci.test.mjs`（4 用例），纳入 `test:release`；`scripts/release-flow.mjs` 的 `preflight` 改用它、`--ci-wait <秒>`（默认 180，0 关闭，dry-run 不等待），`publish` 改为一次 `--atomic` 推送（合并发送前先推送成功但 tag 推送失败的问题），`specArg` 排除所有带值选项（顺带修复 `--windows-timeout 值` 写在版本号前会被误当版本），结束时提示官网 `release:sync`。
- `scripts/release-remote.mjs`：Windows 构建轮询间隔 15s → 10s；`scripts/release.mjs`：增加 macOS arm64 运行前置校验（非 arm64 直接失败并提示）；`docs/release.md`、`docs/tasks/README.md` 同步。
- 过程偏差：`scripts/release-flow.mjs` 改动后 615 行超守卫 600 上限，把 CI 门禁抽到 `scripts/release-ci.mjs`；本机 `node_modules` 有 470 条软链指向已删除的 `/private/tmp/note-head/...`（此前临时检出残留），导致 `pnpm verify` 的 Web 构建报 `prosemirror-model` 解析失败，已改回指向本仓库 `.pnpm` 实体（仅 node_modules 内，不入库）。

## 验收证据

- 验收 1：`pnpm test:release` → 60 tests / 60 pass；子进程模拟 `process.arch='x64'` 断言 `macosAssetNames('0.2.0').dmg === 'note-0.2.0-macos-arm64.dmg'`、`releaseAssetList` 无 `x86_64`、`releaseAssetPaths` 非 latest.json 项均为 arm64、`missingDualPlatformAssets(..., 9 个 arm64 产物) === []`；另以 `Object.defineProperty(process,'arch',{value:'x64'})` 导入 6 个发版测试文件 → 60 pass。
- 验收 2：`scripts/release-ci.test.mjs` 4 用例覆盖「多 run 任一成功不等待」「进行中每 10s 轮询到成功（calls=3, sleeps=[10000,10000]）」「25s 超时返回 pending（sleeps=[10000,10000,10000]）」「全部失败直接返回含链接原因」；`release-lib.test.mjs` 的 `evaluateHeadCiRuns` 用例覆盖空列表 known=false。
- 验收 3：`releasePushArgs('main','v0.3.0')` 单测断言 `['push','--atomic','origin','HEAD:main','refs/tags/v0.3.0']`；`release-remote.test.mjs` 断言 `waitWindows` 的 sleep 含 10000 且不含 15000。
- 验收 4：`node scripts/release-flow.mjs 0.3.0 --dry-run --skip deploy` 输出「发布资产：note-0.3.0-macos-arm64.dmg…」并退出 0；`docs/release.md` 184 行（≤200），补充 `--ci-wait`、多 run CI 判定、原子推送与官网同步说明。
- 验收 5：`pnpm verify:guards` → GUARDS_OK（1241 文件 / 383 文档）；`pnpm check` → 14 tasks / oxlint 0 warnings 0 errors；`pnpm verify` → VERIFY_OK（共 8.8s，15 步全绿）。