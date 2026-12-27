# M144-01 · 发版网络韧性与耗时可观测

档位：M
何时读我：改 `scripts/release*.mjs`、`scripts/selfhost*.mjs`、`docs/release.md` 时。上游：`docs/release.md`、M137-02、M78-01。

## 目标
1. 发版脚本自动探测网络代理（环境变量优先，其次 macOS 系统代理 `scutil --proxy`），注入 `HTTPS_PROXY/HTTP_PROXY/ALL_PROXY` 并对 `localhost/127.0.0.1/::1` 设 `NO_PROXY`，让 `git` / `gh` / `wrangler` / `curl` 子进程不再直连超时。
2. 所有可能卡住的网络调用带超时 + 瞬时网络失败自动重试（指数退避），不重试 404 / 参数错误等逻辑失败；修掉无限等待与一次网络抖动即整段失败。
3. 失败退出时也回显阶段耗时（含失败阶段），不用翻日志猜卡在哪；`selfhost:doctor` 健康检查走代理并重试，不再因直连超时误报发版失败；修复 wrangler 4 回滚点 bookmark 解析。

## 非目标
不改版本号规则、发布阶段顺序与 draft-first 不变量；不改 `pnpm release` 各阶段语义；不引入新依赖；不放松任何测试或质量门阈值。

## 验收标准（可测）
- [x] `scripts/release-net.mjs`：`parseScutilProxy` / `resolveProxyEnv` / `applyProxyEnv` / `isTransientNetworkError` / `runRetry` 单测覆盖（环境变量优先、系统代理解析、本地地址加入 `NO_PROXY`、瞬时网络错误判定不误伤 404、超时/失败重试次数与退避）
- [x] `scripts/release-flow.mjs`：启动时调用 `applyProxyEnv` 并打印代理来源；`publish` 的 `git push`（分支与 tag）与 `preflight` 的 `git ls-remote` 走超时 + 网络重试；失败退出时打印已耗时阶段与当前失败阶段耗时
- [x] `scripts/release.mjs` / `scripts/release-remote.mjs`：`gh` 调用带超时；读 API 与幂等写（create / edit / upload `--clobber`）遇瞬时网络错误自动重试，404 不重试
- [x] `scripts/selfhost.mjs` / `scripts/selfhost-publish.mjs`：代理注入；`wrangler` 调用带超时与瞬时重试；非 TTY 不再尝试打开浏览器登录；健康检查走代理并重试；`note-deploy` 推送带超时重试
- [x] `pnpm test:release` 纳入 `release-remote.test.mjs` 与 `release-net.test.mjs` 且全绿（45 pass）；`pnpm check`、`pnpm verify` 全绿（VERIFY_OK）
- [x] 真实续跑：`pnpm selfhost:doctor` 通过（9 通过 / 0 失败，服务端 v0.2.2 与仓库一致）；`pnpm release --from deploy` 的 deploy 阶段全绿（72.0s：note-deploy 推送 + selfhost:upgrade + doctor）

## 涉及文件（预期）
改 `scripts/release-flow.mjs`、`scripts/release.mjs`、`scripts/release-remote.mjs`、`scripts/selfhost.mjs`、`scripts/selfhost-publish.mjs`、`scripts/selfhost-lib.mjs`（回滚点 bookmark 解析）、`package.json`、`docs/release.md`、`docs/commands.md`、`docs/tasks/README.md`、`CHANGELOG.md`；新增 `scripts/release-net.mjs`、`scripts/release-net.test.mjs`、`docs/tasks/M144-01-release-network-resilience.md`。

## 规模 / 风险
约 12 文件 / 约 250 行。风险：低——只改发布/自部署脚本与单测；`release-net.mjs` 纯逻辑可单测；真实续跑用 `--from deploy` 幂等验证。

## 实际改动与偏差

实测 v0.2.2 实际已发布成功，失败点在末尾 deploy：系统代理已开但子进程直连导致 doctor 健康检查超时、note-deploy 推送与 gh 抖动；已补自动代理探测、全链路超时/瞬时重试、失败耗时回显与 bookmark 解析。deploy 阶段真实续跑 72s 通过（note-deploy + selfhost:upgrade + doctor），v0.2.2 线上健康 v0.2.2。
