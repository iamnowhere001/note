# M84-01 · 大模型批注共享内核：单卡与周记复用存储与请求状态机

档位：M

何时读我：改 `domain/ai/annotation*.ts`、`domain/ai/weeklyAnnotation.ts`、`hooks/useAnnotationRequest.ts` 或 `components/AnnotationNote.tsx` / `WeeklyAnnotation.tsx` 时。

## 背景与痛点
- 单卡批注（`annotation.ts`）与周记批注（`weeklyAnnotation.ts`）各自维护一套存储读写、模型名清洗、时间戳容错、同槽位旧缓存清理、全局按 `at` 淘汰与首次发送提示标记，逻辑几乎逐行重复且已分叉（`safeRemove` 返回值、缓存键枚举条件不同）。
- `AnnotationNote.tsx` 与 `WeeklyAnnotation.tsx` 各自维护一套请求状态机（busy / error / notice / generated / silence / 换卡重置 / 自动邀请一次 / 再问 / 重试 / 清除），新增行为需要两边同步修改，容易漏改。

## 目标
1. 抽出 `domain/ai/annotationStore.ts`：集中提供批注条目的读取校验、写入清理与容量淘汰、提示标记读写、模型名清洗与缓存键枚举；单卡与周记共用同一实现。
2. 抽出 `hooks/useAnnotationRequest.ts`：集中管理批注请求状态机（缓存读取、预览确认、发送、再问、重试、清除、换 stage 重置、自动邀请一次），两个批注组件复用。
3. 行为、文案、缓存前缀、阈值与可访问性保持不变；同步消除 quote/行首清单清理的重复实现。

## 非目标
不改提示词、输出契约、缓存前缀 / 上限、首次预览语义与文案；不改 `api/llm.ts` 通道或设置页；不新增依赖；不改样式令牌与 DOM 结构（`annotation.css` 可确认无需改动）。

## 验收标准（可测）
- [x] 新增 `annotationStore` 单测覆盖：坏 JSON / 非法正文 / 模型名清洗与 40 字截断、同槽位旧哈希清理、全局按 `at` 淘汰保留当前项、存储异常不抛出（先红后绿）
- [x] 单卡与周记批注的现有单测全绿（`annotation.test.ts`、`weeklyAnnotation.test.ts`、`llm.test.ts`），缓存键、提示键、淘汰与输出契约零回归
- [x] `AnnotationNote` 与 `WeeklyAnnotation` 共用 `useAnnotationRequest`，不再各自实现 `runRequest` / `openAsk` / `confirmNotice` / `askAgain` / `retry` / `clearOne`
- [x] 相关 E2E（`llm-annotation*.spec.ts`）全绿：首次预览只拦一次、再问替换、取消/清除、关闭总开关隐藏、周记批注与对读批注
- [x] `annotation.ts` / `weeklyAnnotation.ts` / `AnnotationNote.tsx` 行数下降（`AnnotationNote.tsx` 回到 400 行以下），`pnpm check`、`pnpm verify` 通过

## 涉及文件
- 新增 `apps/web/src/domain/ai/annotationStore.ts`、`annotationStore.test.ts`
- 修改 `apps/web/src/domain/ai/annotation.ts`、`weeklyAnnotation.ts`
- 新增 `apps/web/src/hooks/useAnnotationRequest.ts`
- 修改 `apps/web/src/components/AnnotationNote.tsx`、`WeeklyAnnotation.tsx`
- 文档 `docs/tasks/M84-01-annotation-shared-kernel.md`、`docs/tasks/README.md`

## 验收证据
- 单测：`pnpm --filter @note/web exec vitest run src/domain/ai/annotationStore.test.ts src/domain/ai/annotation.test.ts src/domain/ai/weeklyAnnotation.test.ts src/domain/ai/llm.test.ts` → 4 文件 36 用例通过
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/llm-annotation.spec.ts e2e/llm-annotation-entries.spec.ts e2e/llm-annotation-pair.spec.ts e2e/llm-annotation-weekly.spec.ts` → 15 passed
- 命令：`pnpm check` 通过（12 tasks successful）；`pnpm verify` → `VERIFY_OK`
- 行数：`annotation.ts` 480 → 372；`weeklyAnnotation.ts` 414 → 299；`AnnotationNote.tsx` 401 → 310；`WeeklyAnnotation.tsx` 289 → 203

## 实际改动与偏差
- 新增 `domain/ai/annotationStore.ts`（条目校验读写、模型名清洗、缓存枚举与按 `at` 淘汰、提示标记、行内前缀/引号清理）；单卡与周记共用，原有导出与缓存键/上限/阈值保持不变。
- 新增 `hooks/useAnnotationRequest.ts`（缓存读取、首次预览、请求、再问/重试/清除、槽位切换重置、自动邀请一次）；两个批注组件只保留各自展示与本机提示/关于浮层状态差异。
- 偏差：无行为与样式改动；`writeAnnotationEntry` 直接序列化标准化后的条目对象，字段集合与原写入一致，仅 JSON 键顺序不同（读取按字段解析，已有测试全部通过）。
