# M74-01 · 文档树上下拖动排序（触摸长按 + 任意排序模式）

何时读我：改文档树拖拽/排序交互（`DocsTree`、`useTreePointerDrag`、`kbView`/`treeActions` 排序写入）时。上游：M68-01（文档树与排序偏好）、ADR-0050。

## 背景

移动端/触屏下原生 HTML5 拖拽不触发，文档树无法上下拖动排序；切到标题/最近更新/创建时间排序时 `draggable` 直接关闭，拖拽毫无反馈；桌面端只能擦到行高 28% 以内的边缘才重排，中部会落成子文档。

## 目标

1. 触屏（`pointerType !== 'mouse'`）长按行拾起，上下拖动按落点前/后重排同级文档，支持拖到滚动区边缘自动滚动；轻点与滑动滚动不受影响。
2. 任意排序模式下都可拖动：落下时先把当前显示顺序固化为 `sortOrder`，再落点并切回「手动」排序。
3. 桌面鼠标仍走原有原生 HTML5 拖拽（before/after/inside、悬停 500ms 展开、6s 撤销不变）。

## 非目标

不改协议/schema/同步；不新增依赖；不改文案；不动桌面端 HTML5 拖拽的 inside 语义与既有 E2E 断言。

## 验收标准（可测）

- [x] `displayedOrderPatches` 纯函数 + 单测：非手动模式输出逐层显示顺序的 `sortOrder` 补丁，手动模式返回空
- [x] `applyOrderPatches` 写入 + 单测：只写有差异的 `sortOrder`，不改 `parentId`，走 `putDoc + pending`
- [x] `useTreePointerDrag`：长按 280ms 拾起、位移 >8px 取消、触屏落点按行中线上/下取 before/after、`touchmove` 阻止滚动、拖动后抑制 click
- [x] `DocsTree` 触屏落点复用 `canMoveDoc` 校验；拖动后行高亮 `is-dragging` 与落点线可见
- [x] 非手动排序拖拽后自动切到「手动」且视图顺序与落点一致
- [x] E2E：触摸长按拖动重排 + 既有 `docs-tree.spec.ts` 通过；`pnpm check`、`pnpm verify` 全绿

## 涉及文件（预期）

`apps/web/src/domain/docs/{kbView,treeActions}.ts(+test)`、`apps/web/src/hooks/useDocsActions.ts`、`apps/web/src/components/docs/{DocsTree.tsx,useTreePointerDrag.ts,DocsRail.tsx,docsTreeMemo.ts}`、`apps/web/src/styles/docs.css`、`e2e/docs-tree.spec.ts`。

## 实际改动与偏差

新增触屏长按拖动排序（useTreePointerDrag：长按 280ms 拾起、中线分前/后、边缘自动滚动、touchmove 阻止滚动并抑制误点击）；任意排序模式下拖动先以 displayedOrderPatches 固化显示顺序再落点，并切回手动排序持久化；桌面鼠标原生拖拽与既有语义不变。
