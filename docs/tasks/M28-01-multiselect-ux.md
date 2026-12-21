# M28-01 · 多选笔记体验优化（顶部计数头 / 左勾选卡片 / 添加标签·复制·删除）

何时读我：改多选笔记交互、卡片勾选样式、批量添加标签/复制/删除时。上游：`docs/tasks/M27-01-tag-page-menu.md`、`docs/tasks/M1-07-tag-actions.md`。

## 目标
参考图一重构多选笔记模式，去掉「导出所选」，提升操作与视觉反馈：

1. **顶部选择头**：进入多选后隐藏子标签与输入台，顶部吸顶显示「已选择了 N 条笔记」+ 全选/取消全选 + 完成。
2. **卡片勾选**：圆形勾选移到时间左侧；整张卡片可点击切换选中（正文/标签区不触发跳转）；选中卡片使用品牌金晕染背景 + 金色描边 + 勾选态。
3. **底部操作栏**：浮动圆角工具条改为「添加标签 / 复制 / 删除」三个图标+文字动作（竖排图标在上），删除为危险色；**移除「导出所选」**。
4. **添加标签**：新对话框 `BatchTagDialog`，可输入新标签或点已有标签，为全部选中卡片追加标签；一次写入、一次提示并支持整批撤销；已有该标签/子标签的卡片自动跳过。
5. **复制**：把选中卡片正文去格式后按空行拼接复制到剪贴板，按钮短暂显示「已复制」，失败提示检查剪贴板权限。
6. **删除**：沿用批量移入回收站 + 整批撤销。

## 非目标
不改协议 / 数据模型；不新增依赖；不改 11 个不变量色值；保留标签页菜单的整标签导出；不实现「问 Agent」（应用暂无 AI/Agent 会话后端，避免空按钮）。

## 验收标准（可测）
- [x] `planAddTag` 纯函数与单测（跳过已带标签/子标签、非法标签名、批量追加）
- [x] `useNoteActions.onAddTagMany`：批量内容编辑 + 单条提示 + 整批撤销
- [x] `TagView`：顶部计数头（全选/完成吸顶）、底部 3 动作工具条、无「导出所选」
- [x] `MemoCard`：勾选在时间左侧，整卡点击选中，选中背景/描边样式
- [x] `BatchTagDialog`：输入/点选已有标签，校验非法标签名，回车提交
- [x] 移除多选导出路径（`onExportNotes` / `tagSelectionFileName` / `tagSelectExport`）
- [x] 浏览器实测：桌面与 390px 移动端选择、复制、批量加标签、全选、批量删除与撤销
- [x] `pnpm verify` 全绿（守卫 / 类型 / 单测 / 构建 / 预算）

## 涉及文件（预期）
- `apps/web/src/views/TagView.tsx`、`components/MemoCard.tsx`、`components/BatchTagDialog.tsx`
- `apps/web/src/hooks/useNoteActions.ts`、`hooks/useTagPage.ts`、`App.tsx`
- `apps/web/src/domain/tags/tagView.ts`（+ test）、`tagExport.ts`（+ test）
- `apps/web/src/design/copy.ts`、`copyTemplates.ts`、`components/Icon.tsx`
- `apps/web/src/styles/cards.css`、`touch.css`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算 14.7KB / 15KB 余量偏小；App.tsx 597 行贴近 600 红线。

## 实际改动与偏差

多选模式改为参考图一交互：吸顶「已选择了 N 条笔记」+ 全选/完成头，圆形勾选移到时间左侧并支持整卡点击，选中卡片用金色晕染与描边；底部浮动工具条改为「添加标签 / 复制 / 删除」，去掉「导出所选」及相关导出代码。新增批量添加标签对话框与 onAddTagMany（支持输入/点选已有标签、跳过已带标签、整批撤销）、批量复制到剪贴板。首屏 CSS 14.7KB / JS 173.8KB 在预算内；pnpm verify 全绿。
