# M12-02 · 全应用体验一致性精修

> 何时读我：实现/验收此卡时。上游：`docs/design/visual-system.md`、`docs/product/invariants.md`；依赖：M12-01、M9-02。

## 目标

不改协议与数据模型，在不新增依赖、不放宽守卫的前提下，消除各视图之间可见的不协调：路由切换保留旧滚动位置、子页面返回与页头操作各自为政、每张卡片重复的文字页脚、输入台空字数与移动端留白、随机漫步下拉样式缺失、设置弹窗移动端关闭入口随内容滚走、触屏侧栏目标偏小。

## 非目标

不改同步/协议/数据库与搜索算法；不新增运行时依赖；不改 11 个不变量色值；不做大改版或新增功能入口；不删除或放宽现有测试与预算阈值。

## 验收标准（可测）

- [x] 从首页滚到底后切到统计/标签等视图，页面回到顶部；从 `#/note/:id` 定位卡片仍居中高亮；打开/关闭设置不改变原视图滚动位置。
- [x] 每日回顾的操作移到页头；时间胶囊/那年今日的返回入口与其他子页面一致（页头右侧文字按钮）。
- [x] 卡片不再每张重复「想起另一张」文字页脚，改为卡片头部星标图标按钮（可展开/收起联想列表，`aria-label` 仍为「想起另一张」），移动端与「…」同样常显。
- [x] 输入台空态不显示 `0` 字数；移动端内边距收紧；搜索占位在 390px 不截断，空态提示文字不出现孤字换行，结果支持 ↑↓ 选择与 Enter 打开。
- [x] 设置弹窗在 390px 滚动后标题与关闭按钮保持可见；分类条隐藏滚动条并自动把当前分类滚入视野；分类与关闭按钮触屏 ≥44px。
- [x] 随机漫步的范围下拉恢复自绘箭头与定位（select 样式不再依赖设置弹窗注入）；统计页标签分布在 390px 下进度条可用宽度明显增加。
- [x] 触屏侧栏导航、标签行与「…」按钮高度 ≥44px；空态长句使用平衡换行。
- [x] 浅/深/移动截图核对；`pnpm verify` 全绿（保留预算阈值）；`pnpm test:e2e` 通过并更新视觉基线。

## 涉及文件（预期）

`apps/web/src/App.tsx`、`components/{Sidebar,MemoCard,Composer,SearchOverlay,SettingsRail,ReviewPrefsPanel}.tsx`、`views/{ReviewView,CapsulesView,OnThisDayView,RandomView,StatsView,HistoryDialog}.tsx`、`styles/{foundation,sidebar,composer,cards,overlays,views,settings,touch}.css`、`design/{copy,settingsCopy}.ts`、文档与任务索引。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算余量有限（13.2/15KB）、视觉快照需重生成、`MemoCard` 头部新增图标按钮需避免与「…」菜单测试选择器冲突。

## 实际改动与偏差

视图切换滚动复位、子页头操作统一、卡片联想收进头部星标、输入台/搜索/设置移动端与触屏目标精修；随机漫步下拉样式全局化、统计标签分布响应式。
偏差：App.tsx 为守住 600 行红线抽出 useAppChrome/useNoteHistory 两个 hook；卡片联想按钮用 .memo-spark 类名避免与 .memo-more 测试选择器冲突；设置文案同步改为「在每张卡片上」。
验证：pnpm verify 全绿（CSS 13.4KB / JS 188.8KB）；e2e 27 passed（新增 cohesion.spec.ts 4 例），视觉基线已更新。
后续追加：顶部输入台吸顶（ComposerDock + --topbar-h，未吸顶透明、吸顶磨砂）、卡片编辑态底栏对齐输入台（左格式工具栏、右字数/取消/方形发送键）、工具行分组竖线；新增 3 条 e2e，verify 全绿（JS 189.2KB / CSS 13.6KB），视觉基线已刷新。
