# M62-08 · 问句台账（R8）

> 状态（2026-12-24）：已完成。上游：`docs/design/recall-loop-review.md` §4 图 C、§5 R8、ADR-0046。

何时读我：验收问句台账、回顾卡片旧问句提示或「写一句回应后问句不再出现」时。

## 目标
把用户卡里的问号与批注一问汇成本机「未回答的一问」；回顾抽到这张卡时提示旧问句，写一句回应即把问句标为已回应。

## 非目标
不做 R10 语义联想；不做独立台账页面；不改同步协议；不新增请求。

## 验收标准（可测）
- [x] `domain/recall/questions.ts` + `questions.test.ts`：提取、归一、读写上限 200、合并、来源过滤、已回应标记。
- [x] `annotation.ts` 增 `readAnnotationQuestions`（只扫单卡槽位，不请求模型），`annotation.ts` 不超存量基线。
- [x] 回顾总开关关闭时不读批注缓存、不显示模型问句；开启时卡片显示「上次你在这里问过：……」，回应后写回已回应。
- [x] 文案进 `copy.ts`、样式用既有 token 写在 `styles/views.css`；`pnpm verify` 全绿。

## 实际改动与偏差


台账只做了「回顾里显示 + 回应标记」，未做独立列表视图与周记批注来源（保留 `weekly` 类型位）。

## 涉及文件
`domain/recall/questions.ts(+test)`、`domain/ai/annotation.ts`、`views/ReviewView.tsx`、`components/ReviewStage.tsx`、`design/copy.ts`、`styles/views.css`、`docs/adr/0046-*.md`、本卡与索引。
本机问句台账 note.recall.questions（上限 200），收卡内问号与批注一问；总开关关闭不读不显示模型问句；回顾卡片提示旧问句，回应后标记
