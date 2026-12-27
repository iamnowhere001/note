# M136-01 · 代码审查：领域共享内核、UI 复用与死代码清理

档位：L（跨 domain / hooks / components / views 多个模块，目标 ≥ 4 个；不改协议、不改行为、不加依赖）
何时读我：追溯本仓库去重与复用改造的范围与证据，或新增同类代码前先看已有共享内核。上游：用户 2026-12-27「进行代码审查。修复存在的问题。清理冗余代码，提高代码组件的复用性。」；`docs/architecture/overview.md` §2、`docs/design/design-system.md`。

## 场景与目标
- 同一份逻辑散落多处（默认存储入口 19 份、模型输出 JSON 提取 6 份、周记/本周一页 7 个同名纯函数、剪贴板写入 3 份、AI 请求状态行 9 份、主页/标签页批量多选 ~90 行），改一处要同步 N 处。
- 目标：收敛到共享内核或复用组件；删除确认无引用的死代码；行为、文案、读屏语义与视觉保持一致（不改变任何用户可见行为）。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 领域共享存储入口 `defaultStorage()`；替换 18 处本地副本（`walkSession` 的 session 特例保留） | `domain/common/storage.ts`、`domain/**`、`capture/dictation.ts` | 新增单测 + `pnpm check` | — |
| 2 | 模型输出 JSON 提取单一实现：`llm.ts` 的 `extractJsonObject` 去围栏/配对扫描；删除 5 个本地副本，5 个解析器改调用 | `domain/ai/llm.ts`、`relatedPick.ts`、`tagSuggest.ts`、`weeklyAnnotation.ts`、`weeklyPage.ts`、`domain/docs/ai/selectionAsk.ts` | 5 个 parser 既有单测 + `llm.test.ts` 新用例 | — |
| 3 | 周记 / 本周一页共享内核：时间排序、标签去重、关键词清洗、沉默词识别、缓存按时间淘汰 | `domain/ai/weeklyShared.ts`、`weeklyAnnotation.ts`、`weeklyPage.ts` | 两个 weekly 测试文件全绿 | 2 |
| 4 | 剪贴板工具 `copyText`：统一 Clipboard API + execCommand 回退；替换重复实现与直接调用 | `app/clipboard.ts`、`CodeBlock.tsx`、`SettingsLlmPlayground.tsx`、`useDocsActions.ts` 等 | 新增单测 + 复制相关 E2E 回归 | — |
| 5 | AI 请求状态行复用：`LlmBusyRow` / `LlmRetryRow`（停止 / 已停止 / 错误 + 重试）替换文档、批注、相关挑选、标签建议、本周一页的重复 JSX | `components/ui/LlmStatusRow.tsx`、各 AI 入口 | 既有 `llm-stop` / AI E2E 回归 + 截图 | 4 |
| 6 | 多选复用：`useNoteMultiSelect` + `NoteSelectHead` / `NoteSelectBar` 替换 HomeView / TagView 重复逻辑 | `hooks/useNoteMultiSelect.ts`、`components/notes/NoteSelect*.tsx`、`HomeView.tsx`、`TagView.tsx` | `home-menu` 多选 E2E + 新增纯函数单测 | — |
| 7 | 死代码清理：确认无引用的 UI 导出与对应样式 | `SettingsPrimitives.tsx`、`Icon.tsx`、`EditorIcons.tsx`、相关 CSS | `pnpm verify` + 预算不涨 | — |
| 8 | 全量校验、截图自检、卡片尾注与 CHANGELOG | — | `pnpm verify`、`pnpm verify:full`、`pnpm close-card` | 1–7 |

## 非目标
- 不改协议 / schema / 缓存键 / 用量账本 / 状态机语义；不改文案与视觉表现；不改 `scripts/verify/*` 阈值；不加运行时依赖。
- 不重做 AI 交互壳状态机（`design/ai-shell-audit.md` P2 的「新增第 12 个任务再抽 `useLlmTaskRequest`」维持原判）。

## 验收标准（可测）
- [x] `defaultStorage` 只有 `domain/common/storage.ts` 一处实现；`walkSession` 的 session 特例保留；存储不可用时仍返回 null 不抛错。
- [x] `extractJsonObject` 只有 `domain/ai/llm.ts` 一处实现；5 个解析器的既有单测全绿，新增用例覆盖围栏 / 字符串内花括号 / 截断。
- [x] 周记与本周一页共用同一份排序 / 标签 / 关键词 / 沉默词 / 缓存淘汰实现；缓存行为与旧实现一致。
- [x] 剪贴板写入只走 `app/clipboard.ts` 的 `copyText`；失败提示与成功反馈不变。
- [x] 文档 AI、批注、相关挑选、标签建议、本周一页的停止 / 已停止 / 错误重试行复用同一组件；`llm-stop` 与 AI 相关 E2E 通过。
- [x] HomeView / TagView 不再各自维护多选状态机；`home-menu` 多选 E2E 通过。
- [x] 死代码删除后 `pnpm verify` 全绿、首屏预算不涨；`pnpm verify:full` 通过。
- [x] 任务卡尾注与 CHANGELOG 用户语言条目落库。

## 实际改动与偏差


- 共享内核落地：`domain/common/storage.ts`（`defaultStorage`，含 `annotationStore` / `localPref` 兼容导出转调，共 24 处收口）；`domain/ai/llm.ts` 新增 `parseLlmJsonObject` / `isSilenceReply`，5 个解析器删本地副本；`domain/ai/weeklyShared.ts` 抽周记/本周一页 7 个同名函数与缓存淘汰，顺带修复关键词清洗漏剥结尾 `》`；`app/clipboard.ts` 的 `copyText` 替换 12 处写入；`components/ui/LlmStatusRow.tsx` 的 `LlmBusyRow`（支持 `leading` 图标位）/ `LlmRetryRow` 替换 9 个 AI 组件状态行；`hooks/useNoteMultiSelect.ts` + `components/notes/NoteSelect.tsx` + `domain/notes/multiSelect.ts` 替换 HomeView / TagView 多选状态机，两页复制均改走 `copyText`，标签页保留失败提示、首页保持静默。
- 死代码清理：删除 `IconFilter`、`IconKey`、`IconRedo`、`IconMinus`、`IconTable` 与无界面引用的 `llmCacheCleared`（含对应测试断言）；`SettingsSkeleton` 无引用但 `SyncDevicesPanel` 有内联同构骨架，改为反向复用 `SettingsSkeleton`（不删）。同步更新 `apps/web/AGENTS.md` 目录地图。
- 偏差：地图解读 `ReadingBlock` 状态行结构差异较大（独立按钮 + 条件渲染），未迁到 `LlmRetryRow`；拆解表原估 18 处存储副本，实际收口 24 处；`walkSession` 的 session 变体保留。行为、文案、读屏语义与视觉不变（唯一用户可见差异为上述书名号清洗修复）。

## 验收证据
1. `defaultStorage`：`grep -rn "typeof localStorage" apps/web/src` 仅 `domain/common/storage.ts`（另 `store/store.ts` 等已改调共享入口）；`vitest run src/domain/common/storage.test.ts` 3 用例通过；`pnpm check` 绿。
2. `extractJsonObject`：`grep "function extractJsonObject"` 仅 `domain/ai/llm.ts:180`；`llm.test.ts` 新用例「模型回复 JSON 解析先去思考块与代码围栏，再取第一个配对对象」通过；5 个 parser 既有单测全绿。
3. 周记共享内核：`vitest run src/domain/ai/weeklyShared.test.ts` 8 用例通过（含 `#《慢，就是快》` → `慢就是快`）；周记/本周一页既有单测与 E2E 通过。
4. 剪贴板：`vitest run src/app/clipboard.test.ts` 4 用例通过；`grep "navigator.clipboard.writeText"` 仅 `app/clipboard.ts`（`components/docs/clipboard.ts` 为富文本三 MIME 专用通道保留）；复制相关 E2E 通过。
5. AI 状态行：`vitest run src/components/ui/LlmStatusRow.test.ts` 5 用例通过；`e2e/llm-stop.spec.ts`、`docs-ai-*`、`docs-polish`、`docs-editor-polish`、`llm-annotation-weekly`、`weekly-page`、`notes-ai-related-tags`、`settings-llm*` 全部通过；地图解读 `ReadingBlock` 未迁已记偏差。
6. 多选复用：`vitest run src/domain/notes/multiSelect.test.ts src/components/notes/NoteSelect.test.ts` 6 用例通过；`e2e/home-menu.spec.ts`「多选笔记：勾选、全选、完成退出」通过。
7. 死代码：`grep -rnw` 确认删除项无引用；`node scripts/verify/guards.mjs` → GUARDS_OK；`pnpm verify` → VERIFY_OK（含 verify:budget 通过）。
8. 全量校验：`pnpm verify:full` → VERIFY_FULL_OK（verify 7.3s + test:e2e 314.1s，253 passed / 5 skipped）。
收口存储 / JSON 提取 / 周记内核 / 剪贴板 / AI 状态行 / 多选状态机六处共享实现，删除 6 处无引用导出并反向复用设置骨架；行为与文案不变，顺带修复关键词清洗残留右书名号。
