# M54-01 · 「大模型批注」内核：提示词 v2、沉默与缓存 v2

何时读我：实现/评审批注内核时。上游：[`docs/design/llm-annotation.md`](../../design/llm-annotation.md) §4/§8/§9、[ADR-0033](../../adr/0033-llm-annotation.md)；依赖：M53-01 / ADR-0032。

## 目标

把批注从漫步页的接缝收拢为独立、可复用的内核：四类问法与质量标尺、沉默哨兵、问句输出契约、最小片段截断、带提示词版本的缓存 v2（100 条淘汰、同卡旧哈希清理、清单条/清卡）、统一的 `requestAnnotation`，并修复「关闭总开关仍显示缓存批注」与「整卡外发」。

## 非目标

- 不新增入口（时间线/回顾/对读）、不改 `WalkStage` 视觉（属 M54-02）；不做流式、不做服务端、不改协议/schema/迁移；不新增运行时依赖。

## 验收清单

- [x] `design/annotationCopy.ts`：六条信条相关文案、四类问法 system prompt v2、预览/关于/沉默/再问等键；并入 `COPY`，`copy.test.ts` 补键。
- [x] `domain/ai/annotation.ts`：`buildAnnotationPrompt`（截断 ≤1200/800+400、上一张 ≤240、线索 ≤3+3、再问附上一句 ≤60）、`parseAnnotationReply`（沉默 `无`、问句校验、降噪、限长 60）、`readAnnotation` / `writeAnnotation` / `removeAnnotation` / `removeAnnotationsForNote`、`annotationNoticeSeen/mark`、`isAnnotationEligible`（去空白 ≥ 8 字）；单测覆盖。
- [x] `api/llm.ts`：`requestAnnotation` 取代 `requestGuideAnnotation`（60s、DeepSeek 关闭思考、错误分类、沉默不写缓存、写入失败仍返回本次结果）。
- [x] `domain/walk/guide.ts` 只留本机提示；删除 `WALK_GUIDE_PROMPT`、`readLlmGuide` / `writeLlmGuide` / `buildGuidePrompt`；`llmCache.ts` 前缀加 `note.annot.`（保留旧前缀可清）；迁移既有测试并补新用例。
- [x] 关闭总开关（`llmReady=false`）时不读缓存、不展示任何大模型批注（组件侧由 M54-02 接入并 e2e 断言）。

## 涉及文件

`apps/web/src/design/annotationCopy.ts` `design/copy.ts` `design/copy.test.ts` `design/llmCopy.ts` `design/walkCopy.ts`；`domain/ai/annotation.ts(+test)` `domain/ai/llmCache.ts(+test)` `domain/ai/llm.ts`；`api/llm.ts(+test)`；`domain/walk/guide.ts(+test)`。

## 实际改动与偏差

批注内核：新增 domain/ai/annotation.ts（prompt v2 四类问法、沉默哨兵、问句契约与 60 字限长、1200/240/线索 3+3 截断、缓存 v2 100 条淘汰/同卡旧哈希清理/清单条清卡、首次预览标记）与 design/annotationCopy.ts；api/llm requestAnnotation 取代 requestGuideAnnotation；walk/guide 只留本机提示；llmCache 前缀加 note.annot. 并保留旧前缀可清；单测 51 例覆盖。
