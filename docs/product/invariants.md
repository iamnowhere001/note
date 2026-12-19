# 体验不变量 E1–E10 与自动化守卫

> 何时读我：新增/修改界面状态、交互、文案、性能相关代码，或评审 PR 时。
> 规则：每条不变量至少有一个可执行守卫；守卫缺口是缺陷，补守卫优先于补文档。守卫位置以仓库现状为准，M0 未落地的部分明确标「待落地」。

| # | 体验不变量 | 自动化守卫（仓库位置） | 失败示例 | M0 状态 |
|---|---|---|---|---|
| E1 | 记录不被网络阻塞 | `useNoteActions.ts` 只调用 `SyncEngine` 的本地方法，`scheduleSync` 450ms 防抖异步触发；`guards.mjs` 检查依赖方向 | 发送 handler 里 `await push()` | 代码结构约束已落地；Playwright 断网用例待落地 |
| E2 | 内容不被静默丢弃 | `packages/sync` 单测（并发编辑/冲突/清理后迟到写/invalid 重试复用 mutationId）+ `apps/worker` 集成收敛用例；`pnpm test:sync` | push 回执覆盖 push 期间的新编辑 | ✅ 已落地 |
| E3 | 暖金琥珀与对比度 | `apps/web/src/tokens.ts` + `tokens.test.ts`（正文 ≥7、次要/强调/危险 ≥4.5、控件边界 ≥3，浅/深两套 + 与设计文档近似值比对）；`guards.mjs` 禁止组件裸十六进制色 | 把 `--line` 当输入框描边（1.2:1） | ✅ 已落地（`verify:ux`） |
| E4 | 文案说人话 | `apps/web/src/copy.ts` 唯一来源；`copy.test.ts` 校验状态表必需键、非空、无技术错误码 | 新状态无中文文案或显示 `E_QUOTA` | ✅ 键快照已落地；组件硬编码文案 lint 待落地 |
| E5 | 键盘 / IME / 触屏可达 | `Composer.tsx`（`⌘/Ctrl+Enter`、组合输入期间不触发、发送防抖）；`MemoCard` 编辑 Esc 取消/`⌘Enter` 保存；`App.tsx` 全局 `⌘K`/`⌘N`/`⌘/`/`⌘,`；`capture/CaptureApp.tsx`（小窗 `⌘Enter` 发送、Esc 收起、IME 守卫）；`apps/desktop/src-tauri/src/quick.rs`（`⌘⇧Space` 全局快捷键）；最小点击高度 36–44px | 移动端无法置顶（操作依赖 hover） | 逻辑已落地；Playwright 用例待落地 |
| E6 | 状态覆盖完整 | 视图实现空时间线、仅本机、离线、待同步、同步中、协议过旧、搜索为空、回顾/随机/回收站空态；`ReviewView` 无候选文案与回顾偏好/提醒（`reviewPrefs.test.ts` 覆盖到期与当日去重，`useReviewReminder.ts` 轻提示/系统通知回退）；`SettingsView` 冲突/失败提示 | 新状态裸样式或复用错误弹窗 | 状态已有文案；视觉快照待落地 |
| E7 | 快 | `verify:budget`（首屏 JS gzip ≤ 200KB、CSS ≤ 15KB，sqlite-wasm 走静态资源不进首屏）；本地搜索 SQLite Worker 走 `notes_fts` bigram 召回 + 精确后过滤（与暴力匹配 120 组对拍）；localStorage 回退仍用纯函数暴力匹配（2 万张基准待落地） | 新增运行时依赖导致首屏暴涨 | 预算守卫已落地；FTS 对拍已落地；2 万张基准待落地 |
| E8 | 无障碍 | `tokens.test.ts` 对比度；弹层 `role="dialog" aria-modal`、状态区 `role="status" aria-live="polite"`、图标按钮 `aria-label`、焦点环 `styles.css` | 弹层无 aria-modal / 焦点不归还 | 基础属性已落地；axe 扫描待落地 |
| E9 | 不打扰 | `copy.test.ts` 禁止「保存成功/同步成功/已同步到云端」类文案；同步只更新顶栏文字，不弹 Toast；Toast 仅用于可撤销删除/导入导出结果 | 每次同步弹「同步成功」 | ✅ 已落地 |
| E10 | 可恢复 | 设置页「导出全部数据（ZIP，含 notes.json + 按月 Markdown + manifest 校验和）→ 清空本地缓存 → 导入备份（JSON / ZIP）」；配额不足横幅提供导出与清理图片缓存；每周 R2 逻辑备份（Worker `backups.ts`） | 导出漏附件元数据 | 本地 ZIP 导出/导入与配额横幅已落地；恢复演练脚本待落地 |

## 视觉与状态更新规则

- 改对比度阈值、文案快照、预算阈值必须人工批准（`CODEOWNERS` 指向 `scripts/verify/*`）。
- 新增界面状态时，一次性补齐：中文文案（`copy.ts`）、空/错误/离线态、键盘焦点与 aria、浅/深两套对比度。
- 任何「静默吞错」都视为 E2 缺陷：失败必须有可感知但克制的反馈（顶栏状态或可撤销 Toast）。
