# M142-01 · 阅读页回接与思维工具全链路打磨

档位：M
何时读我：实现/评审思维工具阅读页来源回接、路由收口与全链路 E2E 时。上游：`docs/design/thinking-tools-atlas-optimization.md`；依赖：M140-01、M140-02、M141-01。

## 目标

把思维工具五类页面串成闭环：首页三栏叙事带（卷首 / 九板块总图 / 尾声）、九板块总图、板块脉络（含 01）、卷首/尾声拆解、讲次阅读页；阅读页页头显示板块脉络位置并可回接，返回按钮按来路显示「回到思维工具 / 返回九板块总图 / 返回板块脉络 / 返回卷首拆解 / 返回尾声拆解」并回到原滚动位置；同步更新全链路 E2E 与文档索引，收敛首屏体积。

## 非目标

不改讲次正文内容、不动协议/同步/本地数据库、不新增依赖。

## 视觉目标

- 参考：`docs/design/mockups/thinking-tools/` 四屏效果图（01 首页 / 02 总图 / 03 板块脉络 / 04 发卷首）。
- 要点：① 首页三栏带中区为九格总图入口、两侧书挡卡（主按钮看拆解、小链接读原文）；② 阅读页页头脉络位置为单行面包屑，点板块名回 `#/learn/deep/<sec>/<id>`，书挡显示「看拆解 →」；③ 新样式统一纸墨金令牌，移动端无横向溢出。

## 验收标准（可测）

- [x] 首页三栏带 `.tools-band-bookend`×2、`.tools-band-cell`×9、`.tools-band-open` 进入总图；全读完时 `.tools-band-bookend.is-read`×2、续读文案切「从头再读」
- [x] 路由收口：`#/learn` → `#/learn/atlas[/preface|/epilogue[/chapter]]` → `#/learn/deep/<section>[/<tool>]` → `#/learn/<id>` 全链路可达；旧 `#/learn/diji/006` 兼容到 `#/learn/deep/worldview/006`
- [x] 阅读页普通讲次 `.tools-reader-pathbar` 显示板块 + 层 + 第几讲，点 `.tools-reader-path-link` 回所属板块脉络并定位当前讲；从首页/总图/脉络/拆解进入的返回文案与返回目标各自正确
- [x] 延伸阅读、上一讲/下一讲、桥接写笔记（`#思维工具/<板块>`）、标记已读、返回首页恢复滚动位置不回退
- [x] 新样式 `atlas-home.css` 等全部使用 tokens、无 `!important`、零散 px 仅 1px/2px；首屏 JS gzip ≤ 240KB（思维工具文案拆到 `learnAtlasCopy.ts` 随 LearnView 按需加载）
- [x] `pnpm check`、`pnpm verify`、`pnpm test:e2e e2e/tools.spec.ts`（含 axe 浅/深）全部通过；文档索引登记方案与原型

## 验收证据

- `pnpm test:e2e e2e/tools.spec.ts`：11 passed（首页三栏/展开/搜索/全读完、阅读页回接/进度/标记已读/返回滚动恢复、桥接写笔记、延伸阅读、总图、01 与 02–09 板块脉络/接线/深链、卷首尾声拆解、移动端、axe 浅/深 0 serious/critical）。
- `pnpm check`：14 tasks successful，oxlint 0 warnings / 0 errors（1075 files）。
- `pnpm verify`：VERIFY_OK（guards / 单测 / 构建 / 预算 / 文档事实全通过）；首屏预算 JS 238.9 KB / 240.0 KB、CSS 16.0 KB / 30.0 KB。
- `pnpm verify:guards`：GUARDS_OK（1181 文件 / 359 文档）。
- 截图：`.screenshots/atlas-check/01-home-light.png`、`02-atlas-light.png`、`04-preface.png`、`05-epilogue.png`、`06-home-mobile.png`、`10-atlas-dark.png`、`11-section-dark.png`、`12-preface-dark.png`；自评通过（纸墨金一致、无溢出、焦点态/按钮文案克制）。
- `pnpm verify:full`：verify ✓；全量 E2E 252 passed / 2 failed —— `e2e/learn.spec.ts` 旧首页板块数 11 改为 9 后通过；`e2e/menu-submenus.spec.ts` 窄屏子菜单开关失败属既有无关用例，未改其代码。
- 文档：`docs/README.md` 已登记 `docs/design/thinking-tools-atlas-optimization.md`；`docs/design/mockups/thinking-tools/` 四张效果图与 HTML 原型随方案保留。

## 涉及文件（预期）

`apps/web/src/components/tools/{ToolPage,ToolReaderRoute,ToolsHome,ToolsHomeView,ToolsHomeIntro,ToolsSubcats,ToolsSectionCard}.tsx`、`views/LearnView.tsx`、`design/{learnCopy,learnAtlasCopy,copy}.ts`、`styles/atlas-home.css`、`e2e/tools.spec.ts`、`docs/README.md`、`docs/design/thinking-tools-atlas-optimization.md`、`docs/design/mockups/thinking-tools/*`。

## 规模 / 风险

约 20 文件 / 700 行；风险：阅读页来源回链与模块级状态、路由优先级（总图/书挡/脉络/讲次）、首屏预算紧张（本次通过文案按需分包回收 2 KB gzip）。

## 实际改动与偏差



- 阅读页新增 `toolOrigin` 记录来路与返回文案，`lastAtlasSection` 让总图返回时保留上次选中；思维工具文案改由 `learnAtlasCopy.ts` 的 `ATLAS_COPY` 按需提供，首屏 JS 从 240.9 KB 降到 238.9 KB；6 张卡顺延编号 M139-01…M142-01（M138-01 为并存的认知地图任务占用）。
- 阅读页新增 toolOrigin 记录来路与返回文案，lastAtlasSection 让总图返回时保留上次选中；思维工具文案改由 learnAtlasCopy.ts 的 ATLAS_COPY 按需提供，首屏 JS 从 240.9 KB 降到 238.9 KB；6 张卡顺延编号 M139-01…M142-01（M138-01 为并存的认知地图任务占用）。
