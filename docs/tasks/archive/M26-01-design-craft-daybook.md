# M26-01 · 视觉升维：「日帖」手账版式与纸感细节（极致设计优化）

何时读我：改动日分组版式（日历撕页日签）、顶栏日期报头、卡片/输入台纸感与侧栏排版时。上游：[视觉系统](../../design/visual-system.md)。

## 目标
在既有「纸 · 墨 · 金」视觉系统与 11 个不变量色值不变的前提下，把首页从「卡片流」升维成一本装订好的手账：

1. **日签（签名元素）**：日期分组头改为「日历撕页」——月栏 + 衬线大号日数字 + 今天 / 昨天 / 周几 + N 则 + 渐变发丝线。
2. **顶栏日期报头**：衬线墨色「12月21日」+ 细竖线 + 疏排「周一」，替代原来一行灰色小字。
3. **卡片纸片化**：圆角 18→14、纸面渐变、元信息更轻更小；标签胶囊更利落。
4. **侧栏与输入台**：品牌 25px、统计数字 30px、热力格微调；输入台圆角与聚焦细节收敛。
5. **文档与截图**：visual-system 更新、`.screenshots/latest` 重拍、e2e 视觉基线更新。

## 非目标
不改 11 个不变量色值；不改文案语义与结构；不改协议 / 数据模型；不新增依赖；首屏 CSS ≤ 15KB、JS ≤ 200KB；不加成功类 Toast。

## 验收标准（可测）
- [x] `DayGroup.folio`（月 / 日 / 标题 / 跨年）+ `dayFolioOf` 纯函数与单测；`dayFolioCount` 文案单测
- [x] MemoList 日签头：日历撕页芯片 + 今天 / 昨天 / 周几 + N 则 + 渐变线；吸顶与移动端不遮挡
- [x] TopBar 日期报头；标签页面包屑不受影响
- [x] cards / composer / sidebar 细节调整完成
- [x] 浅 / 深 / 390 截图核对；`pnpm verify` 全绿（预算内）

## 实际改动与偏差



- **日签**：`domain/notes/view.ts` 新增 `DayFolio` 与 `dayFolioOf(ts, now)`（今天 / 昨天 / 周几 + 月日 + 跨年补年份），`DayGroup.folio` 设为**可选**（按年分组的「那年今日」无 folio，MemoList 回退 `.day-head-plain`，不动 OnThisDay 数据形状）；`copyTemplates.dayFolioCount(n)` → `N 则`；`MemoList` 渲染芯片 + 标题 + 计数，完整日期仍以 `sr-only` 与 `aria-label` 保留。
- **报头**：`TopBar.todayLabel` 返回 `{ date, weekday }`，首页顶栏改为 `.masthead-date | .masthead-rule | .masthead-week`；标签页面包屑未动。
- **样式**：`foundation.css`（日签 / 页头金色眉标 `.page-head::before` / 品牌 25px / 页题 28px）；`cards.css`（卡片 14px 圆角 + 纸面渐变 + 内边距 17/22/18 + 元信息 10.5px/.1em + 标签胶囊 22px/6px）；`composer.css`（18px 圆角 + 顶部 40×2px 金签 `::before`）；`rich.css`（空态占位 15.5px 衬线）；`sidebar.css`（`.masthead*`、`.side-rule`）。11 个不变量色值与 `tokens.ts` 未改，无新依赖。
- **侧栏**：品牌行下加 `.side-rule` 渐变发丝线；统计数字 27→30px、标签 10px 疏排。
- **截图与基线**：`.screenshots/latest` 27 张全量重拍；`e2e/visual.spec.ts-snapshots` 3 张首页快照更新（设置 2 张未变）；e2e 全套 47 passed / 2 skipped，320px 用例首跑出现 43.99997px 子像素抖动（重跑通过，与本卡无关）。
- **偏差**：`scripts/screenshot.mjs` 场景稳定等待 350→650ms（懒加载视图 `view-in` 260ms 播完再定格，避免统计/每周截到半透明中间帧；未改任何阈值/守卫）；`docs/tasks/README.md` 顺手补登此前遗漏的 M24-01 行（修复既有 `ORPHAN_DOC` 红线，与本卡无关）。
- **实测**：首屏 CSS 14.1KB / JS 169.4KB（预算 15 / 200KB）；`pnpm verify` 全绿；`pnpm verify:ux` 对比度与文案守卫通过（新增金色月栏 / 淡墨文字对比度：浅 4.73·4.81 / 深 7.54·6.82）。
视觉升维「日帖」：日历撕页日签、顶栏日期报头、14px 纸片卡与纸面渐变、输入台金签与衬线占位、侧栏发丝线与 30px 统计、页头金色眉标；首屏 CSS 14.1KB / JS 169.4KB
