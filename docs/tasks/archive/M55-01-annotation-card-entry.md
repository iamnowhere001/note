# M55-01 · 时间线卡片「…」菜单批注入口

何时读我：实现/评审时间线卡片的大模型批注入口时。上游：[`docs/design/llm-annotation.md`](../../design/llm-annotation.md) §5.2/§13、[ADR-0033](../../adr/0033-llm-annotation.md)；依赖：M54-01 / M54-02。

## 目标

时间线卡片只在「…」菜单提供「请它批注 / 查看批注」：点开后按需加载批注组件并在卡片底部展开页边朱批（可收起），缓存命中当前正文时文案变「查看批注」；删除卡片时尽力清掉它的批注；首屏预算不破。

## 非目标

- 不做悬停按钮、不做卡角常驻入口；不进入只读查询视图（主题/搜索高亮/历史版本/冲突对比）与「那年今日」；相关笔记弹窗的对读批注属 P2（M56-01）；不自动发请求；不改批注内核、协议或依赖。

## 验收清单

- [x] `AnnotationMenuItem`（懒加载）：总开关打开且正文去空白 ≥8 字时才渲染菜单项；当前正文有缓存时显示「查看批注」，否则「请它批注」；`MemoMenu` 仅收到 `onAnnotate` 时渲染，`MemoCard` 默认 `annotationEntry='menu'`。
- [x] 卡片内展开：`MemoCard` 动态加载 `AnnotationNote`，`autoAsk` 打开即邀请（首次仍先出预览，有缓存只展示，「收起」回到安静卡片）；进入编辑/正文变化时收起展开；无本机提示时 `AnnotationNote` 只显示入口/批注，不显示空的「本机提示」签；`.annot-embedded` 间距放在 `annotation.css`。
- [x] 删除清理：`useNoteActions` 在移入回收站、批量删除、彻底删除、清空回收站与冲突副本删除时动态加载 `removeAnnotationsForNote` 尽力清掉该卡全部批注缓存。
- [x] 只读与旁路：主题只读视图不渲染菜单；「那年今日」传 `annotationEntry='none'`；相关笔记弹窗暂挂 `annotationEntry='none'`（等 P2 对读批注）。
- [x] 预算与验证：批注菜单项与批注组件均按需加载，`pnpm verify:budget` 通过（JS 199.7 / 200 KB、CSS 14.9 / 15 KB）；`e2e/llm-annotation-entries.spec.ts` 覆盖关总开关无入口、菜单预览/发送/收起后「查看批注」命中缓存不重复请求、删除卡片清理缓存；浅/深/390px 截图目检。

## 涉及文件

`apps/web/src/components/AnnotationMenuItem.tsx` `components/AnnotationEntry.tsx` `components/AnnotationNote.tsx` `components/MemoCard.tsx` `components/MemoMenu.tsx` `components/MemoList.tsx`；`views/OnThisDayView.tsx` `views/RelatedDialog.tsx`；`hooks/useNoteActions.ts`；`design/annotationCopy.ts` `design/copy.test.ts`；`styles/annotation.css`；`e2e/llm-annotation-entries.spec.ts`。

## 实际改动与偏差

时间线卡片「…」菜单懒加载批注项（请它批注/查看批注）；卡片内按需展开 AnnotationNote（autoAsk 首次预览、可收起）；MemoCard/MemoMenu 默认菜单入口，MemoList 的「那年今日」与相关笔记旁路；删卡时动态加载清批注；首屏预算 JS 199.7/200 KB、CSS 14.9/15 KB 达标；e2e 覆盖关总开关无入口与菜单预览/缓存复用/删卡清理，浅深与 390px 目检。
