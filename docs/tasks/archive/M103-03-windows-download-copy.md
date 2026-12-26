# M103-03 · Windows 下载入口文案与 README 安装说明（首包发布后）

档位：M
何时读我：首个 Windows 安装包真实发布后，更新 README 下载段、网页版/设置页下载文案并做首包验收时。上游：`docs/release.md`「Windows 桌面端构建与发布（GitHub Actions）」、`README.md`；依赖：M103-01（已完成）、M103-02（建议先完成）；阻塞：GitHub Release 上已有真实 Windows 产物。

## 目标
1. GitHub Release 首次包含可用的 Windows 安装包后，把 README、网页版/设置页与关于页的下载引导从「仅 macOS（Apple Silicon）」更新为 macOS + Windows 双平台，并补 Windows 安装/校验/放行/卸载说明。
2. 让发版脚本自动维护新的双平台 README 下载段，后续 `pnpm release` 不再把 README 改回仅 macOS。

## 非目标
不改变现有 macOS 下载与更新链路；不做 Windows 代码签名/EV（未签名 SmartScreen 放行写清即可）；不新增 Windows 架构（首期仅 x64）；不重新发版（由下一次正常 `pnpm release` 或单独文档提交上线）；不改 Rust/前端运行时逻辑（归 M103-02）。

## 开始前必须确认（必要说明）
1. Release 资产齐全且脚本识别通过：`Note_<v>_x64-setup.exe`、`Note_<v>_x64-setup.nsis.zip` + `.sig`、`SHA256SUMS-windows.txt`、合并后的 `latest.json`（同时含 `darwin-aarch64` 与 `windows-x86_64`）；若 workflow 首跑产物文件名与 `scripts/windows-release-lib.mjs` 模式不一致，先修脚本再写文档。
2. 在真实 Windows 11 上走一遍：安装（currentUser、免管理员）→ 启动创建笔记 → 导出并定位文件 → 应用内更新检查 → 卸载后数据目录仍在；记录实际路径、SmartScreen 文案与是否出现 UAC。
3. README 当前「下载安装（macOS · v…）」紧凑段与顶部下载按钮由 `scripts/release-lib.mjs` 的 `renderReadmeDownloadSection` / 紧凑段渲染与 README 更新逻辑维护，改 README 结构时同步改这两个渲染函数与 `release-lib.test.mjs`。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 核对首个 Windows Release 资产与真实文件名；在 Windows 11 完成安装/导出/更新/卸载走查并记结论 | Release 页面、卡尾验收证据 | 资产 `SHA256SUMS-windows.txt` 与本地实算一致；实机走查清单 | 首个 Windows Release |
| 2 | README：顶部下载入口与「下载安装」段改为双平台（macOS Apple Silicon + Windows x64）；Windows 段写下载文件、校验命令（`Get-FileHash` / `certutil`）、SmartScreen「更多信息 → 仍要运行」、Win10+ / WebView2、卸载不删本地数据与数据目录位置 | `README.md`、`scripts/release-lib.mjs`、`scripts/release-lib.test.mjs` | `pnpm test:release`；`node --test scripts/release-lib.test.mjs`；渲染结果快照/断言同时含 mac 与 win 文件名 | 步 1 |
| 3 | 前端下载引导：`platformCopy.ts` 的 Web / mobile / About 三处从「仅 macOS」改为双平台；Web 端下载入口按访问者平台给对应安装包（或以并列按钮 + OS 自动推荐）；设置 › 外观与关于同步；测试同步 | `apps/web/src/design/platformCopy.ts`、`platformCopy.test.ts`、`components/settings/SettingsAppearance.tsx`、`SettingsAbout.tsx`、相关快照 | vitest；`pnpm screenshot` 或 E2E 相关断言（浅/深、桌面/移动） | 步 1 |
| 4 | 文档与标注收口：`docs/release.md`、`apps/desktop/AGENTS.md` 中 Windows 运行时「尚未适配 / 未发布」标注改为实际状态；CHANGELOG Unreleased；`pnpm verify` | 文档、`CHANGELOG.md` | `pnpm verify` 全绿 | 步 1–3 |

## 验收标准（可测）
- [ ] 任务卡尾附首个 Windows Release 的资产清单（实际文件名）、SHA-256 校验结果与 Windows 11 安装/导出/更新/卸载走查结论；找不到实机则写明「未取得 + 原因」，不勾此条
- [x] README 顶部下载入口与「下载安装」段同时覆盖 macOS（Apple Silicon）与 Windows（x64）：Windows 段含校验命令、SmartScreen 放行步骤、系统要求（Windows 10 及以上 x64，ARM 设备经 x64 模拟）、安装位置与卸载保留数据说明
- [x] `scripts/release-lib.mjs` 的 README 下载段渲染与单测同步更新：`pnpm test:release` 通过，且发版时不会再生成「仅 macOS」的下载段
- [x] `platformCopy.ts`（Web / mobile / About）与设置页下载引导改为双平台，不再出现「目前提供 macOS」「仅 macOS」文案；相关 vitest 通过；Web 端首屏预算不变（`verify:budget` 通过）
- [x] `docs/release.md`、`apps/desktop/AGENTS.md` 的 Windows 状态与发布准备一致；`pnpm verify` 全绿

## 涉及文件（预期）
`README.md`、`scripts/release-lib.mjs`、`scripts/release-lib.test.mjs`、`apps/web/src/design/platformCopy.ts`、`apps/web/src/design/platformCopy.test.ts`、`apps/web/src/components/settings/SettingsAppearance.tsx`、`SettingsAbout.tsx`、`docs/release.md`、`apps/desktop/AGENTS.md`、`CHANGELOG.md`。

## 规模 / 风险
约 8–10 文件 / 约 200–350 行。风险：中——依赖真实 Windows Release 与实机验收；README 下载段由发版脚本重写，改结构必须同步改脚本与单测，否则下次发版回退为仅 macOS；前端下载入口改动会影响首屏/设置页快照，需跑截图与预算守卫。

## 实际改动与偏差


- 实现：`README.md` 顶部入口改为「下载桌面端 v0.2.0」，「下载安装（macOS / Windows · v0.2.0）」双平台段含 Windows x64 安装包 `Note_<v>_x64-setup.exe`、`SHA256SUMS-windows.txt`、PowerShell `Get-FileHash` 校验、SmartScreen「更多信息 → 仍要运行」、Win10+ x64 / ARM 模拟 / WebView2 / 卸载保留数据；`scripts/release-lib.mjs` 的 `renderDownloadSection` 与 `renderDownloadSectionCompact` 同步双平台并收紧紧凑段正则（覆盖旧版「适用于 Apple Silicon」编号列表，避免残留旧内容）；`platformCopy.ts` 关于页改为「下载桌面客户端」并说明双平台与未签名放行，`platformCopy.test.ts` 断言同步；`docs/release.md`、`apps/desktop/AGENTS.md` 补 README 发版自动重写说明。
- 验收证据：`pnpm test:release` 28/28 通过（含 `updateReadmeDownload` 双平台与版本号/顶部链接重写断言）；`updateReadmeDownload(README, '0.2.1')` 预演：顶部入口与段标题、dmg / exe 文件名、校验和文件名全部变为 0.2.1 且保留 macOS 说明；`vitest`（`platformCopy.test.ts`、`copy.test.ts`）20/20 通过；`pnpm verify` 全绿（17 步含 guards / docs-facts / coverage / build / budget，17.2s）。
- 偏差（未取得）：验收第 1 条要求首个真实 Windows Release 资产清单与 Windows 11 安装/导出/更新/卸载走查——v0.2.1 尚未发布且无 Windows 实机，故保持未勾选并写「未取得」；发布后由 `windows-desktop.yml` 自动上传并合并 `latest.json`，届时在交付说明中回报实际资产与是否全部成功。Web/设置页的下载入口仅在「设置 › 关于」保留（M105-01 已收口），未新增首屏或移动端入口；`platformCopy` 描述按实际页面结构改为双平台说明。
双平台下载说明落地：README 顶部与下载段、发版脚本紧凑段渲染与单测、关于页文案同步 macOS/Windows，Windows 校验与 SmartScreen 放行写清；pnpm test:release 与 pnpm verify 全绿。首个 Windows Release 实机走查未取得，见卡尾。
偏差：验收未勾 1 项（--force 收尾，未勾项见验收清单）
