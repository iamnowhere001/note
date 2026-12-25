# M96-02 · 基本世界观：地基深读页 + 01 板块内嵌可折叠子类目 + 六讲只留正文

档位：L
何时读我：改思维工具首页的 01 基本世界观区、`#/learn/diji` 地基页、或调整 001–006 正文内容时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md)。

## 目标

1. **地基深读（创意设计）**：把 001–006 做成思维工具的「地基」——`#/learn/diji` 一页：封面主张、地基剖面（上层建筑 93 个工具 → 六块基石 → 一条第一性原理 / 四块世界设定 / 一个行动者）、六块基石折叠深度解读（三段解读 + 推翻的默认 / 容易读偏 / 怎么用 + 自检一问 + 托举的 02–09 板块 + 去读原文）、「六块地基，托起八个板块」反向映射、地基自检六问；`#/learn/diji/<001–006>` 深链定位展开。
2. **首页内嵌**：参考「学习教育」内嵌「学习 · 九讲」，在「01 基本世界观」下内嵌可折叠「基本世界观 · 地基」子类目（三组基石行 + 打开地基图入口）。
3. **正文精简**：001–006 只保留正文——删头图/正文配图（并清掉 18 张无引用 webp）、去掉「问答与留言」及其后全部解读，同步重算目录元数据与导入脚本规则。

## 视觉目标（参考 + 3 个具体点）

参考：`learn-desktop-light.png`（九讲子类目的折叠行 + 三栏章节）/ 知识库一页纸。具体点：
1. 01 板块内嵌行：折叠行只出现一次「地基 / 基本世界观 · 地基 / 说明」，展开区只在右上方保留「打开地基图 →」，不重复标题（E4）。
2. 地基页：六块基石做成「地基剖面」石板（第一性原理为重申、行动者为中性底），折叠卡标题两行（序号 + 名 + 层位 / 判词），展开后左解读右要点卡。
3. 收尾：板块托举映射按 02–09 行排列 + 浅色底「地基自检六问」面板；深色与 390px 单列不溢出。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 001–006 只留正文（去头/去图/去问答与解读）+ 元数据重算 + 导入脚本规则 | `apps/web/public/tools/sections/section-worldview.json`、`public/tools/catalog.json`、`scripts/import-tools-wiki.py` | `data.test.ts` | 无 |
| 2 | 地基数据与纯逻辑（六块基石、三组结构、托举映射、路由） | `domain/tools/foundation.ts`（+test） | vitest | 无 |
| 3 | 地基页、首页内嵌子类目、路由分发、文案、样式 | `components/tools/{FoundationAtlas,ToolsHome,ToolsHomeView}.tsx`、`views/LearnView.tsx`、`design/learnCopy.ts`、`styles/worldview.css` | typecheck、vitest、截图 | 1、2 |
| 4 | 测试、截图与文档收尾 | `e2e/tools.spec.ts`、`scripts/screenshot.mjs`、ADR/规格/概览/任务卡/CHANGELOG | `verify:guards`、E2E、`verify` | 3 |

## 验收标准（可测）

- [x] 001–006 的 Markdown 不含 `![`、`问答与留言`、`核心洞见`、`金句提炼`、`dedao.cn`，正文 4000–5200 字；`catalog.json` 与 `section-worldview.json` 的 chars/minutes/keywords/profile 一致；18 张无引用 webp 已删。
- [x] 首页 01 基本世界观下出现可折叠「基本世界观 · 地基」子类目：默认展开 6 行基石（含 `#/learn/diji/001` 链），收起后 0 行，再展开恢复；「学习 · 九讲」子类目 3 组 9 讲不回归。
- [x] `#/learn/diji` 显示标题、6 块基石石板、默认 0 个展开体；点第一块石板展开 3 段解读、3 条要点、自检一问（含「目标函数」）、4 个托举板块；托举映射 8 行、自检六问 6 项；点映射 chip 展开对应基石。
- [x] `#/learn/diji/006` 直链默认展开「内核」；「去读原文」进入 `#/learn/006`，阅读页无配图且无「问答与留言 / 核心洞见」，返回回思维工具首页。
- [x] 思维工具首页、阅读页、地基页与九讲地图 axe 无 serious / critical（浅色与深色）。
- [x] `pnpm check`、`verify:guards`、`verify:budget`、`e2e/tools.spec.ts` 通过；截图 desktop-light / desktop-dark / mobile-light 目检无溢出与重复文案。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/tools src/design/copy.test.ts` → 4 文件 / 35 测试通过（`foundation.test.ts` 5、`data.test.ts` 6、`tools.test.ts` 6、`copy.test.ts` 18）；`pnpm check` → 12 tasks 成功。
- 形状与预算：`pnpm verify:guards` → 1329 文件 / 290 文档通过；`pnpm --filter @note/web build` 通过；`pnpm verify:budget` → JS 211.7 KB / 240 KB、CSS 15.1 KB / 30 KB OK。
- E2E：`pnpm test:e2e e2e/tools.spec.ts` → 5 passed（含地基页 1 例与浅/深色 axe）。
- 截图：`pnpm screenshot learn diji --out .screenshots/m96-02` → 6 张（learn/diji × desktop-light / desktop-dark / mobile-light）；目检：内嵌行无重复标题、地基页六石板与折叠卡无溢出、深色与 390px 正常。
- 质量门：`pnpm verify` 与 `pnpm verify:docs-facts` 通过。

## 风险

地基深度解读是编者（AI）基于 001–006 原文的再创作，不是课程原文；`#/learn/diji/<id>` 依赖 `parseFoundationRoute` 白名单（非法 id 回落全部收起）；地基子类目折叠状态仅会话内（与九讲一致，不存本机）。正文裁剪后 001–006 的 `keywords` 为人工校准，重新导入时沿用脚本内 `WORLDVIEW_KEYWORDS`。

## 实际改动与偏差

实际改动：新增 domain/tools/foundation.ts、components/tools/FoundationAtlas.tsx、styles/worldview.css；ToolsHome/LearnView 接入 01 板块内嵌子类目与 #/learn/diji 路由；001–006 裁剪为纯正文并重算目录元数据，导入脚本内置裁剪规则。
验收：pnpm verify 全绿（guards/docs-facts/check/build/budget）；tools E2E 5 passed；截图 6 张已目检。
偏差：未提交 git；verify:full 未跑（仅跑 tools.spec.ts）；地基解读是基于原文的再创作。
