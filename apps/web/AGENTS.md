# apps/web

职责：React 19 + Vite 8 + Tailwind 4 的本地优先 Web 客户端（M1 本地核心）。
- `App.tsx`：状态装配与路由；`router.ts` / `useTheme.ts` / `useNoteActions.ts` / `useTagActions.ts` / `useShortcuts.ts` / `settingsActions.ts` 拆出的副作用。
- 本地库：`bootstrap.ts`（Web Locks 主标签 + 回退提示）→ `sqlite-worker.ts`（Worker 内 sqlite-wasm + OPFS sahpool，动态加载 `/sqlite-wasm/index.mjs`）↔ `worker-client.ts`（消息协议 `sqlite-protocol.ts`）→ `store-sqlite.ts`（主线程内存镜像 + 写后队列，保持 `NoteStore` 同步接口）；`store.ts` 为 localStorage 明确回退。
- 桌面桥接：`tauri.ts`（`isTauri`/`tauriInvoke`/`tauriListen`/`noteLink`，直接用 `__TAURI_INTERNALS__`，不加 `@tauri-apps/api` 依赖）；`desktop.ts`（`markRuntime` 首次渲染前写 `html[data-platform='macos']` 供 Overlay 标题栏留白/拖动区样式使用、`data-window='capture'`；生产态屏蔽非输入区右键菜单与图片拖拽）；`mirror-store.ts` 为内存镜像基类（Web/桌面共用）；`store-desktop.ts` 走 `db_init`/`db_exec`/`db_search`。`bootstrap.ts` 检测 Tauri 时走桌面库（origin=`local`）；`App.tsx`/`SettingsView.tsx` 在桌面端跳过 `fetchMe`、同步与设置页网络请求并显示本地模式；桌面导出 ZIP 调 `save_backup` 写 `~/Downloads`，Toast 带「在访达中显示」（`reveal_in_finder`）；卡片「复制链接」桌面端为 `note://note/<id>`，`useDesktopLinks` 监听深链定位卡片；快捷记录主窗口接线 `useCaptureInbox`，回顾提醒调 `show_notification`。
- `snapshot.ts`（快照解析）、`zip.ts`（无依赖 ZIP store 读写 + `readZipAsync` deflate 读取）、`export.ts`（ZIP 导出 / JSON·ZIP 导入）、`flomo-html.ts` / `flomo-parse.ts` / `flomo.ts`（flomo 导出 HTML / ZIP 本地解析、去重与预览计划）。
- `tagCompletion.ts`（`#` 补全纯逻辑）、`tagRename.ts`（重命名/合并计划）、`tagMeta.ts`（标签置顶/图标元数据，存同步 settings `tagMeta`）、`tagActions.ts`（移动/删除批量改写计划）、`useTagActions.ts`（标签操作副作用与删除撤销）。
- 回顾与快捷记录（M3）：`reviewPrefs.ts`（回顾偏好 + 按日盐值/提醒去重，localStorage 设备本地，ADR-0009）、`fontPrefs.ts`（阅读字体偏好：字体族/字号/行高 → 根元素 `--reading-font/size/leading`，localStorage 设备本地）、`useFontPrefs.ts`（启动即应用并写回）、`useReviewReminder.ts`（到点/启动轻提示或系统通知）、`components/ReviewPrefsPanel.tsx`（设置页「回顾」区块与回顾页内联范围设置）、`useCaptureInbox.ts`（桌面主窗口监听 `capture-submit`、排空 Rust 队列并 `createNote`，同步标签候选）、`capture/CaptureApp.tsx`（`?window=capture` 轻量小窗：草稿 `note.draft.capture`、标签补全、`⌘Enter` 发送 600ms「已记下」后收起、Esc 收起、深链预填、顶部拖动区、镜像测量经 `captureSize.ts` 请求高度 260–460）。
- `api.ts`：Worker HTTP 通道（Cookie 会话、Argon2id 客户端派生 authKey、`makeTransport`）。
- `view.ts`：纯视图计算（分组/统计/标签/搜索回退/随机），全部可单测；`heat.ts`：热力格聚合（`heatmap`）、档位与侧栏 12 周自然周列（`heatWeeks`）。
- `components/`：Sidebar、TagTree/TagMenu（「…」标签操作菜单）/TagDialog（编辑/移动/删除对话框）、Composer（含标签补全）、MemoList、SearchOverlay（异步搜索）、TopBar、NoticeBanners、Toast；设置弹窗拆为 `SettingsRail`（左栏分类 + 底部状态卡）、`SettingsPrimitives`（分组/行/开关/下拉/分段）、`SettingsAppearance`（外观与阅读字体行 + 实时预览）、`SettingsShortcuts`、`SettingsSync`、`SettingsReview`、`SettingsData`、`AccountSecurityPanel`、`FlomoImportPanel`，分类收敛在 `settingsNav.ts`（+测试），设置专属文案在 `settingsCopy.ts` 并入 `COPY`；`views/`：Tag/Review/Random/Stats/Trash/Settings（`SettingsView` 为模态弹窗壳：遮罩/Esc/焦点圈定与归还）。
- `tokens.ts`（浅/深色板）+ `styles.css`（设计 token）+ `copy.ts`（全部界面文案）。

不负责：同步状态机（在 `@note/sync`）、协议类型（在 `@note/core`）、服务端逻辑。

## 不变量（体验守卫）

- 发送/编辑/置顶/删除先写本地 store，同步 450ms 防抖后后台执行；失败只显示轻量状态，不阻塞输入。
- 顶栏状态：`仅本机` / `离线 · N 条待同步` / `同步中…` / `N 条待同步` / `已同步` / 协议过旧提示；存储空间不足用横幅提示并可导出/清理图片缓存。
- 快捷键：`⌘K` 搜索、`⌘N` / `⌘/` 新卡片聚焦、`⌘,` 设置；`⌘Enter` 发送/保存；IME 组合输入期间不触发；Esc 取消/关闭；标签补全 ↑↓/Enter/Tab/Esc。
- 颜色只用 `var(--*)`；对比度守卫在 `tokens.test.ts`（正文≥7、次要/强调≥4.5、控件边界≥3）；深色令牌由 `[data-theme='dark']` 与 `prefers-color-scheme` 驱动。
- 文案只在 `copy.ts`（`copy.test.ts` 快照 + 禁止成功类 Toast 文案 E9）；新增界面状态先补文案。
- 搜索只在本地：sqlite 走 Worker 的 `notes_fts` bigram 召回 + 精确后过滤（与暴力对拍）；回退走 `view.ts` 的 `bruteMatches`；筛选语法在 `@note/core` 的 `parseSearchQuery`。
- 导出 ZIP 在客户端离线完成（`notes/YYYY-MM.md`、`notes.json`、`manifest.json` 校验和）；导入支持 JSON / ZIP。桌面端导出经 `save_backup` 落盘到 `~/Downloads`，不依赖 WKWebView 的 `<a download>`。

## 测试

- `pnpm --filter @note/web test`（`view.test.ts`、`tokens.test.ts`、`copy.test.ts`、`settingsNav.test.ts`、`tagCompletion.test.ts`、`tagRename.test.ts`、`tagMeta.test.ts`、`tagActions.test.ts`、`tagTree.test.ts`、`export.test.ts`、`flomo.test.ts`、`bootstrap.test.ts`、`reviewPrefs.test.ts`、`fontPrefs.test.ts`）。
- `pnpm --filter @note/web build`；`pnpm verify:budget` 校验首屏 gzip（JS ≤ 200KB、CSS ≤ 15KB；sqlite-wasm 与 Worker 不静态进首屏）。
- 坑：`vite.config.ts` 从 `vitest/config` 导入 `defineConfig` 并提供 `/sqlite-wasm/*` 开发中间件与构建复制；`src/vite-env.d.ts` 提供 CSS 副作用导入类型；单文件 ≤ 400 行。
