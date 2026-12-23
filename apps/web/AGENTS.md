# apps/web

职责：React 19 + Vite 8 + Tailwind 4 的本地优先 Web 客户端。总览与数据流见 `docs/architecture/overview.md` §2。

## 分层（`src/` 根只有 `main.tsx` `App.tsx` `types.ts` `styles.css` `vite-env.d.ts`）

| 目录 | 内容 |
|---|---|
| `app/` | `bootstrap`（Web Locks 主标签 + 回退提示）、`router`、`lazyViews`（非首页视图按需加载）、`desktop`（`data-platform`/`data-window` 与生产态输入守卫）、`tauri`（`__TAURI_INTERNALS__` 薄桥，不引入 `@tauri-apps/api`）、`reviewStatusBridge`（托盘回顾态桥）、`pwa`、`settingsActions`、`desktopMerge` |
| `api/` | `api`（Cookie/Bearer、Argon2id 派生）、`authParams`（KDF 上界校验）、`passkey`（WebAuthn 浏览器流程）、`desktopToken`、`llm`（可选大模型 OpenAI 兼容客户端，ADR-0032） |
| `store/` | `store`（localStorage 回退）、`store-sqlite`、`store-desktop`（`db_init/db_exec/db_search`）、`mirror-store`（内存镜像基类）、`sqlite-worker`（Worker 内 sqlite-wasm + OPFS sahpool）、`sqlite-protocol`、`worker-client`、`web-store`（本地库统一接口）、`attachments`（附件上传/加载队列）、`localSearch`（搜索统一入口）、`backupRunner` |
| `domain/notes/` | `view`（分组/统计/标签树/搜索回退）、`heat`、`related`（联想缓存）、`conflicts`、`capsules`、`onThisDay`、`historyOpen`、`trash` |
| `domain/search/` | `pinyin`（拼音表懒加载不占首屏）、`searchCompletion`、`searchPrefs`、`savedSearches` |
| `domain/tags/` | `tagActions`、`tagCompletion`、`tagExport`、`tagFilter`、`tagMeta`、`tagRename`、`tagSort`、`tagTreeState` |
| `domain/review/` | `reviewPrefs`、`reviewRhythm`、`reviewStatus`、`weekly` |
| `domain/transfer/` | `export`、`backupImport`（预览校验/合并导入/图片恢复）、`download`、`zip`（无依赖 store/deflate 读取）、`flomo*`、`backup`、`snapshot`（快照格式）、`attachment-*`、`image-process`（动态加载） |
| `domain/ai/` | `llmConfig`（预设/校验/端点归一）、`llm`（请求体/响应解析/错误分类/JSON 提取）、`llmCache`（只清大模型缓存） |
| `domain/prefs/` | `fontPrefs`、`smartPrefs`、`llmPrefs`（大模型配置只存本机、默认关闭、`readActiveLlmConfig` 闸门）、`shortcutPrefs`、`settingsNav` |
| `domain/about/` | `changelog`（解析 CHANGELOG.md）、`releaseNotes`（把更新说明按小标题分组）、`update`（桌面端更新纯状态机：phases/进度/速度/错误码/ETA 与移动端版本比较） |
| `design/` | `tokens`（色板 TS 副本，测试校验对比度）、`copy`（界面文案唯一出口）、`settingsCopy`（并入 `COPY`） |
| `hooks/` | `useNoteActions` `useTagActions` `useSync` `useTheme` `useFontPrefs` `useLlm`（大模型就绪订阅） `useShortcuts` `useReviewReminder` `useCaptureInbox` `useCaptureShortcut` `useComposerImages` `useDesktopLinks` `useDesktopUpdate` `useTopics` |
| `components/` `views/` `capture/` | 通用组件、路由视图、快捷记录小窗（`?window=capture`） |
| `styles/` | 12 个 CSS 模块，由 `styles.css` 按序 `@import`（地图见 `docs/design/visual-system.md`） |

## 不变量（体验守卫）

- 发送/编辑/置顶/删除先写本地 store，同步 450ms 防抖后后台执行；失败只显示轻量状态，不阻塞输入。
- 顶栏状态：`仅本机` / `离线 · N 条待同步` / `同步中…` / `N 条待同步` / `已同步` / 协议过旧提示；存储空间不足用横幅提示并可导出/清理图片缓存。
- 快捷键：`⌘K` 搜索、`⌘N` / `⌘/` 新卡片聚焦、`⌘,` 设置；`⌘Enter` 发送/保存；IME 组合输入期间不触发；Esc 取消/关闭；标签补全 ↑↓/Enter/Tab/Esc。
- 颜色只用 `var(--*)`；对比度守卫在 `design/tokens.test.ts`（正文≥7、次要/强调≥4.5、控件边界≥3）；深色令牌由 `[data-theme='dark']` 与 `prefers-color-scheme` 驱动。
- 文案只在 `design/copy.ts`（`copy.test.ts` 快照 + 禁止成功类 Toast 文案 E9）；新增界面状态先补文案。
- 搜索只在本地：Web 走 SQLite Worker 的 `notes_fts` bigram 召回 + 精确后过滤（与暴力对拍）；回退走 `domain/notes/view.ts` 的 `bruteMatches`；筛选语法在 `@note/core` 的 `parseSearchQuery`。
- 导出 ZIP 在客户端离线完成（`notes/YYYY-MM.md`、`notes.json`、`manifest.json` 校验和）；桌面端经 `save_backup` 落盘到 `~/Downloads`。
- 依赖方向：`app/components/views/capture → hooks → store/api/domain/design`；`domain` 不 import React/api/store/app/hooks/UI（`verify:guards` 的 `WEB_LAYER` 守卫，规则见 `docs/architecture/overview.md` §2）。

## 测试与构建

- `pnpm --filter @note/web test`：单测与实现同目录成对（`xxx.test.ts` 紧邻 `xxx.ts`），中文行为句命名。
- `pnpm --filter @note/web build`；`pnpm verify:budget` 按 `dist/manifest.json` 入口静态闭包校验首屏 gzip（JS ≤ 200KB、CSS ≤ 15KB；懒加载视图分块与按需 CSS 单列参考，见 ADR-0022）。
- 坑：`vite.config.ts` 从 `vitest/config` 导入 `defineConfig` 并提供 `/sqlite-wasm/*` 开发中间件与构建复制；`src/vite-env.d.ts` 提供 CSS 副作用导入类型；单文件红线 ≤ 600 行（测试豁免）。