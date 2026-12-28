# apps/web

职责：React 19 + Vite 8 + Tailwind 4 的本地优先 Web 客户端。总览与数据流见 `docs/architecture/overview.md` §2。

## 分层（`src/` 根只有 `main.tsx` `App.tsx` `types.ts` `styles.css` `vite-env.d.ts`）

| 目录 | 内容 |
|---|---|
| `app/` | `bootstrap`（Web Locks 主标签 + 回退提示）、`router`（路由与 `NavKey`）、`lazyViews`（非首页视图按需加载，统一导出组件名）、`desktop`（平台标记与生产态输入守卫）、`tauri`（`__TAURI_INTERNALS__` 薄桥，不引入 `@tauri-apps/api`）、`reviewStatusBridge`、`pwa`、`settingsActions`、`dedupeActions`、`desktopMerge`、`noteExport`、`pairLink`、`scroll`、`clipboard`（剪贴板写入统一入口）；App 组合根拆分：`useAppDerived`（笔记派生）、`useAppSession`（同步/设置接线）、`useAppViewData`（主视图筛选与首页分页）、`AppViewport`（主视口与路由视图分派）、`AppOverlays`（设置/标签/搜索/历史/Toast 浮层） |
| `api/` | `api`（通道入口与设备/备份/附件接口，re-export `http`/`accountApi`）、`http`（Cookie/Bearer、设备信息与 `postJson`）、`accountApi`（健康检查/登录与初始化/登出/改密/删号/用量）、`desktopToken`、`cloudflareDeploy`、`version`。密码哈希在 Worker 端 PBKDF2-SHA256（ADR-0025），Web 只发送邮箱与密码；Passkey 已下线（ADR-0038） |
| `store/` | `store`（localStorage 回退）、`store-sqlite`、`store-desktop`（`db_init/db_exec/db_search`）、`mirror-store`（内存镜像基类）、`sqlite-worker`（Worker 内 sqlite-wasm + OPFS sahpool）、`sqlite-protocol`、`worker-client`（请求/响应；`close()` 拒绝在途请求）、`web-store`（本地库统一接口）、`attachments`（附件上传/加载队列）、`localSearch`（搜索统一入口）、`backupRunner` |
| `domain/notes/` | `view`（稳定出口；拆为 `viewBase` 基础类型与时间格式 / `viewText` 字数与标签缓存 / `viewTags` 标签树与筛选 / `viewSearch` 搜索回退）、`heat`、`stats`、`statsInsights`、`related`、`conflicts`、`capsules`、`onThisDay`、`historyOpen`、`relatedOpen`、`trash`、`dedupe`、`categoryFilter`、`homeViewPrefs` |
| `domain/search/` | `pinyin`（拼音表懒加载不占首屏）、`searchCompletion`、`searchPrefs`、`savedSearches` |
| `domain/tags/` | `tagActions`、`tagCompletion`、`tagExport`、`tagFilter`、`tagMeta`、`tagRename`、`tagSort`、`tagTreeState`、`tagView` |
| `domain/review/` | `reviewPrefs`、`reviewRhythm`、`reviewSession`、`reviewStatus`、`weekly` |
| `domain/transfer/` | `export`、`backupImport`、`download`、`zip`、`flomo` / `flomo-html` / `flomo-parse`、`backup`、`snapshot`、`attachment-blobs` / `attachment-format` / `attachment-registry`、`image-process`、`exportStamp`、`hash`、`storage-facts` |
| `domain/ai/` | `llmConfig`、`llm`、`annotation`、`weeklyAnnotation`、`weeklyPage`、`weeklyShared`（周记/本周一页共用内核）、`llmCache`（只清大模型缓存） |
| `domain/common/` | 共享纯工具：`text`（FNV 哈希/截断）、`guards`（`isRecord`）、`storage`（`defaultStorage` 唯一安全访问入口） |
| `domain/about/` | `changelog`、`changelogDigest`、`releaseNotes`、`update`（桌面端更新纯状态机与版本比较） |
| `domain/learn/` `domain/map/` `domain/walk/` | 学习九讲与体检、认知地图地形/布局/导出、随机漫步候选/会话/本机向导 |
| `domain/text/` | 三套文本管线共享语料 `pipelineFixtures`（笔记富文本 / 文档阅读 / 编辑器支持门；一致性测试在 `app/textPipeline.test.ts`） |
| `domain/prefs/` | `accountSecurity`、`deviceOrder`、`fontPrefs`、`llmPrefs`、`networkPrefs`、`settingsNav`、`shortcutPrefs`、`smartPrefs` |
| `domain/rich/` | `richText`、`mention`、`editorTagSpans` |
| `design/` | `tokens`（色板 TS 副本，测试校验对比度）、`copy`（界面文案统一出口，合并/再导出 `settingsCopy` / `copyTemplates` / `statsCopy` 等，另按区域配 `settingsSyncCopy` / `accountSecurityCopy` / `viewLazyCopy` / `learnFigureCopy` / `settingsSyncViewCopy` / `syncCopy` / `bootCopy` 等分文件）；懒加载视图专用文案 `viewLazyCopy` / `learnFigureCopy` / `settingsSyncViewCopy` 不并入首屏 `COPY`；`copyBoundary.test.ts` 守卫界面层无硬编码中文 |
| `hooks/` | `useNoteActions` `useTagActions` `useSync` `useTheme` `useFontPrefs` `useLlm` `useShortcuts` `useReviewReminder` `useCaptureInbox` `useCaptureShortcut` `useComposerImages` `useDesktopLinks` `useDesktopUpdate` `useTopics` `useAppChrome` `useNow` `useNoteMultiSelect`（笔记多选状态机） 等副作用编排 |
| `components/` `views/` `capture/` | 通用组件（含 `rich/` `learn/` `map/` `stats/` `ui/` `walk/` 子目录）、路由视图、快捷记录小窗（`?window=capture`） |
| `styles/` | CSS 模块，由 `styles.css` 按序 `@import`（地图见 `docs/design/visual-system.md`）；设置/冲突/相关/灯箱/批注/标签排序按需加载 |

## 不变量（体验守卫）

- 发送/编辑/置顶/删除先写本地 store，同步 450ms 防抖后后台执行；失败只显示轻量状态，不阻塞输入。
- 同步状态：桌面端是侧栏品牌名后的状态图标（悬停提示状态与「点击进入同步设置」，点击落到 `#/settings/sync`；仅本机=带斜线的云，已同步=强调色云，出错=警示色，同步中轻呼吸），移动端保留顶栏文本：`仅本机` / `离线 · N 条待同步` / `同步中…` / `N 条待同步` / `已同步` / 协议过旧提示；桌面端更新入口也在侧栏品牌行图标组首位（圆形徽标 + 气泡提示，就绪态绿底上箭头点击直接重启）；存储空间不足用横幅提示并可导出/清理图片缓存。
- 快捷键：`⌘K` 搜索、`⌘N` / `⌘/` 新卡片聚焦、`⌘,` 设置；`⌘Enter` 发送/保存；IME 组合输入期间不触发；Esc 取消/关闭；标签补全 ↑↓/Enter/Tab/Esc。
- 颜色只用 `var(--*)`；对比度守卫在 `design/tokens.test.ts`（正文≥7、次要/强调≥4.5、控件边界≥3）；深色令牌由 `[data-theme='dark']` 与 `prefers-color-scheme` 驱动。
- 文案只在 `design/copy.ts`（含拆分文案模块；`copy.test.ts` 快照 + 禁止成功类 Toast 文案 E9）；`copyBoundary.test.ts` 禁止 `components/ views/ capture/ App.tsx main.tsx` 硬编码中文；新增界面状态先补文案。文案要克制去废话：不重复界面上已经看得见的信息（运行平台、页面 / 分组标题、状态本身），同一条说明只出现一处，说明句只补用户看不到的差异或下一步。
- 搜索只在本地：Web 走 SQLite Worker 的 `notes_fts` bigram 召回 + 精确后过滤（与暴力对拍）；回退走 `domain/notes/view.ts` 的 `bruteMatches`；筛选语法在 `@note/core` 的 `parseSearchQuery`。
- 导出 ZIP 在客户端离线完成（`notes/YYYY-MM.md`、`notes.json`、`manifest.json` 校验和）；桌面端经 `save_backup` 落盘到 `~/Downloads`。
- 依赖方向：`app/components/views/capture → hooks → store/api/domain/design`；`domain` 不 import React/api/store/app/hooks/UI（`verify:guards` 的 `WEB_LAYER` 守卫，规则见 `docs/architecture/overview.md` §2）。

## 测试与构建

- `pnpm --filter @note/web test`：单测与实现同目录成对（`xxx.test.ts` 紧邻 `xxx.ts`），中文行为句命名。
- `pnpm --filter @note/web build`；`pnpm verify:budget` 按 `dist/manifest.json` 入口静态闭包校验首屏 gzip（JS ≤ 200KB、CSS ≤ 15KB；懒加载视图分块与按需 CSS 单列参考，见 ADR-0022）。
- 坑：`vite.config.ts` 从 `vitest/config` 导入 `defineConfig` 并提供 `/sqlite-wasm/*` 开发中间件与构建复制；`src/vite-env.d.ts` 提供 CSS 副作用导入类型；单文件红线 ≤ 600 行（测试豁免）。
