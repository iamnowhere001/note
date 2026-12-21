# M29-01 · 「全部笔记」改名与分类筛选（参考图一）

何时读我：改侧栏「全部笔记」入口、分类筛选（无标签 / 有图片 / 有链接）与首页筛选条/空态时。上游：`docs/tasks/M15-01-heatmap-date-filter.md`、`docs/tasks/M1-09-sidebar-top-flomo.md`。

## 目标
1. 侧栏与相关导航文案「全部卡片」改为「全部笔记」（含日期筛选空态「回到全部笔记」）。
2. 在「全部笔记」下新增可收起/展开的分类筛选子项：**无标签 / 有图片 / 有链接**（参考图一的「全部笔记 ▾」分组）；当前应用不支持视频与语音附件，不放假入口。
3. 选中分类进入 `#/category/<key>`：主列按分类过滤并显示分类筛选条（分类名 + 条数 + 清除筛选），顶栏面包屑显示分类；无结果给出空态与「回到全部笔记」。
4. 分类筛选与热力日期筛选互斥；清除筛选或点「全部笔记」/主页图标回到全部笔记。

## 非目标
不改协议 / 数据模型（分类全部由正文标签、attachmentIds、URL 文本派生）；不新增依赖；不改标签树与搜索语法；不改视频/语音（产品无此类附件）。

## 验收标准（可测）
- [x] `domain/notes/categoryFilter.ts` 纯函数与单测：无标签、有图片、有链接、排除回收站、null 原样返回、键校验
- [x] `router.ts` 新增 `#/category/<key>` 与 `categoryHash`，非法键回落全部；router 单测
- [x] `Sidebar`：全部笔记 + 展开/收起按钮（aria-expanded / aria-controls / 展开收起文案）+ 三个分类子项与激活态
- [x] `CategoryFilterBar` + `HomeView` 抽取：筛选条、空态、面包屑、清除筛选；App.tsx ≤ 600 行
- [x] 文案全部走 `design/categoryCopy.ts` / `copy.ts` / `copyTemplates.ts`，copy 单测覆盖
- [x] `e2e/category-filter.spec.ts` 浏览器实测分类筛选、空态、清除与收起展开
- [x] `pnpm verify` 全绿（守卫 / 类型 / 单测 / 构建 / 预算）

## 涉及文件（预期）
- `apps/web/src/domain/notes/categoryFilter.ts`（+ test）、`app/router.ts`（+ test）
- `apps/web/src/design/categoryCopy.ts`、`design/copy.ts`、`design/copyTemplates.ts`、`design/copy.test.ts`
- `apps/web/src/components/Sidebar.tsx`、`components/CategoryFilterBar.tsx`、`views/HomeView.tsx`、`App.tsx`
- `e2e/category-filter.spec.ts`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：`copy.ts` 与 `App.tsx` 贴近 600 行红线（分类文案拆模块、首页块抽到 HomeView）；首屏 CSS 预算 14.7KB / 15KB（复用现有样式类，不新增 CSS）。

## 实际改动与偏差

侧栏与导航「全部卡片」改为「全部笔记」，新增可收起/展开的「无标签 / 有图片 / 有链接」分类筛选子项、#/category/<key> 路由、分类筛选条、面包屑与空态；分类由正文标签、attachmentIds 与 URL 文本派生，因应用无视频/语音附件不设假入口。新增 categoryFilter 纯函数与单测、categoryCopy 文案（守住 copy.ts 600 行红线）并把首页块抽到 HomeView（App.tsx 579 行）；首屏 CSS 14.7KB / JS 174.7KB 在预算内，pnpm verify 全绿，e2e 分类筛选与 axe 无障碍通过。
