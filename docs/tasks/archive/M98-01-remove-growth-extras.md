# M98-01 · 思维工具：移除成长战略 2 篇「延伸」与 extras 机制

档位：M
何时读我：删改思维工具附加文档（`extras`）或「延伸」标签时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md)；依赖：M96-07、M97-01。

## 目标

把 02 成长战略下的两篇附加文档「万维钢：5个思维工具，加速自我成长」与「工程化设计手册」从思维工具彻底移除：目录与板块 JSON 不再带 `extras`，代码去掉附加文档（extra）加载、渲染与「延伸」标签，导入脚本跳过这两篇且不再生成 extras；9 板块 99 讲、卷首尾声、22 篇延伸阅读与板块深读不变。

## 非目标

不改 99 讲正文、卷首尾声、`related.json`、地基 / 深读 / 九讲子类目与阅读页版式；不改协议、存储与 Worker。

## 验收标准（可测）

- [x] `catalog.json` 与 9 个 section JSON 不再含 `extras` 字段，`section-growth.json` 不含两篇附加文档正文；`data.test.ts` 守卫通过。
- [x] 类型 / 加载 / 首页 / `toolKicker` 去掉 extra 路径与「延伸」文案；`tools.test.ts` 更新守卫且无 `e-*` 附加条目断言。
- [x] 导入脚本把两篇标题并入 `SKIP_TITLES` 并停止产出 extras，重导不会带回。
- [x] `pnpm check`、`pnpm verify` 通过；`pnpm screenshot learn` 展开成长战略后截图确认 15 行讲次后不再出现「延伸」行。
- [x] ADR-0056 增补第 14 条；`pnpm close-card` 归档并写 CHANGELOG。

## 涉及文件（预期）

`apps/web/public/tools/{catalog.json,sections/section-growth.json}`、`apps/web/src/domain/tools/{types,tools,load,tools.test,data.test}.ts`、`apps/web/src/components/tools/{ToolsHome,ToolsSubcats}.tsx`、`apps/web/src/design/learnCopy.ts`、`apps/web/src/styles/tools.css`、`scripts/import-tools-wiki.py`、`docs/adr/0056-thinking-tools-library.md`、本表。

## 规模 / 风险

约 12 文件 / 净删为主；低风险：只删静态附加文档与对应死路径，纯删除型改动，不改 99 讲与延伸阅读。

## 实际改动与偏差

移除成长战略两篇附加文档（万维钢 / 工程化设计手册）及 extras 数据、类型、加载、渲染与「延伸」标签路径，导入脚本改为跳过两篇；99 讲、卷首尾声、延伸阅读与深读不变；check、verify、tools/learn E2E 与展开截图均通过。
