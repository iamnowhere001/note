# M56-01 · 相关笔记双栏「对读批注」（P2）

何时读我：实现/评审相关笔记弹窗的对读批注时。上游：[`docs/design/llm-annotation.md`](../../design/llm-annotation.md) §5.4/§8/§9/§13、[ADR-0033](../../adr/0033-llm-annotation.md)；依赖：M54-01 / M54-02（批注内核与页边朱批组件）。

## 目标

在相关笔记双栏弹窗里，把「本笔记」和右栏的某一张相关笔记放在一起，请大模型只写一句「对读」批注：只问两张卡一致、变化还是互相拉扯；发送两张卡各 ≤ 800 字的截断片段、共同标签与相关度，不发送整个库；批注显示在左栏本笔记下方，可收起，窄屏自动切回本笔记页签。

## 非目标

- 不做周记跨卡聚合批注（L2，需独立 ADR，M56-02）；不在弹窗里给单张卡挂普通批注入口（保持 `annotationEntry='none'`）；不改相关笔记匹配算法与双栏布局；不自动发请求。

## 验收清单（可测）

- [x] 内核（`domain/ai/annotation.ts`）：`AnnotationInput` 增加 `pairNoteId / pairContent / pairRelation`；对读模式用独立 system prompt（只允许「对读」类，不出现【追问】/【具体化】/【反证】）；两张卡各 `≤ ANNOTATION_PAIR_MAX (800)`；user 消息含两张卡、共同标签（≤3）与「相关度 N%」，不含整库/卡片 id；「再问一句」仍只附 ≤60 字上一句。
- [x] 对读缓存独立命名空间 `note.annot.v2.pair.<noteId>.<pairNoteId>.<两卡正文哈希>`：不覆盖、也不被单卡批注覆盖；同一对卡换正文即失配、换相关卡互不影响；仍计入 100 条全局上限按 `at` 淘汰；删卡时清掉本卡的单卡与「本卡作为任一侧」的对读批注；关闭总开关不读缓存。
- [x] 首次发送预览：`annotationSendSummary` 返回对读两卡字数与相关度；`annotPreviewBody` 显示「这张卡片（约 X 字）、另一张卡片（约 Y 字）、共同标签 N 个、相关度 R%」。
- [x] 入口（`RelatedDialog` + `MemoCard` 右栏工具栏）：仅当 `useLlmReady()`、本笔记与相关卡都 ≥8 字时，右栏每张相关卡工具栏出现「对读批注」（次级文字按钮，不做悬停才可见）；点击固定该卡为对读对象，左栏本笔记下方懒加载 `AnnotationNote`（`autoAsk`，首次仍先预览、已缓存只展示、可收起）；再点同一对卡命中缓存不重复请求；换相关卡/换当前笔记（promote/back）/关闭总开关/保存编辑后收起复位；窄屏点入口自动切到「本笔记」页签并滚动到批注。
- [x] `requestAnnotation` 对读请求写入对读缓存键并复用沉默/问句/限长输出契约；`AnnotationNote` 的「清除这条批注」只清当前对读键；`AnnotationEntry` 与单卡入口行为不变。
- [x] 测试与目检：内核单测（对读提示词/截断/缓存命名空间与清理/摘要）、`api/llm.test.ts` 对读请求与缓存；e2e 新增对读用例（关闭总开关无入口；右栏「对读批注」→ 预览 → 发送 → 左栏下方批注 → 收起 → 再看命中缓存；edit 后收起/缓存失效；390px 点入口切到本笔记页签）；浅/深/390px 截图目检；`e2e/related-dialog.spec.ts` 回归。
- [x] `pnpm check`、相关 Playwright（`related-dialog`、`llm-annotation-entries`、`llm-annotation`、`walk`、`weekly`）与 `pnpm verify` 全绿；`verify:budget` 不超（JS 200 KB / CSS 15 KB）。

## 涉及文件（预期）

`apps/web/src/domain/ai/annotation.ts`（+test）；`design/annotationCopy.ts` `design/annotationPairPrompt.ts`；`api/llm.ts`（+test）；`components/AnnotationNote.tsx` `components/AnnotationEntry.tsx` `components/MemoCard.tsx`；`views/RelatedDialog.tsx`；`styles/related.css`；`e2e/llm-annotation-pair.spec.ts`；设计文档 §9/§13、ADR-0033 补充、`visual-system.md` §5.19。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：对读缓存与单卡缓存同卡共存（用独立主键前缀 + 删除双向清理，单测锁定）；右栏多张相关卡时「对读对象」歧义（定为每张右栏相关卡工具栏带入口，选谁与谁对读）；窄屏单栏页签切换后批注位置。

## 实际改动与偏差



内核新增对读输入（`pairNoteId/pairContent/pairRelation`）、只读类 system prompt（拆到 `design/annotationPairPrompt.ts`，避免被入口文案模块带进首屏）、`clipPairContent`（每张 ≤800）、对读摘要/预览与独立缓存命名空间 `note.annot.v2.pair.*`（单卡/对读互不覆盖，100 条合计淘汰，删卡双向清理）。
相关笔记弹窗右栏每张相关卡工具栏（经 `MemoCard.toolbarExtra` 按需传入，不把入口代码留在首屏卡片）放「对读批注」，左栏本笔记下方懒加载 `AnnotationNote`（引子「与『…』对读」、首次预览、可收起）；保存编辑/切换当前笔记/相关卡失效/关总开关自动收起，窄屏点入口切回本笔记页签并滚入可视区；`AnnotationNote.autoAsk` 改为每次挂载只邀请一次，正文后台变化不再自动计费。
`pnpm verify` 全绿（JS 199.8/200 KB、CSS 14.9/15 KB）；`annotation.test.ts` +4、`api/llm.test.ts` +1、`llm-annotation-pair.spec.ts` 4 例与 `related-dialog` / `llm-annotation*` / `walk` / `weekly` 回归通过；1440×900 浅/深与 390×844 截图目检。
内核新增只读类对读提示词（懒加载模块）、双卡各 ≤800 截断、对读预览摘要与独立缓存命名空间 note.annot.v2.pair.*（与单卡互不覆盖、删卡双向清理）；相关笔记弹窗右栏每张相关卡工具栏「对读批注」、左栏本笔记下方引子+页边朱批，编辑/切换/关开关/窄屏复位，autoAsk 每次挂载只邀请一次；pnpm verify 全绿（JS 199.8/200 KB、CSS 14.9/15 KB），新增单测 5 例与 e2e 4 例，浅/深/390px 目检。
