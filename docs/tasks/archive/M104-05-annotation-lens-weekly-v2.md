# M104-05 · 批注视角 + 周记批注 v2

档位：L
何时读我：改 `domain/ai/{annotation,annotationKeys,weeklyAnnotation,taskRegistry}.ts`、`hooks/useAnnotationRequest.ts`、`components/review/{AnnotationNote,AnnotationLensMenu,WeeklyAnnotation}.tsx`、`design/{annotationCopy,weeklyAnnotationPrompt}.ts`、`styles/annotation.css` 或批注 / 周记提示词与缓存键时。上游：M104-02 注册表、M104-03 校样台、M104-04 开关与缓存分类；审定方案 v2 §4.3 / §7.2；ADR-0033 / ADR-0034 补记。

## 目标
- 单卡批注视角：结果区「再问一句」右侧加「换个视角」菜单（提问 / 盲点 / 行动 / 连接）；徽标仍是「大模型批注」，非提问视角附视角小字；提示词升 v3（仅在 system 末尾追加视角取向段）；输出契约不变。
- 缓存 v3：单卡键带视角与来路槽位（`note.annot.v3.<noteId>.<lens>.<cueToken>.<hash>`），换视角优先命中缓存、不同视角互不清除；对读 `note.annot.v3.pair.*`；旧 v2 / 周记 v1 不再读取但可清。
- 周记批注 v2：结构化「3 关键词 chip + 一句拉扯 + 一句提问」（JSON 输出、合计 ≤120 字）；缓存 `note.annot.week.v2.*`；「换一条」回传结构化紧凑文本；校样台按新结构展示与复制。

## 非目标
不改周记资格 / 选片段上限（8 条 ×160 字）；不改对读；不做跨任务新能力（文档 AI / 相关挑选 / 标签建议 / 回顾一页属 M104-06–10）；不迁移旧缓存；不新增依赖。

## 视觉目标
- 参考：现有批注页边朱批（左竖线 + 衬线正文 + 小签署名）与 M104-04 浮层规格。
  1. 「换个视角」与「再问一句」同为小字文本按钮，菜单为纸卡浮层（当前项带勾、hover 纸底、Esc 归还焦点），不抢批注正文。
  2. 视角小字（盲点 / 行动 / 连接）用 accent 小字贴在徽标右侧，与模型名灰字区分；深色下对比一致。
  3. 周记关键词 chip 用 pill 浅纸底 + 小字距，拉扯次色、提问正文色，两行层次清楚；390 宽不横向溢出。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 视角内核 + 缓存 v3：`AnnotationLens`、四视角提示词段、单卡槽位键（视角 + 来路）、`annotation.ts` 泛型结果 | `domain/ai/{annotationKeys,annotation}.ts`、`design/annotationCopy.ts`（+ 测试） | 单测：四视角提示词差异、对读忽略、分槽互不清、契约反例、预览后缀 | — |
| 2 | 周记 v2：JSON 输出契约、校验 / 反例 / 注入 / 总长 120、缓存 v2、提示词 v2、注册表 / API 泛型 | `domain/ai/weeklyAnnotation.ts`、`design/weeklyAnnotationPrompt.ts`、`domain/ai/taskRegistry.ts`、`api/llm.ts`、`hooks/useAnnotationRequest.ts`（+ 测试） | 单测：结构正反例、沉默、换一条、缓存 v2 / 24 条 / 旧值拒绝；全量 `pnpm check` | 1 |
| 3 | 界面：换个视角菜单组件、视角小字、周记关键词 / 拉扯 / 提问渲染、校样台按 v2 展示与复制、样式 | `components/review/{AnnotationNote,AnnotationLensMenu,WeeklyAnnotation}.tsx`、`components/settings/{LlmPlaygroundParts,SettingsLlmPlayground}.tsx`、`hooks/useLlmPlayground.ts`、`styles/annotation.css` | E2E：换视角全流程、周记 v2 命中 / 换一条 / 编辑失效 / 沉默 / 390；axe 0 serious | 1、2 |
| 4 | 证据与收尾：既有 E2E 前缀与周记 mock 适配、新 E2E、截图自评、ADR 补记 / overview / CHANGELOG / `close-card` | `e2e/{llm-annotation*,settings-llm*}.spec.ts`、`docs/adr/003{3,4}-*.md`、`docs/architecture/overview.md` | `pnpm check`、`pnpm verify`、`pnpm verify:full`、截图自评 | 1–3 |

## 验收标准（可测）
- [x] 单卡批注结果出现「换个视角」菜单（四项单选、当前带勾、Esc 只关菜单）；选盲点 / 行动 / 连接后提示词只追加对应取向段并仍输出一句 ≤45 字问句；徽标仍为「大模型批注」+ 视角小字；对读不出现该菜单
- [x] 缓存 v3：单卡键含视角与来路槽位；换视角优先命中缓存不重发、换回提问直接命中；旧 v2 缓存不读但可按「旧版缓存」清除
- [x] 周记批注 v2：JSON 对象校验（恰好 3 个不同关键词、拉扯非问句、提问像问句、合计 ≤120 字）；沉默 / 非 JSON / 注入 / 超长分别处理；展示为 3 关键词 chip + 拉扯 + 提问；「换一条」回传上一条结构化文本
- [x] 周记缓存升 `note.annot.week.v2.`，同周只留最新快照、24 条按 at 淘汰、旧 v1 文本值拒读；校样台周记结果与复制用结构化文本
- [x] 单测 / E2E 覆盖四视角与周记 v2 正反例、界面全流程与 390 窄屏；截图自评 1440 浅 / 深 + 390
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/ai/{annotationKeys,annotation,weeklyAnnotation,taskRegistry}.ts`、`api/llm.ts`、`hooks/{useAnnotationRequest,useLlmPlayground}.ts`、`design/{annotationCopy,weeklyAnnotationPrompt,copy.test}.ts`、`components/review/{AnnotationNote,AnnotationLensMenu,WeeklyAnnotation}.tsx`、`components/settings/{LlmPlaygroundParts,SettingsLlmPlayground}.tsx`、`styles/annotation.css`、`e2e/{llm-annotation*,settings-llm*}.spec.ts`、`docs/adr/003{3,4}-*.md`、`docs/architecture/overview.md`、`docs/tasks/{M104-05-annotation-lens-weekly-v2,README}.md`、`CHANGELOG.md`（+ 各测试）

## 规模 / 风险
约 24 文件 / 1400–1700 行（含测试与 E2E）。风险：周记 JSON 输出对弱模型更严（invalid_output 可重试，不自动重发）；旧 v2 / 周记 v1 缓存会落到「旧版缓存」分类（符合「不再读取但可清」）；避免首屏预算上涨（新菜单在批注懒加载分块内）。

## 验收证据（L 档必填）
- 内核单测：`annotation.test.ts` 新增「视角」4 用例（四视角提示词差异 / 对读忽略；视角分槽互不清、非法视角回落；输出契约反例；预览后缀），缓存 v3 键断言更新；`weeklyAnnotation.test.ts` 重写为 v2（结构正反例 / 注入 / 沉默 / 提示词 / 片段与资格 / 缓存 v2 与旧值拒绝 / 24 条 / notice）；`taskRegistry.test.ts`、`api/llm*.test.ts`、`cacheAdmin.test.ts`（v3 分类 + 旧 v2/周记 v1 归 legacy 可清）；`pnpm check` 全绿（33 个 AI/API/设计测试文件 188 用例起全过）。
- 界面 E2E：`e2e/llm-annotation-entries.spec.ts` 新增「换个视角」用例（菜单 4 项 / 当前勾选 / Esc 只关菜单 / 盲点请求含取向段且徽标仍「大模型批注」+ 盲点小字 / 换回提问命中缓存零请求 / 行动视角 + 再问一句附上一句 / 3 个视角分 3 槽）；`e2e/llm-annotation-weekly.spec.ts` 全量适配 v2（JSON 回调、关键词 chip、拉扯 + 提问、`week.v2` 键、换一条带 `关键词：慢 / 先跑 / 节奏`、编辑失效、沉默、390）；`llm-annotation.spec.ts`、`llm-annotation-pair.spec.ts`（`v3.pair`）、`settings-llm*.spec.ts` 全过。
- 质量门：`pnpm check` 全绿；`pnpm verify` 全绿（`VERIFY_OK` 7.2s）；`pnpm verify:full` 全绿（`VERIFY_FULL_OK` 168.1s，含全部 E2E / axe / 视觉快照）。首轮完整跑时既有 `e2e/docs-editor.spec.ts` 源码模式用例与 `e2e/settings-llm-playground.spec.ts` axe 用例各抖动一次（单跑均通过，与 M104-03 记录的同类既有抖动一致），重跑全量通过。

## 截图证据（UI / 样式卡必填）
- 目录 `.screenshots/m104-05/`：`desktop-light-lens-menu.png`、`desktop-dark-lens-menu.png`、`desktop-dark-lens-blind.png`、`mobile-light-weekly-v2.png`（1440×900 浅 / 深，390×844 浅）。
- 自评：① 换个视角菜单纸卡浮层、当前「提问」带勾，与「再问一句」同一行小字按钮，不抢正文；② 深色下徽标「大模型批注」右侧「盲点」小字用 accent 可与模型灰字区分，仍保持左竖线朱批形态；③ 390 宽周记关键词 chip 一行排开、拉扯次色与提问正文色分两行，无横向溢出。

## 实际改动与偏差



- 实际规模：33 文件（不含任务卡与 CHANGELOG）/ +902 −302 行，另新增 `AnnotationLensMenu.tsx`（约 70 行）；按单卡一提交。
- 偏差 1（缓存键顺序）：单卡缓存键把来路 `cueToken` 放在正文哈希之前（`v3.<noteId>.<lens>.<cueToken>.<hash>`），使「同槽换正文只清同槽旧哈希」与「不同来路 / 不同视角互不清除」同时成立；初版把 cue 放末尾会误清其它来路。
- 偏差 2（契约复用）：四个视角沿用原「一句 ≤45 字问句」输出契约，只追加 system 取向段（提问段为空，与 v2 逐字一致），不新增输出格式，弱模型不必再学新格式；周记 v2 才采用 JSON 结构。
- 偏差 3（旧缓存）：v2 单卡与周记 v1 不再读取，但仍在 `note.annot.` 前缀内，归「旧版缓存」分类可清，不做迁移。
- 偏差 4（文档）：设计文档（仓库外）不入库（活文档预算 5600 行）；M104-05 不新建 ADR，仅在 ADR-0033 / ADR-0034 末尾补记并同行更新 `overview.md`。
批注新增提问/盲点/行动/连接四视角（提示词 v3 追加取向段、缓存 v3 按视角与来路分槽互不清）；周记批注升级为 3 关键词 + 拉扯 + 一问的 JSON 契约（缓存 v2、换一条回传结构化文本）；校样台与 E2E / 截图同步。
