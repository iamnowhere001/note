# apps/web

职责：React 19 + Vite 8 + Tailwind 4 的本地优先 Web 客户端（M0 垂直切片）。
- `App.tsx`：状态装配与路由；`router.ts` / `useTheme.ts` / `useNoteActions.ts` / `settingsActions.ts` 拆出的副作用。
- `store.ts`：`LocalStorageNoteStore`（实现 `NoteStore`，M0 过渡；M1 换 sqlite-wasm + OPFS，接口不变）。
- `api.ts`：Worker HTTP 通道（Cookie 会话、Argon2id 客户端派生 authKey、`makeTransport`）。
- `view.ts`：纯视图计算（分组/统计/标签/搜索/热力图/随机），全部可单测。
- `components/`：Sidebar、Composer、MemoList、SearchOverlay、TopBar；`views/`：Review/Random/Stats/Trash/Settings。
- `tokens.ts`（浅/深色板）+ `styles.css`（设计 token）+ `copy.ts`（全部界面文案）。

不负责：同步状态机（在 `@note/sync`）、协议类型（在 `@note/core`）、服务端逻辑。

## 不变量（体验守卫）

- 发送/编辑/置顶/删除先写本地 store，同步 450ms 防抖后后台执行；失败只显示轻量状态，不阻塞输入。
- 顶栏状态：`仅本机` / `离线 · N 条待同步` / `同步中…` / `N 条待同步` / `已同步` / 协议过旧提示。
- 快捷键：`⌘K` 搜索、`⌘N` / `⌘/` 新卡片聚焦、`⌘,` 设置；`⌘Enter` 发送/保存；IME 组合输入期间不触发；Esc 取消/关闭。
- 颜色只用 `var(--*)`；对比度守卫在 `tokens.test.ts`（正文≥7、次要/强调≥4.5、控件边界≥3）；深色令牌由 `[data-theme='dark']` 与 `prefers-color-scheme` 驱动。
- 文案只在 `copy.ts`（`copy.test.ts` 快照 + 禁止成功类 Toast 文案 E9）；新增界面状态先补文案。
- 搜索只在本地：`view.ts` 的 `searchNotes` 使用 `bruteMatches` 精确后过滤；支持 `#标签`、`#标签/*`、`has:image`、`is:pinned`、`after:/before:YYYY-MM-DD`。

## 测试

- `pnpm --filter @note/web test`（`view.test.ts` 视图与搜索、`tokens.test.ts` 对比度、`copy.test.ts` 文案）。
- `pnpm --filter @note/web build`；`pnpm verify:budget` 校验首屏 gzip（JS ≤ 200KB、CSS ≤ 15KB）。
- 坑：`vite.config.ts` 从 `vitest/config` 导入 `defineConfig`；`src/vite-env.d.ts` 提供 CSS 副作用导入类型；单文件 ≤ 400 行。
