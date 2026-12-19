# M4-03 · 视觉与交互精修（「纸 · 墨 · 金」v2：克制的纸感与细节动效）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md`、体验不变量 E3/E4/E5/E8/E9；依赖：M4-02。

## 目标

在「纸 · 墨 · 金」基础上做一次全局精修：纸纹与双层光晕、统一页头与留白节奏、输入台与纸卡的手感、悬停揭示与入场动效、统计/标签/回顾/随机/回收站与搜索弹层的一致性；修掉侧栏「0.0 万字」这类细节失守，整体向 flomo 级完成度看齐。

## 非目标

不改 11 个不变量色值与对比度阈值；不改数据模型、同步、搜索、标签改写语义与路由；不新增运行时依赖；不改设置页双栏结构；不加成功类 Toast。

## 验收标准（可测）

- [x] `view.test.ts`：`sideCharStat` 不足 1 万显示 `字`（0 / 279 / 9999），≥1 万显示一位小数 `万字`（10000 → 1.0，12345 → 1.2）。
- [x] `copy.test.ts` 全绿：新增统计单位、回收站副标题、随机页文案、搜索提示并入 `COPY`，无成功类提示与技术错误码。
- [x] `tokens.test.ts` 全绿：浅/深 11 个不变量色值未改，对比度守卫通过；`guards.mjs` 无裸色值/超行数。
- [x] 侧栏：12 周热力 0 档更低对比、今天内描金环；统计不再出现 `0.0 万字`。
- [x] 卡片流：悬停上浮 + 阴影加深，`…` 按钮桌面默认隐藏、悬停/聚焦/展开时显现，触屏常显；置顶卡有极淡金色晕染；新卡片入场有轻微上移淡入。
- [x] 输入台：工具按钮改为无边框幽灵态；空态发送按钮退为安静文字；聚焦时快捷键提示变清晰；图片按钮使用线性图标。
- [x] 页头：标签/统计/回顾/随机/回收站统一 `.page-head`；标签页操作按钮降噪为文字按钮 + 图标；随机页下拉使用自绘箭头卡片。
- [x] 视图切换有 220ms 淡入上移；菜单/弹层保持 `pop-in`；`prefers-reduced-motion` 全部生效。
- [x] `pnpm verify` 全绿；首屏 CSS gzip ≤ 15KB、JS ≤ 200KB。
- [x] headless Chromium 截图核对：1440×900 浅/深首页、卡片菜单、搜索、标签页、统计页、回顾、随机、回收站、设置、390×844 移动端。

## 涉及文件（预期）

`apps/web/src/styles.css`、`components/{Icon,Sidebar,TopBar,Composer,MemoCard,MemoMenu,MemoList,SearchOverlay,TagMenu}.tsx`、`views/{TagView,StatsView,ReviewView,RandomView,TrashView}.tsx`、`App.tsx`、`view.ts`（+`view.test.ts`）、`copy.ts`、`docs/design/visual-system.md`、`CHANGELOG.md`、`docs/metrics/agent-log.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：CSS 新增超出 gzip 预算，需复用已有类并压缩写法。

## 实际改动与偏差

- 实际改了 `styles.css`（现 2583 行，仍为样式单文件）、`view.ts`/`view.test.ts`（`sideCharStat` + 2 用例）、`copy.ts`、`App.tsx`、`Icon.tsx`、`Sidebar.tsx`、`Composer.tsx`、`MemoCard.tsx`、`TopBar.tsx`、`SearchOverlay.tsx`、`TagView.tsx`、`StatsView.tsx`、`ReviewView.tsx`、`RandomView.tsx`、`TrashView.tsx`；未改 `MemoList`/`MemoMenu`/`TagMenu`。
- 偏差：走查额外修了 3 处——卡片菜单层级（`.is-menu-open`）、移动端补全浮层遮住发送按钮（`.popover` 限宽）、移动端热力默认停在最近一周且月度标签不换行；`MemoCard` 以 `is-menu-open` 类承担原计划的层级修复，未新增状态。
- 结果：`pnpm verify` 全绿；首屏 CSS 12.2KB（预算 15KB）、JS 192.9KB（预算 200KB）。