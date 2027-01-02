# 命令总表

> 何时读我：忘了某个脚本做什么、或需要跑一次完整质量门时。日常开工只需记住 `pnpm check` 与 `pnpm verify`。（最近复核：2026-12）
> 所有命令都在仓库根目录执行（Node ≥ 24、pnpm 12.30.1）。子包命令用 `pnpm --filter <包名> <script>`。

## 提交前唯一完成标准

> 不知道本次改动该跑哪些门？先按改动类型查 [`architecture/task-execution-flow.md`](architecture/task-execution-flow.md) §3（最小验证集 + 裁剪规则）；下表是全量门与各拆件命令。

| 命令 | 作用 | 大约耗时 |
|---|---|---|
| `pnpm verify` | 并行质量门：`verify:guards`（先跑快速失败）→ 并行 `test:selfhost` / `test:release` / `test:verify` / `test:close-card` / `test:hooks` / `test:metrics` / `test:docs-facts` / `check` / `test:sync` / `test:contract` / `test:desktop` / `build` → `test:coverage` → `verify:budget`，全部通过才算完成（`NOTE_VERIFY_SERIAL=1` 可退回串行排障；CI 的 verify job 设 `NOTE_VERIFY_SKIP_DESKTOP=1` 跳过 `test:desktop`，桌面壳由独立 `rust` job 覆盖） | 首次约 1–2 分钟，缓存命中后约 5–15 秒 |
| `pnpm verify:scoped` | 按改动裁剪的并行质量门（= `verify-parallel.mjs --scope auto`，也可 `NOTE_VERIFY_SCOPE=auto`）：按 git diff 跳过与本次改动无关的步骤并打印「裁剪记录」；`--list` 只预览计划、`--base <ref>` 指定基线；空 diff / 根配置 / 未映射路径一律全量。规则见 `task-execution-flow.md` §3 | 视裁剪结果，通常只跑 `guards` + 相关步骤 |
| `pnpm verify:full` | 全量门：`verify`（含覆盖率）+ `test:e2e`（含 axe / 视觉快照）；`--bench` 一并跑基准；合入 main / 发版前必跑；结束无论成败写 `.metrics/gate.json`（head / ok / 失败步骤 / 失败用例 / bench，本地不入库），`close-card` 对 M/L 卡做证据门硬校验（要求 head = 当前 HEAD 且 ok=true，否则拒绝；已知失败须进 `e2e/known-fails.json` 白名单，带卡号与到期日，白名单外失败不得 `--force`）。CI 只跑 Linux 跨平台稳定子集（`test:e2e:ci`），全量 E2E 以本机 macOS 为准。本机若受沙箱批量删除限制（`safe-delete`），改用 `pnpm test:e2e --trace=off` 或分 spec 跑 | 约 3–6 分钟 |

## 质量门拆开跑

| 命令 | 作用 |
|---|---|
| `pnpm check` | Turbo：全部包 `typecheck` + 单测 + oxlint（输出静音只显失败；含 `tokens.test.ts`、`copy.test.ts`、`copyBoundary.test.ts` 体验守卫） |
| `pnpm typecheck` | 仅类型检查 |
| `pnpm test` | 仅单测 |
| `pnpm test:core` | `@note/core` 纯函数单测（含 FTS 与暴力匹配对拍） |
| `pnpm test:sync` | Worker × 同步引擎集成收敛用例（`src/engine.integration.test.ts`） |
| `pnpm test:worker` | 仅 Worker 测试（排障用；`check` 已含） |
| `pnpm test:contract` | LocalDb 契约：TS/WASM + Rust（`packages/local-db`）；无 cargo 时 Rust 部分明确跳过，不计为通过 |
| Rust clippy + 单测 | `cargo clippy --manifest-path packages/local-db/rust/Cargo.toml --all-targets -- -D warnings` + `cargo test …`，桌面壳同理换 `apps/desktop/src-tauri/Cargo.toml`（本地由 `test:desktop` 跑桌面壳；CI `rust` job 在 Linux 两工程都跑，`rust-windows` job 在 windows-latest 只跑桌面壳 clippy —— Windows 安装包只能在 Windows 上编，提前拦住平台专属编译错误） |
| `pnpm test:desktop` | 桌面壳（note-desktop）`cargo clippy --all-targets -- -D warnings` + `cargo test`，已并入 `pnpm verify` 并行批次 |
| `pnpm verify:guards` | 红线守卫：文件行数（含 `.rs`）/ `any` / `skip`（Rust 含 `#[ignore]`）/ 密钥 / 依赖方向与 Web 分层 / 调试残留（Rust 含 `dbg!` / `println!`）/ 服务端派生表 / 裸色值 / 样式棘轮（零散 px、`!important`、手写 `select`、裸控件、单文件 ≤ 900 行）/ 源码控制字符 / 文档断链与孤儿文档 / 规格索引行号 |
| `pnpm verify:ux` | 色板对比度 + 文案快照（已并入 `check`，独立复跑用） |
| `pnpm verify:budget` | 首屏 JS/CSS gzip 预算（需先 `pnpm build`；按 `dist/manifest.json` 入口静态闭包统计，懒加载分块单列参考） |
| `pnpm verify:docs-facts` | 文档事实守卫：ADR 编号/索引/范围一致、任务卡索引与文件一一对应（活区 ≤ 3）、文档写死的首屏体积与实测一致、活文档体量上限与总量预算（≤ 7200 行 / ≤ 50 个，不含任务卡 / ADR / 归档） |
| `pnpm test:coverage` | 覆盖率阈值（v8）：`@note/core` 与 `apps/web/src/domain/**`；阈值低于基线，防止回退（`test:coverage:core` / `test:coverage:web` 可单跑） |
| `pnpm test:selfhost` | 自部署脚本纯函数单测 |
| `pnpm test:release` | 发版脚本单测：纯函数（版本递增、八处版本号替换、CHANGELOG 归档、README 下载段含 Android、阶段编排与连带跳过、三平台 11 资产与 `latest.json` 校验、HEAD CI 判定、Android versionCode / APK 元数据与暂存校验）+ `release-net` 网络代理探测 / 瞬时失败判定 / 重试退避 + `release-remote` 远端阶段（假 gh，含 `waitAndroid`）+ Windows 产物发现 / `latest.json` 合并 / `windows-release.mjs` CLI 端到端 + `android-release.mjs` stage / verify-assets / version-code 端到端 |
| `pnpm test:verify` | verify 纯函数单测：首屏预算（入口静态闭包/懒加载分块/缺产物报错）与样式棘轮（零散 px 豁免口径 / `!important` / 裸控件 / 逐文件基线） |
| `pnpm test:e2e` | Playwright 关键路径 / 无障碍 / 视觉快照；自动用 turbo 构建产物 + `vite preview` 启动服务并按核数多 worker 并行（`E2E_WORKERS=<n>` 可覆盖）；含 `chromium`（1440×900）与 `mobile`（Pixel 7：412×839 / `isMobile` / `hasTouch`）两个 project，`mobile` 只跑手机宽度下成立的子集（critical-path / a11y / ux-empty-recovery / mobile-shell / mobile-system，桌面专属断言不进） |
| `pnpm test:e2e:affected [--list] [--base <ref>]` | 只跑受本次改动影响的 E2E（diff → 规则映射 spec + 冒烟 critical-path / a11y）；`--list` 只列不跑；共享层改动会提示补跑全量；全量 `test:e2e` 仍是发版前与每日兜底 |
| `pnpm test:e2e:ci` | CI 用的 Linux 跨平台稳定子集（critical-path / a11y / cross-browser / capture-window / sync-simplify / settings-network / first-run-hint / desktop-update / shortcuts / home-menu / experience）；全量仍在本地 |
| `pnpm test:bench` | 2 万张搜索与 1 万张滚动基准（`NOTE_BENCH=1`） |
| `pnpm test:e2e:browsers` | 跨浏览器用例（Chromium / WebKit / Firefox） |
| `pnpm screenshot [场景…]` | headless Chromium 截图到 `.screenshots/<run>/`（home/menu/search/settings/stats/weekly/review/random/walk/walk-summary/walk-drift/map/map-detail/tag 等，默认全部）；`--changed` 按 git diff 自动选相关场景（规则见 `task-execution-flow.md` §4） |
| `pnpm ui:audit [路由…] [--list]` | UI 体验机检（桌面 1440×900 + 移动 390×844）：axe serious/critical、横向溢出为错误（非零退出）；命中区 < 44px、reduced-motion 动画为提示；自启 Vite 独立端口 5393，不进 `verify` |

## 开发与构建

| 命令 | 作用 |
|---|---|
| `pnpm dev` | Turbo 同时启动 Web 与 Worker（等价 `dev:web` + `dev:worker`）；写代码开 `http://localhost:5173`（源码即时热更新），`http://localhost:8787` 托管的是 `apps/web/dist` 构建产物 |
| `pnpm dev:web` | Web 客户端（Vite，`http://localhost:5173`，`/api` 代理到 `127.0.0.1:8787`） |
| `pnpm dev:worker` | 本地 Worker（wrangler dev，本地模拟 D1/R2；首次先 `pnpm --filter @note/worker exec wrangler d1 migrations apply note-db --local`） |
| `pnpm build` | Turbo 构建（Web `dist/` 等） |
| `pnpm desktop:dev` | 桌面端开发（Tauri，复用 `apps/web`；5173 已有本项目 Vite dev server 时直接复用） |
| `pnpm desktop:build` | 桌面端构建 |
| `pnpm desktop:release` | macOS release `.app` + 规范名暂存产物（`note-<v>-macos-<arch>.dmg` / `.dmg.sha256` / `.app.tar.gz` + `.sha256` + `.sig`）+ `latest.json`（`--publish --draft` 建草稿 Release；不带 `--draft` 直接设 Latest，见 `docs/release.md`） |
| `pnpm desktop:release:win <prepare\|merge\|publish\|verify\|chain>` | Windows 产物整理 / 清单合并 / 上传前双平台校验 / 下载草稿 `latest.json` 复核 / 本地全链路演练（`--dry-run` 只打印计划；真实打包由 `.github/workflows/windows-desktop.yml` 仅 `workflow_dispatch` 在 Windows runner 上执行，见 `docs/release.md`） |
| `node scripts/android-release.mjs <version-code\|stage\|verify-assets\|verify-apk>` | Android 发布产物工具：打印 versionCode、暂存 `Note_<v>_arm64-v8a.apk` + `SHA256SUMS.txt`、校验暂存资产哈希、用 aapt2 / apksigner 核对包名 / versionName / versionCode / arm64-v8a / v2+ 签名（真实打包由 `.github/workflows/android.yml` 的 `workflow_dispatch` 或 `pnpm release` 的 `android` 阶段执行，本地构建 `pnpm --filter @note/mobile run android:build`，见 `docs/release-android.md`） |
| `pnpm release <patch\|minor\|major\|x.y.z>` | 一键发版：preflight（含 HEAD 的 CI 门禁与 `release-notes/v<version>.en.md` 双语说明校验）→ 版本号八处同步（含 Android 三文件）+ CHANGELOG 归档 + README.md / README_EN.md 下载段 → verify → 桌面构建与 E2E 并发（`--no-e2e` 跳过）→ 刷新 deploy → commit/tag → 草稿 Release（macOS）→ 触发并等待 Windows 构建 → 触发并等待 Android 签名构建 → 三平台 11 个产物核对后转正 Latest → 推送 note-deploy（`--dry-run` 预览、`--from` 续跑、`--skip` 连带跳过、`--allow-red-ci`、`--windows-timeout`、`--android-timeout`，见 `docs/release.md`） |

## 部署与运维（BYOC 自己的 Cloudflare）

| 命令 | 作用 |
|---|---|
| `pnpm selfhost` | 一条命令部署到自己账号（幂等；`--dry-run` 只打印计划） |
| `pnpm selfhost:doctor` | 自检：登录/配置/资源/迁移/密钥/健康检查；服务端 `/api/v1/health` 的 `version` 须与仓库 `package.json` 一致（不一致判失败，提示重跑升级） |
| `pnpm selfhost:upgrade` | 升级：记 D1 回滚点 → 只跑新增迁移 → 重新部署 |
| `pnpm selfhost:bundle` | 重新生成仓库里的 `deploy/` 独立部署包（Deploy to Cloudflare 按钮用） |
| `pnpm deploy:worker` | 直接 `wrangler deploy`（自部署流程之外的手动用） |
| `pnpm backup:restore -- --from dir\|r2` | 校验分片并生成/执行空实例恢复 SQL（见 `docs/deploy.md`） |
| `node scripts/measure-limits.mjs` | 对着真实部署测 D1 语句数与 CPU（M5-01 报告用） |

## 流程

| 命令 | 作用 |
|---|---|
| `pnpm close-card <卡ID> --summary "…" --changelog "…"` | 任务卡收尾：卡尾注 + `docs/tasks/README.md` 状态 + `CHANGELOG.md` Unreleased 用户语言条目；完成后自动移入 `docs/tasks/archive/` 并改写索引链接；验收清单有未勾项会拒绝（`--force` 记偏差并自动记入本地偏差账本 `.metrics/deviations.json`，未清零 ≥ 2 项时拒绝下一张卡收尾），不写 CHANGELOG 用 `--no-changelog`；`--dry-run` 预览；M/L 卡对照 `.metrics/gate.json` 做证据门硬校验（缺失 / 过期可 `--force` 记偏差，未列入白名单的失败不得 `--force`） |
| `pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"` | 清零偏差账本里某张卡的未清零偏差（补齐证据或转已知缺口卡后执行；缺 `--note` 拒绝） |
| `pnpm docs:budget` | 活文档预算体检：总量 / 预算占比、最大 10 篇、90 天未改文档、缺「最近复核」与超过 6 个月未复核清单（口径同 `verify:docs-facts`，不含任务卡 / ADR / 归档）；≥ 90% 禁止上调，只能归档 / 合并 / 删减 |
| `pnpm metrics` / `pnpm metrics --week` | 按需从 git、任务卡与偏差账本生成本地度量报告 `.metrics/agent-log.md`（改动规模 / 单卡提交 / 验收勾选 / 7 天内 fix 引用 / S 快线段 / 大卡清单 / 逃逸清单（是否带回归测试）/ 偏差账本）/ 近 7 天周报 `.metrics/week.md`（提交 / 卡 / S 档 / 返工 / 大提交 / 无卡提交 / 文档预算 + 三问）；已 gitignore，不入库 |
| `pnpm hooks:install` | 启用仓库自带 git 钩子（`core.hooksPath=scripts/git-hooks`）：commit-msg 校验单卡、提交归因（卡号或 `[S]`）、`fix` 带回归测试或 `无需回归:` 说明、`A2-approved:` 痕迹（`scripts/verify/*`、`docs/spec/*`）、禁入库路径、deploy 仅发版、ADR 先于实现、Prettier（暂存改动文件棘轮：新增 / 原干净文件被改乱拦截，存量脏文件跳过） |
| `pnpm adr:review` | 月度 ADR 复审清单：采纳 ADR 中缺复审日期 / 复审到期 / 90 天未触碰 / 保护文件近 30 天改动 > 5 次的条目，写入 `.metrics/adr-review.md`（不入库） |
| `pnpm adr:review` | 月度 ADR 复审清单：采纳 ADR 中缺复审日期 / 复审到期 / 90 天未触碰 / 保护文件近 30 天改动 > 5 次的条目，写入 `.metrics/adr-review.md`（不入库） |
| `pnpm format:changed` | 只对本次改动的文件（对比 HEAD + 未跟踪）跑 Prettier `--write`；不整仓格式化 |
| `pnpm lint` / `pnpm format` | oxlint（correctness，已并入 `check`）/ Prettier 格式化（配置见 `.prettierrc.json`，全量格式化待 T1） |
| `pnpm release <版本>` | 一条命令发版（阶段与选项见 `docs/release.md`）；`pnpm release:dry <版本>` 等价于加 `--dry-run` |

## 子包脚本速查

| 包 | 脚本 |
|---|---|
| `@note/core` / `@note/sync` / `@note/local-db` / `@note/worker` / `@note/web` | `typecheck`、`test` |
| `@note/local-db` | `test:rust`（`cargo test`，经 `scripts/rust-test.mjs`） |
| `@note/web` | `dev`、`build`、`preview` |
| `@note/worker` | `dev`、`deploy`、`db:migrate:local` |
| `@note/desktop` | `desktop:dev`、`desktop:build`、`tauri` |