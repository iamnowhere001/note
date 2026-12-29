# M169-01 · UI 体验机检骨架（Q2）

档位：M
何时读我：调整 `pnpm ui:audit` 的检查项、路由表或查看 UI 机检输出约定时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) Q2。

## 目标

新增 `pnpm ui:audit <路由…>`：对指定页面在桌面浅色（1440×900）与移动浅色（390×844）下输出机检结果——axe serious/critical 违规、横向溢出、命中区 < 44px 提示、reduced-motion 下仍在跑的动画提示；错误项（axe / 横向溢出）非零退出，提示项仅打印；纯函数选择逻辑入 `scripts/ui-audit-lib.mjs` 并单测；`ui-checklist.md` / `docs/commands.md` / `AGENTS.md` 写入用法。

## 非目标

不替代主观截图自评；不纳入 `pnpm verify`（按需运行）；不做视觉快照入库（留待后续）。

## 验收标准（可测，每条须能指向证据）

- [x] `scripts/ui-audit-lib.mjs` 单测：路由解析（别名 / 原始 `#/` / 未知）、结果汇总（错误与提示分级）
- [x] `pnpm ui:audit home --list` / 实际运行对 `home` 输出桌面与移动两行汇总，真实跑通 axe + 溢出 + 命中区 + reduced-motion
- [x] `docs/design/ui-checklist.md`、`docs/commands.md`、`AGENTS.md` 写入命令与「新 UI 卡附 ui:audit 输出」约定
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`scripts/ui-audit-lib.mjs`、`scripts/ui-audit-lib.test.mjs`、`scripts/ui-audit.mjs`、`package.json`、`docs/design/ui-checklist.md`、`docs/commands.md`、`AGENTS.md`

## 规模 / 风险

约 7 文件 / 230 行；风险：开发服务器启动与页面懒加载慢（脚本自启 Vite，结束清理）；命中区检查先以提示输出，避免存量页面误报阻塞。

## 实际改动与偏差



- 实测：`node --test scripts/ui-audit-lib.test.mjs` 3/3；`pnpm ui:audit home settings` 两视口通过（移动端命中区提示：home 7 个、settings 20 个，存量暂只提示）；`pnpm verify` 全绿（9.4s）。
- 偏差：命中区仅在移动视口提示、桌面不检查；reduced-motion 提示排除无限循环动画（如加载指示），错误项只含 axe serious/critical 与横向溢出。
- 文件：新增 `scripts/ui-audit.mjs`、`ui-audit-lib.mjs` 及测试；改 `package.json`、`docs/design/ui-checklist.md`、`docs/commands.md`、`AGENTS.md`、`docs/tasks/README.md`。
新增 pnpm ui:audit 体验机检骨架并接入自检清单与命令文档
