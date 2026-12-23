# M0-03 · Web 本地优先界面、搜索与体验守卫

何时读我：实现/评审此卡时。上游：v3.0 §3–§4、§3.11、§5.8；依赖：M0-02。

## 目标
交付可演示的 Web 客户端垂直切片：输入 → 本地库（M0 用 localStorage 适配 `NoteStore`）→ 时间线/标签/搜索/回顾/随机/统计/回收站/设置 → 与 Worker 同步（Cookie 会话 + Argon2id 客户端派生）→ 导出/导入 JSON；同时落地暖金琥珀色板与文案的唯一来源及守卫。

## 非目标
不实现 sqlite-wasm/OPFS 本地库（M0-06）；不实现 Tauri 桌面壳与快捷小窗；不做图片上传 UI；不做 flomo 导入（P1）。

## 验收标准（可测）
- [x] `tokens.ts` + `tokens.test.ts`：浅/深色 正文 ≥7、次要/强调/危险 ≥4.5、控件边界 ≥3（与设计文档近似值 ±0.15/0.2）；组件/视图中无裸十六进制色（`verify:guards`）。
- [x] `view.test.ts`：按本地日期分组、置顶分区、统计、标签计数/筛选（`/*` 子标签）、查询语法 `#tag`/`has:image`/`is:pinned`/`after:/before:`、相关度排序、热力图 365 格、月度 12 桶、随机避开最近 20 条、回顾范围。
- [x] `copy.test.ts`：状态表必需文案键存在且非空；禁止「保存成功/同步成功」类文案；无技术错误码。
- [x] 本地写操作先写 store 再 450ms 防抖后台同步；顶栏显示 仅本机/离线/同步中/待同步/已同步/协议过旧；冲突/清理/非法回执以轻量 Toast 提示。
- [x] `pnpm --filter @note/web typecheck && pnpm --filter @note/web test && pnpm --filter @note/web build` 全绿；`pnpm verify:budget` 通过（JS gzip ≤ 200KB、CSS ≤ 15KB）。
- [x] 键盘：`⌘K` 搜索、`⌘N`/`⌘/` 聚焦新卡片、`⌘,` 设置、`⌘Enter` 发送/保存、Esc 取消/关闭、IME 组合输入期间不触发发送。

## 涉及文件（预期）
`apps/web/src/{App.tsx,main.tsx,router.ts,store.ts,api.ts,view.ts,useNoteActions.ts,useTheme.ts,settingsActions.ts,tokens.ts,copy.ts,styles.css,types.ts}`、`components/{Sidebar,Composer,MemoList,SearchOverlay,TopBar}.tsx`、`views/{ReviewView,RandomView,StatsView,TrashView,SettingsView}.tsx`、`*.test.ts`。

## 估时 / 风险
≤ 2 个 Agent 工作轮；风险：React 19 严格模式副作用、Tailwind 4 与 Vite 8 配置、Argon2id 派生耗时。

## 实际改动与偏差
- 2026-12-19：完成 Web 切片与 16 个视图/色板用例（加文案用例共 20 个）；`App.tsx` 拆出 router/useTheme/useNoteActions/settingsActions/TopBar，全部 ≤ 400 行。
- M0 本地库用 localStorage 适配器（`LocalStorageNoteStore`，支持导出/导入/按命名空间分库）；sqlite-wasm + OPFS 在 M0-06。
- Playwright 断网/键盘/视觉快照与 axe 扫描尚未落地（`test:e2e` 为明确占位），列在 M1 前置。
