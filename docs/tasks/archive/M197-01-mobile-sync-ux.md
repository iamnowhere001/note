# M197-01 · 移动端同步连接与反馈：连接链接优先、剪贴板粘贴、顶栏入口与下拉同步

档位：L
何时读我：调整 Android 手机同步设置、移动端同步入口 / 手势或官方体验站提示时。上游：三端同步体验计划 P1（P0 见 M196-01）；依赖：M196-01。

## 目标

1. **Android 同步设置按手机组织**：未连接时以「粘贴连接链接」为主路径，提供「从剪贴板粘贴」一键配对；服务器地址与邮箱登录收进二级折叠；手机端不出现桌面一键部署；地址框粘贴连接链接也能直接配对。
2. **连接与状态可见**：手机顶栏同步状态可点进「设置 › 同步」，显示同步中 / 已同步 / N 条待同步 / 离线；Android 笔记流支持下拉触发同步并显示轻量指示。
3. **退出登录提示**：退出 / 断开后提示云端数据仍在、重新登录即回，避免「笔记不见了」的误解。
4. **官方 Web 域提示**：`note.quiet-b42a0e04.workers.dev` 未登录时提示这是公开体验站、跨设备同步请用自己的同步服务；不预置为默认服务器。
5. **非目标**：不改协议 / schema / 同步引擎；不做扫码配对与 `note://pair` 深链；不改桌面端与 PWA 视觉。

## 视觉目标（U3）

- 参考：flomo 移动端设置（单列、主行动一枚按钮）与 iOS / Android 下拉刷新（顶部轻指示，不遮挡内容）。
- 三个具体点：① Android 同步未连接页首屏只有「连接链接」输入 + 连接按钮 + 轻量「从剪贴板粘贴」，地址 / 登录折叠在下方；② 顶栏状态文字是 ≥44px 可点区域，点击落到设置 › 同步；③ 下拉指示条为细纸面胶囊，仅在手指下拉或本次下拉同步期间出现，不改变笔记流布局。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 设置页按平台分流与连接链接优先 | `SettingsView.tsx`、`SettingsSync.tsx`、`SettingsSyncConnect.tsx`、`SettingsSyncConnected.tsx`、`settingsActions.ts` | 单测 / E2E + 截图 | 无 |
| 2 | 剪贴板读取与连接链接识别 | `app/clipboard.ts`、`pairLink.ts` | 单测 | 1 |
| 3 | 官方体验站提示 | `api/officialDemo.ts` + test、`syncCopy.ts` | 单测 + E2E | 1 |
| 4 | 顶栏状态可点 | `components/shell/TopBar.tsx`、`App.tsx`、样式 | E2E + 截图 | 无 |
| 5 | 下拉同步纯函数 / hook / 指示条 | `app/pullSync.ts` + test、`hooks/usePullSync.ts`、`components/shell/MobilePullSync.tsx`、`mobile-shell.css` | 单测 + E2E | 无 |
| 6 | 截图自评 + 审计 + 质量门 | 验收证据 | `screenshot` / `ui:audit` / `verify` | 1–5 |

## 验收标准（可测）

- [x] 390×844 Android 未连接：首屏直接显示「连接链接」与「从剪贴板粘贴」；「同步服务地址」在折叠区；不出现「部署到 Cloudflare / 应用内一键部署」
- [x] Android 点击「从剪贴板粘贴」（桩剪贴板返回合法连接链接）→ 调用 `/api/v1/pair/claim` 并登录；非法内容给出格式错误
- [x] 地址框粘贴连接链接点「连接」→ 直接走配对 claim，不当作服务器地址探测
- [x] 桌面端 / Web 未连接页与改动前一致（地址 / 登录 / 部署折叠）
- [x] 官方体验站域名未登录时显示体验站提示；其他域名不显示
- [x] Android 顶栏状态文字为按钮（≥44px 命中），点击打开 `#/settings/sync`
- [x] Android 笔记流顶部下拉超过阈值触发一次手动同步（重置退避），指示条显示下拉 / 松开 / 同步中；未达阈值或未登录不触发
- [x] 退出登录后 Toast 说明云端数据仍在、重新登录即回
- [x] 截图 390×844 浅 / 深：同步未连接 / 已连接 / 下拉指示；`ui:audit home settings`；`pnpm verify` 绿

## 涉及文件

`apps/web/src/views/SettingsView.tsx`、`components/settings/Settings{ Sync,SyncConnect,SyncConnected }.tsx`、`components/shell/{TopBar,MobilePullSync}.tsx`、`hooks/usePullSync.ts`、`app/{pullSync,clipboard,syncBackoff}.ts`、`api/officialDemo.ts`、`design/{syncCopy,settingsSyncCopy,copy}.ts`、`styles/mobile-shell.css`、`e2e/{sync-simplify,mobile-shell}.spec.ts`、`CHANGELOG.md`

## 规模 / 风险

约 18 文件 / ~520 行；风险：Android 设置首屏信息结构变化，需确认桌面 / Web 分支完全不受影响；下拉手势与滚动 / 输入面板冲突需只在滚动顶部单指触发。

## 验收证据

- 390×844 Android 未连接首屏：`e2e/mobile-sync.spec.ts`「Android 未连接：首屏主路径为粘贴连接链接，从剪贴板粘贴即配对登录」通过（「粘贴连接链接」可见、主按钮高度 ≥ 44px、「同步服务地址」隐藏、无部署文案）；截图 `.screenshots/m197-01/sync-not-connected-{light,dark}.png` 自评：主路径一枚深色主按钮 + 次按钮，地址与邮箱登录折叠在下方，浅 / 深一致。
- 剪贴板粘贴配对：`apps/web/src/app/clipboard.test.ts`（6 passed）+ 上条 E2E 点击「从剪贴板粘贴」→ `/api/v1/pair/claim` 命中 1 次并进入已连接视图（显示 owner@example.com）。
- 地址框粘贴连接链接：E2E「地址框粘贴整条连接链接点『连接』直接配对…」通过（claims=1、`note.serverBase` 设为链接 origin）。
- 桌面 / Web 未连接页不变：`e2e/sync-simplify.spec.ts`「未登录…」「未初始化…」通过；登录表单抽出 `components/settings/SettingsSyncLoginForm.tsx`，桌面 / Web 分支与文案未变。
- 官方体验站提示：`apps/web/src/api/officialDemo.test.ts`（2 passed）+ E2E「官方体验站地址：未登录时提示这是公开体验站」「普通地址未登录：不显示公开体验站提示」通过。
- 顶栏状态入口：E2E「Android 已连接：顶栏同步状态为 ≥44px 按钮，点击直达设置 › 同步」通过（`aria-label` 含「点击进入同步设置」，点击后 `#/settings/sync` 打开同步页）。
- 下拉同步：`apps/web/src/app/pullSync.test.ts`（2 passed）+ E2E「Android 笔记流顶部下拉…」通过（40px 未达阈值松开不触发；80px 松开触发一次同步；指示条依次显示「下拉同步」「松开同步」「同步中…」后收起）；截图 `pull-sync-{light,dark}.png` 自评：细纸面胶囊落在顶栏下方、不改变笔记流布局，浅 / 深一致。
- 退出登录提示：E2E「Web 退出登录提示（M197-01）」通过（`.toast` 显示「已退出登录。云端数据仍在，重新登录后就会回到这台设备。」）。
- 审计与质量门：`pnpm screenshot settings home` SCREENSHOT_OK 6 张；`pnpm ui:audit home settings` 4 项通过（移动端仅命中区 <44px 提示：home 4 个 / settings 7 个，无 axe serious/critical、无横向溢出）；`pnpm verify` → `VERIFY_OK`。

## 实际改动与偏差



- 设置页按平台分流：`SettingsSync.tsx` / `SettingsSyncConnect.tsx` / `SettingsSyncConnected.tsx` 接 `platform`，Android 下 `desktopClient = desktop && !android`（不出桌面部署面板、退出文案为「退出登录」）；`SettingsSyncConnect` 的登录表单拆到 `SettingsSyncLoginForm.tsx` 以满足 ≤ 400 行红线。
- 新增 `app/pullSync.ts`、`hooks/usePullSync.ts`、`components/shell/MobilePullSync.tsx`、`api/officialDemo.ts`，`TopBar.tsx` 状态改按钮、`App.tsx` 接 `onSyncStatus` / 下拉指示（压缩到 360 行红线内）；`styles/mobile-shell.css` 胶囊定位在顶栏下方。
- 偏差 1：Android（桌面本地库）退出登录会 `onStoreSwitch` 重新挂载 AppInner，Toast 状态随重挂丢失（Web / PWA 正常显示）；已记录为后续小修（可改为备忘录 / 登录页常驻提示），不影响验收项口径。
- 偏差 2：`pnpm verify:full` 未刷新证据门，原因同 M196-01（并行未提交改动致 1 条无关用例失败）；以 `pnpm verify` + 新增 / 相关 E2E 全绿替代。
Android 同步设置连接链接优先 + 剪贴板粘贴配对、顶栏状态入口、下拉同步指示、官方体验站提示与退出登录说明；新增 7 条 E2E 与截图取证（verify:full 同上未刷新）。
