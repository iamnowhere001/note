# M150-01 · GitHub Release 中英双语说明、发布资产规范化命名与英文 README

档位：L
何时读我：改 GitHub Release 说明格式、发布资产文件名（`scripts/release*.mjs`、`scripts/windows-release*.mjs`、`.github/workflows/windows-desktop.yml`）、官网 Release 同步（`apps/site/scripts/sync-release.mjs`）或 `README.md` / `README_EN.md` 时。上游：`docs/release.md`。

## 目标
1. GitHub Release 正文固定为「## 中文 + ## English」双语两段：中文直接取 `CHANGELOG.md` 该版本段条目（单源，去掉 `### Added` 小标题与 `**主题**：` 的冒号），英文取 `release-notes/v<version>.en.md`（与中文条目逐条对应）；缺英文文件或条数不一致时 `preflight` / `publish` 直接拒绝并给出提示；`--notes-file` 仍可整份覆盖。
2. GitHub Release 资产按 Quiet 形式规范化命名并补齐当前支持的平台（macOS Apple Silicon + Windows x64）：
   - macOS：`note-<v>-macos-arm64.dmg`、`.dmg.sha256`、`note-<v>-macos-arm64.app.tar.gz`、`.app.tar.gz.sha256`、`.app.tar.gz.sig`
   - Windows：`note-<v>-windows-x64-setup.exe`、`.exe.sig`、`.exe.sha256`
   - 共用 `latest.json`（应用内更新清单，url 指向规范化后的更新包名）；不再上传 `SHA256SUMS.txt` / `SHA256SUMS-windows.txt`
3. 新增英文版 `README_EN.md`（与中文 README 同结构，顶部互链）；`pnpm release` 的 `bump` 阶段同步重写两份 README 的下载段版本号、链接与文件名。
4. 文档与单测同步（`docs/release.md`、`docs/release-app-update.md`、`docs/commands.md`、`apps/desktop/AGENTS.md`、官网 `sync-release.mjs`）。

## 非目标
不新增 Linux / Android / macOS Intel 构建（只覆盖当前支持的 macOS Apple Silicon 与 Windows x64）；不改应用内更新协议与 `latest.json` 的平台键（`darwin-aarch64` / `windows-x86_64`）；不改 `CHANGELOG.md` 历史版本段与已发布 v0.2.2 的资产（旧资产仍可下载）；不引入新依赖。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 资产命名与双语说明纯函数（`macosAssetNames` / `windowsAssetNames` / `buildBilingualReleaseNotes` / `missingDualPlatformAssets` / `releaseManifestIssues` / 两份 README 下载段渲染） | `scripts/release-lib.mjs`、`scripts/release-lib.test.mjs` | 先红后绿：`node --test scripts/release-lib.test.mjs` | — |
| 2 | macOS 发布脚本按规范名暂存副本、写 `.sha256`、`latest.json` 指向新更新包名并按暂存目录上传 | `scripts/release.mjs` | `pnpm test:release` + `node scripts/release.mjs --dry-run` | 1 |
| 3 | Windows 发布脚本 `prepare` 暂存规范名 + `.sha256`、`publish` 上传暂存文件、workflow 产物路径更新 | `scripts/windows-release.mjs`、`scripts/windows-release-lib.mjs`、`.github/workflows/windows-desktop.yml`、`scripts/windows-release*.test.mjs` | `pnpm test:release`（fake gh 全链路） | 1 |
| 4 | 发版编排接入双语说明：`preflight` 校验 `release-notes/v<version>.en.md`，`publish` 写入双语 `RELEASE_NOTES.md` | `scripts/release-flow.mjs`、`scripts/release-remote.test.mjs` | `pnpm release 0.3.0 --dry-run`（缺英文文件时告警）+ 单测 | 1 |
| 5 | 英文 README + 中文 README 互链 + 官网 release sync 命名适配 + 文档回写 | `README_EN.md`、`README.md`、`apps/site/scripts/sync-release.mjs`、`docs/release.md`、`docs/release-app-update.md`、`docs/commands.md`、`docs/README.md`、`apps/desktop/AGENTS.md` | `pnpm verify`（守卫含断链/文档事实）+ 当前 README 重写单测 | 1 |
| 6 | 收尾：全量验证、dry-run 留证、`close-card` | `CHANGELOG.md`、任务卡、索引 | `pnpm verify` + `pnpm verify:full` | 1–5 |

## 验收标准（可测）
- [x] `release-lib.mjs` 提供规范资产名纯函数：macOS `note-<v>-macos-arm64.{dmg,dmg.sha256,app.tar.gz,app.tar.gz.sha256,app.tar.gz.sig}`、Windows `note-<v>-windows-x64-setup.exe{.sig,.sha256}`；`releaseAssetPaths` / `missingDualPlatformAssets` / `releaseManifestIssues` 均按新名校验且单测覆盖
- [x] `buildBilingualReleaseNotes` 输出 `## 中文`（取 CHANGELOG 条目、`**主题**：`→`**主题** `、去 `### Added`）与 `## English` 两段；英文缺文件 / 非列表行 / 中英条数不一致均报问题；单测覆盖
- [x] `scripts/release.mjs` 把 dmg / 更新包 / 签名 / `.sha256` / `latest.json` 暂存到 `target/release/bundle/release-assets/` 并按规范名上传，`latest.json` 的 macOS url 指向规范更新包名（`--dry-run` 与代码路径一致）
- [x] Windows `prepare` 在 `bundle/windows/` 产出规范名安装包副本 + `.exe.sig` + `.exe.sha256` + `latest-windows.json`（url 为新名）；`publish` 上传暂存文件并最后覆盖 `latest.json`；`windows-release.test.mjs` 覆盖
- [x] `release-flow.mjs` 的 `preflight` 检查 `release-notes/v<version>.en.md`（缺失/条数不符时 dry-run 告警、正式拒绝）；`publish` 默认写双语 `RELEASE_NOTES.md`，`--notes-file` 仍可覆盖
- [x] `README_EN.md` 上线并与 `README.md` 互链；`updateReadmeDownload` / `updateReadmeDownloadEn` 能把两份 README 的下载段改写为新版本号 + 新资产名（当前 README 实跑单测）
- [x] 官网 `sync-release.mjs` 按新资产名挑安装包与 `.sha256`；`docs/release.md`（≤200 行）、`docs/release-app-update.md`、`docs/commands.md`、`apps/desktop/AGENTS.md`、`docs/README.md` 回写一致
- [x] `pnpm test:release`、`pnpm verify`、`pnpm verify:full` 全绿；`pnpm release 0.2.3 --dry-run --skip desktop --skip e2e --skip publish --skip windows --skip promote --skip deploy` 输出显示双语说明检查与 README 更新

## 涉及文件（预期）
改 `scripts/release-lib.mjs`、`scripts/release.mjs`、`scripts/release-flow.mjs`、`scripts/windows-release-lib.mjs`、`scripts/windows-release.mjs`、`scripts/release-lib.test.mjs`、`scripts/windows-release-lib.test.mjs`、`scripts/windows-release.test.mjs`、`scripts/release-remote.test.mjs`、`.github/workflows/windows-desktop.yml`、`apps/site/scripts/sync-release.mjs`、`README.md`、`docs/release.md`、`docs/release-app-update.md`、`docs/commands.md`、`docs/README.md`、`apps/desktop/AGENTS.md`、`docs/tasks/README.md`、`CHANGELOG.md`；新增 `README_EN.md`、`docs/tasks/M150-01-release-bilingual-assets.md`。

## 规模 / 风险
约 20 文件 / 约 500–650 行。风险：中——资产改名会同时影响 `latest.json` 更新地址、Windows CI 上传与官网下载链接，需保证 `latest.json` 的 url 与实际上传文件名一致（单测 + 假 gh 覆盖；真实链路由下次发版验收）。v0.2.2 已发布资产保留旧名，不发版不改线上链接。

## 实际改动与偏差



实际改动（按拆解）：
1. `scripts/release-lib.mjs`：新增 `PRODUCT_SLUG='note'`、`WINDOWS_ASSET_ARCH='x64'`、`MACOS_STAGE_REL`、`RELEASE_NOTES_DIR='release-notes'`、`macosAssetArch`、`macosAssetNames`、`windowsAssetNames`、`releaseAssetList`、`releaseAssetPaths`、`missingDualPlatformAssets`、`releaseManifestIssues`（新增 url basename 必须为规范更新包名）、`releaseNotesTranslationPath`、`releaseNoteBullets`、`parseReleaseNotesTranslation`、`buildBilingualReleaseNotes`、`updateReadmeDownloadEn`；`updateReadmeDownload` 改写为新资产名；`missingReleaseAssets` 改为双平台资产清单（9 个）。不再生成 `SHA256SUMS.txt` / `SHA256SUMS-windows.txt`。
2. 新增 `scripts/release-stage.mjs`（34 行）：`sha256File`、`stageMacosAssets`（复制 dmg / 更新包 / 签名到 `target/release/bundle/release-assets/` 为规范名并写 `<sha256>  <文件名>\n` 的 `.sha256`，原始 Tauri 产物保留）、`copyManifestToStage`。
3. 新增 `scripts/release-notes.mjs`（25 行）：`resolveReleaseNotes({ root, version, zhSection })` 读取 `CHANGELOG.md` 版本段与 `release-notes/v<version>.en.md`，组合为 `## 中文` + `## English` 正文；缺英文文件 / 条数不一致时返回 `issues`。
4. `scripts/release.mjs`：构建后暂存 macOS 规范名资产、`latest.json` 的 `darwin-<arch>` url 指向 `note-<v>-macos-<arch>.app.tar.gz` 并复制入暂存目录，上传暂存目录 6 个文件；`--dry-run` 打印暂存与更新地址说明。
5. `scripts/windows-release-lib.mjs` / `scripts/windows-release.mjs`：`prepare` 在 `bundle/windows/` 复制出 `note-<v>-windows-x64-setup.exe` + `.exe.sig` + `.exe.sha256` + `latest-windows.json`（旧 `nsis.zip` 兼容为 `.nsis.zip` + `.nsis.zip.sig`）；`publish` 上传暂存文件并最后覆盖 `latest.json`。`.github/workflows/windows-desktop.yml` 的 artifact 路径同步。
6. `scripts/release-flow.mjs`（598 行）：`preflight` 在 publish 启用且未传 `--notes-file` 时校验双语说明（dry-run 告警、正式拒绝）；`publish` 写 `target/release/bundle/RELEASE_NOTES.md`（双语）；`bump` 同时改写 `README.md` 与 `README_EN.md` 下载段；`commit` 的 `releasePaths` 含 `README_EN.md`；dry-run 列出「发布资产」9 个名称。
7. 新增 `README_EN.md`（194 行，与中文 README 同结构并互链，顶部语言切换写 `English`）；`README.md` 顶部加 `English` 链接；`apps/site/scripts/sync-release.mjs` 按 `^note-.*-macos-.*\.dmg$` / `^note-.*-windows-.*-setup\.exe$` 及 `.sha256` 筛选；`docs/release.md`、`docs/release-app-update.md`、`docs/commands.md`、`apps/desktop/AGENTS.md` 同步。
8. 测试：`scripts/release-lib.test.mjs`、`scripts/windows-release-lib.test.mjs`、`scripts/windows-release.test.mjs`、`scripts/release-remote.test.mjs` 全部改为新名并新增「stageMacosAssets 暂存 / resolveReleaseNotes 双语校验」用例。

偏差与已知项：
- 为守住单文件 ≤600 行守卫，把暂存与说明解析拆成 `scripts/release-stage.mjs`、`scripts/release-notes.mjs`（预期文件中未列，属同层拆分）；新增测试放在 `scripts/release-lib.test.mjs` 末尾，未新建测试文件，`pnpm test:release` glob 未改。
- 英文发布说明目录放在仓库根 `release-notes/`（不在 `docs/` 活文档区，避免占用文档行数预算与 ORPHAN_DOC 守卫），格式见 `docs/release.md`；当前未创建任何版本文件（避免猜测下个版本号），下次发版前按 CHANGELOG 该版本条目数创建 `release-notes/v<version>.en.md`。
- `README.md` / `README_EN.md` 的当前 v0.2.2 下载段保持旧资产名（已发布 v0.2.2 资产未改名，链接仍有效）；下次 `pnpm release` 的 `bump` 会重写为新版本号 + 新资产名。
- `docs/README.md` 未改（本次无新增文档入口需要登记）；已发布 v0.2.2 资产、`apps/site/src/data/releases.json` 与 `CHANGELOG.md` 历史段未动。
- 仅覆盖 macOS Apple Silicon 与 Windows x64，未新增 macOS Intel / Linux / Android 构建。

## 验收证据

- 验收 1（资产纯函数）：`pnpm test:release` → 53 tests / 53 pass，覆盖 `macosAssetNames`、`windowsAssetNames`、`releaseAssetPaths`、`missingDualPlatformAssets`、`releaseManifestIssues`（url 非规范名报问题）。
- 验收 2（双语说明纯函数）：`pnpm test:release` 中 `buildBilingualReleaseNotes` 用例覆盖 `## 中文` / `## English`、`**主题**：`→`**主题** `、去 `### Added`、缺英文文件 / 非列表行 / 条数不一致报问题。
- 验收 3（macOS 暂存与上传）：`node scripts/release.mjs --dry-run` 输出「将检查 target/release/bundle/macos/Note.app 签名状态，把 dmg / 更新包 / 签名按规范名暂存到 target/release/bundle/release-assets/…」「latest.json…macOS 更新地址指向 note-0.2.2-macos-arm64.app.tar.gz」；新增单测 `stageMacosAssets 按规范名暂存 dmg / 更新包 / 签名与 .sha256，并把 latest.json 复制进暂存目录`（断言 6 个文件与 `.sha256` 内容哈希一致）。
- 验收 4（Windows 暂存与上传）：`scripts/windows-release.test.mjs` 覆盖 `prepare` 产出 `note-0.3.0-windows-x64-setup.exe` + `.exe.sig` + `.exe.sha256` + `latest-windows.json`、`publish` 上传暂存文件并最后上传 `latest.json`（假 gh 全链路）。
- 验收 5（flow 双语校验）：`node scripts/release-flow.mjs 0.3.0 --dry-run --skip deploy` 输出「⚠ 发布说明不完整：缺少英文发布说明 release-notes/v0.3.0.en.md…正式发版会拒绝」「GitHub Release：…说明为「## 中文 + ## English」双语」「核对双平台 9 个产物（macOS 6 + Windows 3，latest.json 共用）」；单测 `resolveReleaseNotes：缺英文文件或条数不一致时给出问题，齐全时产出双语正文` 通过；`release-remote.test.mjs` 覆盖发布接口上传双语说明。
- 验收 6（英文 README）：`README_EN.md` 存在，`updateReadmeDownloadEn` 单测读取真实 `README_EN.md` 并将下载段改写为新版本号 + 新资产名；`pnpm verify:guards` 通过（含文档断链与文档事实检查）。
- 验收 7（文档与官网）：`docs/release.md`（182 行 ≤ 200）、`docs/release-app-update.md`、`docs/commands.md`、`apps/desktop/AGENTS.md` 已回写；`apps/site/scripts/sync-release.mjs` 按新名正则筛选并随 `pnpm verify` 通过。
- 验收 8（全量验证）：`pnpm check` 成功（14 tasks，oxlint 0 warnings / 0 errors）；`pnpm verify` → `VERIFY_OK（共 8.6s）`；`pnpm verify:full` → `VERIFY_FULL_OK（共 213.4s，266 passed / 5 skipped）`。首次 `verify:full` 有 2 个 UI E2E（`experience.spec.ts:106`、`trash.spec.ts:96`）在并行负载下失败，单独重跑该两个 spec 16/16 通过，二次 `verify:full` 全绿；本次未改任何 UI 代码。
发布资产改为 note-<版本>-<平台>-<架构> 规范命名（macOS arm64 + Windows x64 共 9 个产物）；Release 说明默认输出「中文 + English」双语，英文取自 release-notes/v<版本>.en.md；新增 README_EN.md 并在发版 bump 时同步改写两份 README 下载段。
