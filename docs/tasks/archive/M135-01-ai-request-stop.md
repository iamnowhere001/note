# M135-01 · AI 请求中可停止：停止等待，后台照常记用量、写缓存

档位：L（跨 11 个 AI 入口 / 16 文件；交互语义变更先 ADR-0060）
何时读我：追溯「停止」按钮的语义、或给新增 AI 任务接入停止前。上游：`docs/ROADMAP.md` S7、`docs/design/ai-shell-audit.md` P1-2、`docs/adr/0060-ai-request-stop-waiting.md`；用户 2026-12-27 拍板「加停止按钮，停止后记用量、写缓存」。

## 场景与目标
- 慢模型 / 弱网时用户不必干等 30–60s：任何 AI 请求进行中都显示「停止」；点击后当前入口立刻退出忙碌、显示「已停止等待，后台会跑完这一次（照常计入用量）」与重试键，不弹错、不突然弹出迟到结果。
- 网络请求不中止：后台跑完后照常记 1 次用量、写本机缓存；停止后再点「再试一次」/ 重新打开入口，优先直接展示后台写回的缓存（零新请求）。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 共享语义与文案：ADR-0060 独立提交；`LLM_COPY.llmStop / llmStopped` | `docs/adr/0060-*.md`、`docs/architecture/overview.md`、`docs/README.md`、`design/llmCopy.ts` | `pnpm verify:docs-facts` | — |
| 2 | 共享 hook：`useAnnotationRequest` 加 `runSeq` 令牌、`stopped` / `stop()`；停止后重试 / 打开优先读缓存 | `hooks/useAnnotationRequest.ts` | 批注 / 本周一页 E2E 回归 | 1 |
| 3 | 批注与周页 UI：忙碌区「停止」、已停止行 + 重试；`annotation.css` 加 `.annot-stopped` | `AnnotationNote.tsx`、`WeeklyAnnotation.tsx`、`WeeklyPage.tsx`、`styles/annotation.css` | `llm-stop` 批注用例 + 回归 E2E | 2 |
| 4 | 文档四面板：`stopped` 状态、忙碌区「停止」、已停止行 + 重试；选区问 / 要点重试优先缓存 | `components/docs/ai/Doc{AskDrawer,DigestDrawer,QaPanel,PolishPanel}.tsx` | 文档 AI 3 个 E2E 回归 | 1 |
| 5 | 联想与地图：标签建议加 `stopped` 相位；相关挑选加 `stop()`；地图加停止 / 已停止并优先缓存 | `TagSuggestPanel.tsx`、`useRelatedPick.ts`、`RelatedPickControls.tsx`、`CognitiveMapView.tsx`、`MapDetail.tsx` | `llm-stop` 相关挑选 / 地图用例 + 回归 E2E | 1 |
| 6 | 新增停止 E2E、全量校验、截图自检、ROADMAP / 审计进度回填 | `e2e/llm-stop.spec.ts`、`docs/ROADMAP.md`、`docs/design/ai-shell-audit.md` | `pnpm verify` + `pnpm verify:full` | 2–5 |

## 非目标
- 不改 `chatCompletion` / 超时语义、不新增 `LlmErrorCode`、不改协议 / schema / 缓存格式 / 用量账本；设置 › 智能校样台（调试）不加停止。

## 验收标准（可测）
- [x] 11 个任务入口在请求中都能看到并可点「停止」；停止后无错误提示、无迟到结果弹出，显示已停止文案与重试入口。
- [x] 停止不中止网络：放行后本机用量 +1 且可缓存任务写入缓存；再点重试直接展示缓存结果、请求数仍为 1。
- [x] 无缓存任务（文档问答 / 润色 / 标签建议）停止后仅记用量，重试会重新请求（不展示假缓存）。
- [x] 现有 AI 相关 E2E 全量回归通过；`pnpm verify` 与 `pnpm verify:full` 通过；截图自检批注 / 相关挑选已停止态。
- [x] ADR-0060 独立提交并先于实现提交；ROADMAP 与审计文档落地进度回填。

## 实际改动与偏差


- 语义按用户拍板采用「停止等待」而非 abort 网络（ADR-0060）：要保留用量的用量统计与结果缓存，abort 拿不到 usage 与响应。
- E2E 深链路覆盖批注 / 相关挑选 / 地图解读；文档四面板与标签建议走同一 `seq` 作废模式，靠现有入口 E2E 回归 + 代码走查确认，未逐入口新增停止 E2E（如实记缺口）。
- 文档问答 / 润色 / 标签建议设计上不落缓存：停止后重试会重新请求，用量按实际请求累计。

## 验收证据
- 单测 / 类型：`pnpm verify` VERIFY_OK。
- 新增 E2E：`e2e/llm-stop.spec.ts` 3 passed（批注 / 相关挑选 / 地图：停止 → 无错误 → 缓存与用量写入 → 重试零新请求）。
- 回归 E2E：12 个 AI 相关 spec（批注 4 + 地图 2 + 文档 AI 3 + 本周一页 + 联想 AI + 设置 AI）37 passed。
- 截图：`.screenshots/m135/annotation-stopped-desktop-light.png`、`related-stopped-desktop-light.png`（已停止行用弱化文字、不误用错误红）。
- 全量质量门：`pnpm verify:full` VERIFY_FULL_OK（253 passed / 5 skipped，含 axe 与视觉快照）。
AI 请求中可停止：11 入口加「停止」= 停止等待（ADR-0060），后台照常记用量写缓存，重试优先命中缓存；E2E 3 例 + 37 例回归 + verify:full 全绿
