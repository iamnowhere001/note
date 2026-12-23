# M5-02 · 桌面端远程同步
何时读我：实现/评审此卡时。上游：`ROADMAP.md` §4、v3.0 §5.5 / §6.6；依赖：M1-04、M2-02、ADR-0005。

## 目标
桌面端按 Worker origin 分库接入同步引擎：设置页可填服务器地址、测试连接、登录/初始化；本地模式与远程模式可切换；首次连接把本机模式卡片合并进该服务器库并同步；断网编辑后联网自动补齐。

## 非目标
- 不引入新的运行时依赖（Token 存本机 webview 存储而不是 Keychain，作为偏差记录；不引入 `tauri-plugin-http`）。
- 不做多账号切换 UI（按 origin 换库即可）。

## 验收标准（可测）
- [x] 桌面端设置 → 同步显示「服务器」：填地址 → 测试连接（`GET /api/v1/health`）→ 登录/初始化（`channel: 'desktop'`，Bearer token）。
- [x] 登录成功后 `db_init(origin = normalize(baseUrl))` 切到该 origin 的本地库；本机 `local` 库中尚未在该库出现的卡片并入（`mergeLocalIntoRemote` 单测：保留 id/时间/冲突关系、置 dirty/neverSynced、丢弃旧 pending、不覆盖目标库已有卡片）。
- [x] `useSync` 在桌面端运行：会话恢复（Bearer 头）、定时/联网/聚焦触发同步、附件上传与每周备份可用；断网编辑后 `online` 事件触发补齐。
- [x] 断开服务器（退出登录）切回 `local` 库，不删除任何库的数据；再次连接不重复导入已存在卡片。
- [x] Worker CORS 允许 Tauri origin + `Authorization` 头（已有测试覆盖）；Tauri CSP `connect-src` 放行 Worker 地址。
- [x] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/web/src/api/api.ts`、`desktopToken.ts`、`bootstrap.ts`、`store-desktop.ts`、`desktopMerge.ts`（新）、`useSync.ts`、`settingsActions.ts`、`App.tsx`、`SettingsSync.tsx`、`SettingsView.tsx`、`settingsNav.ts`、`apps/desktop/src-tauri/tauri.conf.json`、相关测试。

## 估时 / 风险
1 个 Agent 工作轮；风险：WKWebView 跨源 fetch 的 Origin/CSP 行为需在打包后的 Tauri 应用内验证（如受限记录偏差并给出后续方案）。

## 实际改动与偏差

桌面端按 origin 分库接入同步（Bearer token 按 origin 存 webview 存储，偏差：未上 Keychain/未引入 tauri-plugin-http；CSP 放行 Worker 地址）；设置页服务器连接/测试与本地↔远程切换，首次连接合并 local 库独有卡片（mergeLocalIntoRemote 单测）；Worker 新增桌面渠道与 Tauri 预检测试
