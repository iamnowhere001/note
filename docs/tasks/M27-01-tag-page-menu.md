# M27-01 · 标签页菜单：排序 / 笔记来源 / 多选 / 导出 / 删除（参考图一）

何时读我：改标签页面包屑菜单、标签页排序/来源偏好、多选批量导出与删除时。上游：`docs/tasks/M1-07-tag-actions.md`、`docs/tasks/M1-08-home-flomo-ux.md`。

## 目标
在标签页面包屑尾部提供「∨」菜单，补齐参考图中的完整能力：

1. **置顶 / 编辑标签/图标 / 删除**：复用 `useTagActions` 的现有对话框与副作用。
2. **排序方式**：创建时间（从新到旧 / 从旧到新）、编辑时间（从新到旧 / 从旧到新）；置顶与时间线都遵循当前排序，按对应时间戳分组；偏好按标签本地记忆。
3. **笔记来源**：全部（本标签 + 子标签）/ 仅本标签 / 子标签；替代原分段开关，偏好按标签本地记忆。
4. **多选笔记**：进入勾选模式，卡片复选框 + 底部操作栏（全选 / 导出所选 / 删除所选 / 完成）；批量删除一次移入回收站并可整批撤销。
5. **导出**：当前标签按「笔记来源」口径导出 Markdown；桌面端保存对话框 + 访达显示，Web 端下载；多选导出文件名带「选中」。
6. **交互**：桌面端子菜单浮在右侧，窄屏内联展开；方向键 / Home / End / Esc / Tab 键盘可达，点击外部或滚动关闭。

## 非目标
不改协议 / 数据模型（「笔记来源」取标签层级口径，不新增来源字段）；不改 11 个不变量色值；不新增运行时依赖；首屏预算 CSS ≤ 15KB、JS ≤ 200KB；不加成功类 Toast（导出复用既有完成提示）。

## 验收标准（可测）
- [x] `domain/tags/tagView.ts` 纯函数与单测：四种排序、置顶分离、按对应时间戳分组、三种来源筛选、偏好规范化与本地存储
- [x] `tagExport.ts` 抽取 `renderNotesMarkdown` 并单测选中导出（去重 / 排除回收站 / 文件名）
- [x] `TagPageMenu` + `TagCrumbMenu`：置顶、编辑标签/图标、排序方式、笔记来源、多选笔记、导出、删除
- [x] `TopBar` 面包屑尾部菜单入口（桌面与移动端）；`TagView` 接入排序 / 来源 / 多选 / 底部操作栏
- [x] 批量删除 `onDeleteMany`：一次提示「已移入回收站 N 张卡片」+ 整批撤销
- [x] 浏览器实测：菜单、子菜单、勾选、导出下载、批量删除撤销、偏好刷新后保持
- [x] `pnpm verify` 全绿（守卫 / 类型 / 单测 / 构建 / 预算）

## 涉及文件（预期）
- `apps/web/src/domain/tags/tagView.ts`（+ test）、`tagExport.ts`（+ test）
- `apps/web/src/design/copy.ts`、`components/Icon.tsx`、`components/TagPageMenu.tsx`、`components/TagCrumbMenu.tsx`
- `apps/web/src/components/TopBar.tsx`、`MemoList.tsx`、`MemoCard.tsx`
- `apps/web/src/hooks/useTagPage.ts`、`hooks/useNoteActions.ts`
- `apps/web/src/views/TagView.tsx`、`App.tsx`
- `apps/web/src/styles/sidebar.css`、`cards.css`、`touch.css`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算余量小（新增菜单/多选样式需 < 1KB gzip）、App.tsx 行数已贴近 600 行红线（逻辑抽到 `useTagPage`）。

## 实际改动与偏差

标签页面包屑尾部新增「∨」菜单：置顶 / 编辑标签/图标 / 排序方式（创建·编辑 四个方向，按对应时间分组）/ 笔记来源（全部 / 仅本标签 / 子标签）/ 多选笔记 / 导出 / 删除；排序与来源偏好按标签存入本地并即时生效。多选模式在卡片右上显示勾选圆点，底部操作栏支持全选、导出所选、删除所选（一次移入回收站并可整批撤销）与完成。新增 domain/tags/tagView.ts 与 tagExport.renderNotesMarkdown 及单测；逻辑抽到 useTagPage 保持 App.tsx ≤ 600 行；桌面端导出走保存对话框，Web 端直接下载；首屏 CSS 14.5KB / JS 173.0KB 在预算内，pnpm verify 全绿。
