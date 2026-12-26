# M104-02 · LLM 任务注册表与统一运行：现有四个大模型任务迁入 runLlmTask

档位：M

何时读我：改 `domain/ai/taskRegistry.ts`、`domain/ai/runMeta.ts` 或 `api/llm.ts` 的 `runLlmTask` / `requestAnnotation` / `requestWeeklyAnnotation` / `requestMapInsight` 时。上游：ADR-0032 / 0033 / 0034；设计：《大模型能力增强方案 v2》§7.2 与 §8（M104 系列第一张）；后续：M104-03 校样台、M104-04 功能开关与用量。

## 目标
1. 新增 `domain/ai/taskRegistry.ts`：把现有四个大模型任务（单卡批注 / 对读批注 / 周记批注 / 地图解读）登记为「任务 id → 输入 / 输出类型、层级、超时、思考策略、提示词、输出契约、缓存读写」的唯一描述。
2. 新增 `domain/ai/runMeta.ts` 与 `api/llm.ts` 的 `runLlmTask(taskId, input, options)`：统一执行「缓存命中即返回 / 请求 → 输出契约 → 写缓存 → 运行元信息」；返回 `LlmRunResult`，`LlmRunMeta` 含 `taskId / model / elapsedMs / usage / cached / promptChars / replyChars / errorCode`。
3. 现有 `requestAnnotation`（单卡 / 对读按输入自动分流）、`requestWeeklyAnnotation`、`requestMapInsight` 改为注册表薄封装：提示词、输出契约、缓存前缀 / 上限、超时与思考策略、返回结果全部保持不变。

## 非目标
不改任何提示词、输出契约、缓存键 / 上限、预览与文案；不改 UI、设置页、hooks；不做调试台（M104-03）、功能开关 / 用量账本（M104-04）与文档任务；不新增依赖、不改 Worker / 数据库 / 同步。

## 验收标准（可测）
- [x] 注册表覆盖 4 个任务（`annotation.single` / `annotation.pair` / `annotation.weekly` 属旁注、`map.insight` 属洞见）：每项可构建提示词、校验输出契约（含沉默与无效输出）与读写缓存；超时与思考策略与迁移前一致（`taskRegistry.test.ts`，先红后绿）
- [x] `runLlmTask` 四任务端到端可运行；`meta` 含任务 id、模型、耗时、usage、缓存命中、字数，失败带 `errorCode`；缓存命中不发请求且 `cached: true / elapsedMs: 0`；`refresh` 跳过读缓存仍写缓存；`debug` 不读不写缓存（`llmTask.test.ts`）
- [x] 现有 `api/llm.test.ts` 全部用例零修改通过；`pnpm --filter @note/web exec vitest run src/domain/ai src/api/llm.test.ts src/api/llmTask.test.ts` 全绿
- [x] 相关 E2E（`llm-annotation*.spec.ts`、`settings-llm.spec.ts`）全绿；`pnpm check`、`pnpm verify` 全绿
- [x] 无新增依赖；四任务的请求体（消息、超时、思考参数）、缓存写入与错误码与迁移前一致

## 涉及文件（预期）
`apps/web/src/domain/ai/{taskRegistry,runMeta,taskRegistry.test}.ts`、`apps/web/src/api/{llm,llmTask.test}.ts`、`docs/tasks/M104-02-llm-task-registry.md`、`docs/tasks/README.md`、`docs/architecture/overview.md`；顺带对齐基线 `docs-facts` 漂移（`docs/README.md`、`docs/ROADMAP.md`、`docs/tasks/README.md` 计划区、`docs/design/knowledge-base-docs.md` 一行）。

## 实际改动与偏差

新增 domain/ai/taskRegistry.ts、runMeta.ts 与 api/llm.ts 的 runLlmTask；四个现有任务迁入注册表（提示词、输出契约、缓存读写、超时与思考策略逐项对齐），requestAnnotation / requestWeeklyAnnotation / requestMapInsight 改为薄封装；单测 12 条新增 + 既有零修改通过，19 条相关 E2E 全绿；顺带对齐 5 条既有 docs-facts 漂移（ADR 篇数、计划区卡片索引行格式、knowledge-base-docs 超一行）。runLlmTask 第三参 config 改为必填（显式传参，避免缺省绕过总开关），与设计稿 §7.2 签名略有出入。
