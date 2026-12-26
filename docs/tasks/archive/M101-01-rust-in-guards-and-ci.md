# M101-01 · Rust 纳入守卫与 CI（.rs 红线 + quick 拆分 + clippy/test）

档位：M
何时读我：调整 `scripts/verify/guards.mjs` 的扫描范围、拆 `apps/desktop/src-tauri/src` 的 Rust 模块或改 `.github/workflows/ci.yml` 的 Rust job 时。上游：`docs/architecture/overview.md` §5 质量门。

## 目标
1. `verify:guards` 的代码扫描纳入 `.rs`：Rust 文件同样受单文件 ≤ 600 行、无跳过测试（`#[ignore]`）、无调试残留（`dbg!` / `println!` / `eprintln!`，`build.rs` 的 `cargo:` 指令与测试豁免）、无密钥、无控制字符约束；Rust 集成测试目录（`/tests/`）与 TS 测试文件一样豁免行数上限。
2. `apps/desktop/src-tauri/src/quick.rs`（608 行）按职责拆成托盘 / 深链 / 系统集成子模块，`quick` 对 `lib.rs` 的调用路径只多一层子模块，桌面端命令与行为不变。
3. 两个 Rust 工程 `cargo clippy --all-targets -- -D warnings` 零告警、`cargo test` 全过（修掉既有 11 条 clippy 告警：quick 的 Copy clone、deploy 的 div_ceil 与 ring provider deprecated、lib 的 large_enum_variant / redundant_closure、update 的 expect_err、search 的 trim_split_whitespace、contract 的 needless_as_bytes）。
4. CI 新增 `rust` job：固定 Rust 1.100.1 + clippy，Linux 装 Tauri 系统库，对 `note-local-db` 与 `note-desktop` 跑 clippy + test；`deploy/` 已入库，build.rs 可直接读取。
5. `pnpm verify` 全绿（VERIFY_OK），`pnpm test:contract` 真跑通过（不跳过）。

## 非目标
不改本地库表结构、迁移、同步协议与任何前端逻辑；不改桌面端命令签名与前端桥接；不引入新 Rust 依赖；不做 rustfmt 全量重排（现有 Rust 未按 rustfmt 格式化，格式统一另卡处理）。

## 验收标准（可测）
- [x] 红：`CODE_EXT` 加 `.rs` 后 `node scripts/verify/guards.mjs` 报 `FILE_TOO_LONG`（quick.rs 609 行，守卫口径）
- [x] 绿：拆分后 `verify:guards` 通过；临时注入 601+ 行 `.rs`、`#[ignore]`、`dbg!`/`println!` 各触发 `FILE_TOO_LONG` / `NO_SKIPPED_TEST` / `NO_CONSOLE`（验证后已还原）
- [x] 拆分后各文件 ≤ 600 行（quick.rs 306 / tray.rs 108 / system.rs 156 / deeplink.rs 61），`cargo test` 桌面端 26 passed、local-db 3 + 24 passed
- [x] 两工程 `cargo clippy --all-targets -- -D warnings` 零告警
- [x] `.github/workflows/ci.yml` 新增 `rust` job，`pnpm verify` → `VERIFY_OK`

## 验收证据
- 红：`node scripts/verify/guards.mjs` → `FILE_TOO_LONG: apps/desktop/src-tauri/src/quick.rs — 609 行 > 600 行`
- 探针（改完还原）：`_guard_probe.rs` 608 行 → `FILE_TOO_LONG`；`#[ignore]` → `NO_SKIPPED_TEST`；`dbg!(1); println!("x");` → 2 条 `NO_CONSOLE`；删除探针后 `GUARDS_OK`（973 文件 / 304 文档）
- Rust：`cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` → 26 passed（含原 3 个 quick 测试，路径变为 `quick::tests` / `quick::system::tests` / `quick::tray::tests`）；`cargo test --manifest-path packages/local-db/rust/Cargo.toml` → 3 + 24 passed；两工程 clippy `-D warnings` 均 0 告警
- 质量门：`pnpm verify` → `VERIFY_OK（共 10.4s）`（含 `test:contract` 2.1s 真跑 Rust）

## 涉及文件（预期）
`scripts/verify/guards.mjs`、`apps/desktop/src-tauri/src/{quick.rs,quick/tray.rs,quick/deeplink.rs,quick/system.rs,lib.rs,deploy.rs,update.rs}`、`packages/local-db/rust/src/search.rs`、`packages/local-db/rust/tests/contract.rs`、`.github/workflows/ci.yml`、`docs/architecture/overview.md`、`docs/commands.md`、`AGENTS.md`、`docs/tasks/README.md`

## 规模 / 风险
约 15 文件 / 约 250 行。风险：低——拆分以移动代码为主，`lib.rs` 仅命令注册路径加子模块一层；CI 只新增 job，不改既有 verify / e2e。已知缺口：GitHub Actions 的 Linux Tauri 系统库安装无法在本机验证，首次推送后需看 CI 结果；桌面端测试依赖 macOS 专属命令的 `cfg` 桩，Linux 上编译验证由 rust job 覆盖。

## 实际改动与偏差

守卫 CODE_EXT 纳入 .rs（≤600 行、#[ignore]、dbg!/println! 调试残留；Rust tests/ 豁免行数）；quick.rs 拆为 quick/{tray,deeplink,system}.rs，命令路径改为 quick::tray / quick::system，并修 11 条 clippy 告警；CI 新增 rust job（Rust 1.100.1 + clippy + cargo test，local-db 与 desktop）。偏差：未做 rustfmt 重排（格式统一另卡）；Linux Tauri 系统库安装未在本机验证。
