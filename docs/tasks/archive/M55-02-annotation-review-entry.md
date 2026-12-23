# M55-02 · 每日回顾与每周回顾的按需批注入口

何时读我：实现/评审回顾场景的大模型批注入口时。上游：[`docs/design/llm-annotation.md`](../../design/llm-annotation.md) §5.3/§13、[ADR-0033](../../adr/0033-llm-annotation.md)；依赖：M54-01 / M54-02、M55-01（共享 `AnnotationEntry`）。

## 目标

每日回顾与每周回顾「重读三张」提供按需批注入口：收起时只占一行小字按钮（请它批注 / 查看批注），点开在卡片下方展开页边朱批；打开视图不自动发请求，不破坏一次一张的舞台布局与翻页焦点。

## 非目标

- 不对「今天是回顾」自动批注；不做周记跨卡聚合批注（L2，需独立 ADR，M56-02）；不改回顾选卡/节律算法；不改漫步与时间线入口行为。

## 验收清单

- [x] `AnnotationEntry` 共享入口：关闭大模型增强或正文去空白 <8 字时整块不渲染（不占位）；收起为 `btn btn-text btn-sm` 小字按钮（有缓存「查看批注」否则「请它批注」）；点开懒加载 `AnnotationNote` 并 `autoAsk`（首次预览仍只拦一次）；换卡自动收起不残留；入口区域拦截触摸起手，不触发回顾舞台横滑。
- [x] 每日回顾：`ReviewStage` 在 `.review-card` 下方、`.review-controls` 上方渲染入口（`.review-annot` 间距在 `views.css`，不占首屏 CSS）；`ReviewView` 的 ←/→ 翻卡键盘处理忽略 `.annot` 内焦点。
- [x] 每周回顾：`WeeklyView` 的「重读三张 / 全部」卡片以 `annotationEntry='inline'` 在卡底渲染入口；与时间线「…」菜单共享同一缓存（同卡同正文同一缓存键，标注后菜单显示「查看批注」且零重复请求）。
- [x] 测试与目检：`e2e/llm-annotation-entries.spec.ts` 覆盖每周入口不自动请求、预览发送、收起显示「查看批注」、与时间线共享缓存；每日回顾入口卡片下方小字按钮、预览发送、收起显示「查看批注」；浅/深与 390px 截图目检。
- [x] `pnpm check`、相关 Playwright（`llm-annotation` / `walk` / `weekly` / `related-dialog` / `llm-annotation-entries`）、`pnpm verify` 全绿。

## 涉及文件

`apps/web/src/components/ReviewStage.tsx` `components/AnnotationEntry.tsx`；`views/WeeklyView.tsx` `views/ReviewView.tsx`；`styles/views.css`；`e2e/llm-annotation-entries.spec.ts`。

## 实际改动与偏差

新增 AnnotationEntry 共享入口（收起一行小字「请它批注/查看批注」，点开懒加载 AnnotationNote autoAsk，可收起、换卡复位、拦截触摸防横滑）；ReviewStage 卡片下方/翻页上方接入并按 .review-annot 留白，ReviewView 翻卡键盘忽略 .annot；WeeklyView 重读三张/全部卡片以 inline 入口接入，与时间线卡片菜单共享同一批注缓存；e2e 覆盖每周共享缓存与每日回顾流程，浅/深/390px 目检。
