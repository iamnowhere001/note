# 体验不变量 E1–E10 与自动化守卫

> 何时读我：新增/修改界面状态、交互、文案、性能相关代码，或评审 PR 时。（最近复核：2026-12）
> 规则：每条不变量至少有一个可执行守卫；守卫缺口是缺陷，补守卫优先于补文档。守卫位置以仓库现状为准，M0 未落地的部分明确标「待落地」。

| # | 体验不变量 | 自动化守卫（仓库位置） | 失败示例 | M0 状态 |
|---|---|---|---|---|
| E1 | 记录不被网络阻塞 | `useNoteActions.ts` 只调用 `SyncEngine` 的本地方法，`scheduleSync` 450ms 防抖异步触发；`guards.mjs` 检查依赖方向；`e2e/critical-path.spec.ts`（离线无 Worker 也能记录、编辑、搜索、导出） | 发送 handler 里 `await push()` | ✅ 已落地 |
| E2 | 内容不被静默丢弃 | `packages/sync` 单测（并发编辑/冲突/清理后迟到写/invalid 重试复用 mutationId）+ `apps/worker` 集成收敛用例；`pnpm test:sync` | push 回执覆盖 push 期间的新编辑 | ✅ 已落地 |
| E3 | 暖金琥珀与对比度 | `apps/web/src/design/tokens.ts` + `tokens.test.ts`（正文 ≥7、次要/强调/危险 ≥4.5、控件边界 ≥3，浅/深两套 + 与设计文档近似值比对）；`guards.mjs` 禁止组件裸十六进制色 | 把 `--line` 当输入框描边（1.2:1） | ✅ 已落地（`verify:ux`） |
| E4 | 文案说人话、不废话 | `apps/web/src/design/copy.ts` 唯一来源（分文件统一并入/再导出）；`copy.test.ts` 校验状态表必需键、非空、无技术错误码；`copyBoundary.test.ts` 守卫界面层（`components/ views/ capture/ App.tsx main.tsx`）不直接硬编码中文；人工审查：界面上已看得见的信息不重复、同一条说明只出现一处 | 新状态无中文文案或显示 `E_QUOTA`；状态卡里再标一遍「网页版」 | ✅ 键快照与界面层硬编码文案守卫已落地 |
| E5 | 键盘 / IME / 触屏可达 | `Composer.tsx`（`⌘/Ctrl+Enter`、组合输入期间不触发、发送防抖）；`MemoCard` 编辑 Esc 取消/`⌘Enter` 保存；`App.tsx` 全局 `⌘K`/`⌘N`/`⌘/`/`⌘,`；`capture/CaptureApp.tsx`；`apps/desktop/src-tauri/src/quick.rs`（`⌘⇧Space`）；`e2e/critical-path.spec.ts`（键盘发送/编辑/搜索/关闭弹层）与 `e2e/a11y.spec.ts`（可访问名称与键盘可达） | 移动端无法置顶（操作依赖 hover） | ✅ 逻辑与 E2E 已落地（移动端触屏手势仍待真机） |
| E6 | 状态覆盖完整 | 视图实现空时间线、仅本机、离线、待同步、同步中、协议过旧、搜索为空、回顾/随机/回收站空态；`ReviewView` 无候选文案与回顾偏好/提醒；`SettingsView` 冲突/失败提示；`e2e/visual.spec.ts`（首页/设置 浅色/深色/移动基线）；`e2e/cross-browser.spec.ts`（配额横幅 + 导出）；`store-sqlite.test.ts`（storageFull → true → 恢复 false） | 新状态裸样式或复用错误弹窗 | ✅ 视觉快照与状态单测已落地 |
| E7 | 快 | `verify:budget`（首屏 JS gzip ≤ 200KB、CSS ≤ 15KB，sqlite-wasm 走静态资源不进首屏）；本地搜索 SQLite Worker 走 `notes_fts` bigram 召回 + 精确后过滤（与暴力匹配 120 组对拍）；`e2e/bench.spec.ts`（`pnpm test:bench`：2 万张搜索 P50/P95、1 万张时间线渲染与滚动帧率；数字见 `docs/reports/M5.md`） | 新增运行时依赖导致首屏暴涨 | ✅ 预算守卫、FTS 对拍与基准已落地（1 万张未上虚拟列表，结论见报告） |
| E8 | 无障碍 | `tokens.test.ts` 对比度；弹层 `role="dialog" aria-modal`、状态区 `role="status" aria-live="polite"`、图标按钮 `aria-label`、焦点环 `styles.css`；`e2e/a11y.spec.ts`（@axe-core/playwright 扫描首页与设置，0 serious/critical） | 弹层无 aria-modal / 焦点不归还 | ✅ axe 扫描已落地 |
| E9 | 不打扰 | `copy.test.ts` 禁止「保存成功/同步成功/已同步到云端」类文案；同步只更新状态图标/文字，不弹 Toast；Toast 仅用于可撤销删除/导入导出结果 | 每次同步弹「同步成功」 | ✅ 已落地 |
| E10 | 可恢复 | 设置页「导出全部数据（ZIP，含 notes.json + 按月 Markdown + manifest 校验和）→ 清空本地缓存 → 导入备份（JSON / ZIP）」；配额不足横幅提供导出与清理图片缓存；每周 R2 逻辑备份（Worker `backups.ts`）；`e2e/critical-path.spec.ts`（导出 ZIP 内含新卡片内容）；`e2e/cross-browser.spec.ts`（配额横幅下导出可用）；R2 `backup:restore --from r2` 实跑见 M5-01 待账号 | 导出漏附件元数据 | 本地导出/导入与 E2E 已落地；真实 R2 恢复演练待账号（M5-01） |

## 视觉与状态更新规则

- 改对比度阈值、文案快照、预算阈值、样式棘轮基线（`scripts/verify/style-budget-allow.json`）必须人工批准（`CODEOWNERS` 指向 `scripts/verify/*`）。
- 新增界面状态时，一次性补齐：中文文案（`copy.ts`）、空/错误/离线态、键盘焦点与 aria、浅/深两套对比度。
- 任何「静默吞错」都视为 E2 缺陷：失败必须有可感知但克制的反馈（同步状态或可撤销 Toast）。
- 文案克制去废话（E4 人工审查项）：写完先问「界面上是不是已经看得见 / 用户是不是已经知道」，是就删；运行平台、当前页面名、状态标题、按钮本身不重复标注；同一条说明只在一处出现；说明句只补用户看不到的差异或下一步，不写解释性套话。
- 样式漂移守卫：`verify:guards` 的 `RAW_PX` / `IMPORTANT` / `RAW_SELECT` / `BARE_CONTROL` 棘轮只许减不许增；UI 卡开工写视觉目标、交付附截图证据（[`../design/ui-checklist.md`](../design/ui-checklist.md)）。
