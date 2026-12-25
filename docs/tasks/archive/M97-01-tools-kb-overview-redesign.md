# M97-01 · 思维工具首页按知识库总览风格重做（三列板块卡片 + 书签续读）

档位：L
何时读我：改思维工具首页（`#/learn`）版式、板块卡片或视图切换时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md)；依赖：M96-01..07。

## 目标

把思维工具首页从「一页纸刊头 + 长目录」改成与知识库总览同款页面：直接落在画布上的衬线标题、书签式「继续阅读」、三列彩色图标板块卡片（点击原地展开讲次与子类目）、网格/列表切换、卷首/尾声紧凑条；不改阅读页、地基页、深读页、协议、存储键与 Worker。

## 非目标

不改 9 板块 99 讲正文与阅读页 / 地基页 / 深读页 / 九讲地图版式；不新增路由；不改协议、表结构、同步与静态内容资产。

## 视觉目标

- **参考图**：用户提供的「知识库」总览截图（知识库页面的风格）。
- **抄它 3 个具体点**：① 页面直接落在米色画布上，左上衬线大标题（30px），右上唯一墨色主按钮；② 书签式通栏续读：左缘 2px 金线、双行题录（金色小标签 + 粗体标题）、右侧所属板块与圆形箭头；③ 分区头（左「全部板块 9」、右网格/列表分段切换）+ 三列索引卡（彩色圆角方块图标、粗体名、两行说明、发丝线底栏的计数与进度，悬停上浮 1px）。
- **版式草图**：画布页头（标题 + 统计 ⓘ + 随机一个主按钮）→ 书签续读通栏 → 卷首/尾声紧凑条 → 「全部板块 9」+ 视图切换 → 三列板块卡片（收起为索引卡，点开原地铺满一行展示双列讲次与子类目）；列表模式退化为单张白纸的发丝分隔行。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 折叠偏好默认全收起（未设置时全收起，已设置沿用）、视图模式本机偏好；板块已读/下一讲纯逻辑 | `domain/tools/prefs.ts`、`domain/tools/tools.ts`、`domain/tools/tools.test.ts` | 单测红→绿 | — |
| 2 | 首页新增文案键与 `toolsSectionRead` 模板 | `design/learnCopy.ts`、`design/copy.test.ts` | 单测 | 1 |
| 3 | 首页重构为知识库总览结构：页头 + 书签续读 + 卷首/尾声 + 分区头/视图切换 + 板块卡片原地展开（保留原有全部行与子类目） | `components/tools/ToolsHome.tsx`、`components/tools/ToolsSectionCard.tsx` | 组件单测 + 截图 | 1、2 |
| 4 | 首页样式按知识库总览重写（令牌、无零散 px）；learn 容器放宽并回稳九讲首页宽度 | `styles/tools.css`、`App.tsx`、`styles/learn.css` | `pnpm check`、`pnpm verify:guards` | 3 |
| 5 | E2E / 截图脚本 / ADR 同步；三视口看图自评 | `e2e/tools.spec.ts`、`e2e/learn.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0056-thinking-tools-library.md` | 相关 E2E + `pnpm screenshot learn` | 4 |
| 6 | 全量质量门与收尾 | 任务卡 / CHANGELOG | `pnpm verify`、`pnpm verify:full`、`pnpm close-card` | 5 |

## 验收标准（可测）

- [x] 首页落在画布上：`.tools-overview` 流动于画布，衬线标题 + 统计 ⓘ（口径弹层仍可展开/收起）+ 唯一 `.btn-primary`「随机一个」；有未读时出现书签式 `.tools-continue` 通栏（继续阅读标签 + 下一讲标题 + 板块名 + 圆形箭头），点击进入下一讲。
- [x] 「全部板块 9」下为三列板块卡片（9 张 `.tools-group-head` + 卷首/尾声 2 个 `.tools-group-bookend` = 11 个 `.tools-group`），每卡含彩色图标、名称、两行简介、下一讲与「已读 x / n」底栏；默认全收起，点击卡片原地展开该板块讲次与子类目（地基 / 九讲 / 深读），状态写入 `note.tools.collapsed.v1` 且刷新保持。
- [x] 网格/列表切换可切换 `.tools-grid.is-grid` / `.is-list` 并写入本机视图偏好；列表模式为单张白纸的发丝分隔行，刷新保持。
- [x] 卷首/尾声以紧凑条保留入口；首页新增文案全部经 `learnCopy.ts`，无硬编码中文、无裸色值/零散 px/`!important`。
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full`（含 tools/learn E2E、axe、视觉）通过；`pnpm screenshot learn` 浅/深/移动三图自评通过。
- [x] ADR-0056 增补首页改版决策；任务卡验收证据齐全并 `pnpm close-card` 归档。

## 涉及文件（预期）

`apps/web/src/components/tools/ToolsHome.tsx`、`apps/web/src/components/tools/ToolsSectionCard.tsx`、`apps/web/src/styles/tools.css`、`apps/web/src/styles/learn.css`、`apps/web/src/App.tsx`、`apps/web/src/design/learnCopy.ts`、`apps/web/src/design/copy.test.ts`、`apps/web/src/domain/tools/{prefs,tools,tools.test}.ts`、`e2e/{tools,learn}.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0056-thinking-tools-library.md`、本表。

## 规模 / 风险

约 14 文件 / 400–500 行；中风险：整页版式与折叠默认值变化会影响既有 E2E 选择器与交互路径，需同步更新用例；阅读页 / 地基 / 深读不受影响；存储键与协议不变。

## 验收证据

1. **画布页头 + 书签续读**：`e2e/tools.spec.ts`「侧栏顺序在记录统计之后、知识库之前；知识库式首页：书签续读、卷首尾声紧凑条、三列板块卡片与原地展开」断言 `.tools-overview`、唯一 `.btn-primary`（随机一个）、`.tools-continue` 含「继续阅读 / 叙事 / 01 基本世界观」、ⓘ 弹层含「100 讲」且 Escape 收起；`pnpm screenshot learn` 三图（`.screenshots/latest/learn-{desktop-light,desktop-dark,mobile-light}.png`）目视：衬线标题、金线书签条、卷首/尾声紧凑条与知识库总览一致，深色对比正常、移动无溢出。
2. **三列卡片 + 原地展开 + 折叠持久化**：同用例断言 `.tools-group` 11、`.tools-group-head` 9、`.tools-grid.is-grid .tools-card` 9、默认 `.tools-panel` 与讲次行 0；点「学习教育」后 `.tools-panel` 1、038 讲出现、九讲 3 章 9 行；刷新保持展开，再点收起后 `note.tools.collapsed.v1` 含 `learning` 且刷新保持；点「基本世界观」后地基子类目默认展开 6 行、可折叠再展开。`tools.test.ts`「思维工具首页偏好」「思维工具板块进度」覆盖默认空偏好 / 视图偏好 / `sectionProgress`。
3. **网格/列表切换 + 持久化**：同用例点「列表视图」→ `.tools-grid.is-list` 9 行 + 行内 `.tools-card-dir` 1 个、`note.tools.view.v1`=`list` 刷新保持；点回网格写回 `grid`。展开/列表/移动单列三张自评截图（`.screenshots/check/`）目视标题不重复、窄屏在卡片下方展开、双列讲次对齐。
4. **文案与样式红线**：`pnpm verify:guards` GUARDS_OK（967 文件 / 297 文档：无硬编码中文、无裸色值、零散 px 与 `!important` 无新增）；`pnpm check` 12/12、`pnpm verify` VERIFY_OK。
5. **全量质量门**：`pnpm verify:full` VERIFY_FULL_OK（208 passed / 4 skipped，2.4m；含 tools 7 条、learn 用例、axe 无障碍含深色与展开态、视觉快照）。
6. **ADR 与收尾**：ADR-0056 增补第 13 条；本卡经 `pnpm close-card` 归档并写入 CHANGELOG。

## 实际改动与偏差



- 偏差：为恢复 `verify:guards` 全绿，顺带删掉既存超限的 `DocPage.tsx` 2 个空行（未改逻辑）；`worldview.css` 的 `.fd-stone-role` 改用 `--accent-hover` 修掉宽布局下 hover 底色叠加时的对比度 4.3（axe 报出）；去掉「学习 · 九讲」展开后与折叠行重复的标签/标题/说明（E4）。
- 窄屏（≤40em）网格卡片改为卡片下方原地展开、不把面板甩到九张卡片之后；网格桌面模式点卡片在网格下方展开整行面板（保持三列顺序与无空洞）。
- 改版额外放宽 `learn` 主容器到 1360px，并用 `.learn-home` 给九讲地图回稳 696px 内宽；阅读页 / 地基 / 深读版式不变。
首页改版为知识库总览风格（ToolsHome/ToolsSectionCard/tools.css）：书签续读、卷首尾声紧凑条、三列板块卡片原地展开、网格/列表本机偏好。learn 容器放宽到 1360px 且九讲地图维持 696px；新增 sectionProgress 与首页偏好单测，E2E/axe 全绿。
