# M96-06 · 思维工具：移除《思考的框架》附录

档位：M
何时读我：删改思维工具附录相关内容时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md)；依赖：M96-01..05。

## 目标

把思维工具里《思考的框架》附录整块移出产品：首页不再出现「延伸 · 思考的框架」目录组，目录数据不再带 `appendix`，阅读页与纯逻辑不再支持 `appendix` 类型，静态内容（`section-appendix.json` 与仅被附录引用的 6 张 webp）一并删除；导入脚本不再导入附录；测试与文档同步到「9 板块 99 讲 + 卷首尾声 + 延伸阅读」。

## 非目标

不改 9 个板块、卷首、尾声、延伸阅读与九讲/地基/深读子类目；不改协议、存储与 Worker；旧 `#/learn/a-*` 链接沿用现有「没有找到这一篇」兜底，不做迁移。

## 验收标准（可测）

- [x] `catalog.json` 无 `appendix` 字段；`section-appendix.json` 与仅被附录引用的 6 张 webp 已删除，`data.test.ts` 孤儿图片守卫通过。
- [x] `domain/tools/types.ts` / `tools.ts` 不再出现 `appendix` 类型、函数与合计；`tools.test.ts` 覆盖讲次 / 加餐 / 卷首 / 卷尾 / 延伸 / 未知与合计。
- [x] 首页目录组 11 个、分组头 9 个，无「思考的框架」行；`toolsStatsInfo` 不再提附录。
- [x] `pnpm check`、`pnpm verify` 全绿；`e2e/tools.spec.ts` 与 `e2e/learn.spec.ts` 相关断言通过。

## 涉及文件（预期）

`apps/web/public/tools/catalog.json`、`sections/section-appendix.json`、`img/*`（6 张）、`apps/web/src/domain/tools/{types,tools,load}.ts` 与测试、`apps/web/src/components/tools/ToolsHome.tsx`、`apps/web/src/styles/tools.css`、`apps/web/src/design/{learnCopy,copy.test}.ts`、`apps/web/src/views/LearnView.tsx`、`e2e/{tools,learn}.spec.ts`、`scripts/import-tools-wiki.py`、ADR-0056、规格 §1.1/§2/§3.13、架构概览、`CHANGELOG.md`、本表。

## 规模 / 风险

约 15 文件；低风险：删除型改动，旧 `a-*` 深链落到既有未找到页。

## 实际改动与偏差

删除 catalog.appendix / section-appendix.json / 仅附录引用的 6 张 webp（余 42 张），首页目录组 12→11、分组头 10→9；domain/tools 去掉 appendix 类型与分支、导入脚本不再导入附录、learnCopy 与首页/样式同步；单测 + tools/learn E2E + pnpm verify 全绿；未新增 CHANGELOG 条目（已把 M96-01 未发布条目里的附录表述删去）；未提交 git
