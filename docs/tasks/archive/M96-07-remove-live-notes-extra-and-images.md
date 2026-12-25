# M96-07 · 思维工具：移除直播笔记延伸与全部配图 + 分批提交

档位：M
何时读我：删改思维工具附加文档或配图时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md)；依赖：M96-01..06。

## 目标

删除 01 基本世界观下的「延伸 · 基本世界观模块答疑直播笔记」加餐；把「思维工具」剩余 42 张配图（`public/tools/img/*.webp`）与 `related.json` 里的全部图片 Markdown 一并清掉，回收仅服务工具配图的 `tools/img` 本地图片放行；随后把工作区里尚未提交的 M96 改动按模块分批提交。

## 非目标

不改 9 板块 99 讲正文、卷首尾声、2 篇成长战略附加文档与延伸阅读文字；不改协议、存储与 Worker；不重算正文字数 / 分钟（图片 Markdown 本就不计入 `strip_md_for_text`）。

## 验收标准（可测）

- [x] `catalog.json` 与 `section-worldview.json` 的 `extras` 为空；全站附加文档只剩「万维钢：5个思维工具」「工程化设计手册」。
- [x] `public/tools/img` 不存在，`related.json` 22 篇与全部 section JSON 不含 `![` / `tools/img/`；`data.test.ts` 守卫通过。
- [x] `classifyImage` 不再放行 `tools/img`，`DocImage` 去掉 `LocalImage`；`markdown.test.ts` 恢复 HEAD 断言。
- [x] `pnpm check`、`pnpm verify` 与 `e2e/tools.spec.ts`、`e2e/learn.spec.ts` 通过；未提交改动按批次提交且通过 commit-msg 守卫。

## 涉及文件（预期）

`apps/web/public/tools/{catalog.json,related.json,sections/section-worldview.json}`、`apps/web/public/tools/img/`（删除）、`apps/web/src/domain/tools/data.test.ts`、`apps/web/src/components/docs/DocImage.tsx`、`apps/web/src/domain/docs/markdown*.ts`、`apps/web/vite.config.ts`、`scripts/import-tools-wiki.py`、ADR-0056、规格 §3.13、架构概览、本表。

## 规模 / 风险

约 10 文件 + 42 张 webp 删除；低风险：删除型改动，导入脚本同步跳过，重导不会带回。

## 实际改动与偏差

删除 worldview 的「基本世界观模块答疑直播笔记」加餐（extras 清空，附加文档余 2 篇）；清掉 related.json 全部配图 Markdown 与 public/tools/img 42 张 webp，回收 classifyImage/DocImage 的 tools/img 本地放行，导入脚本跳过图片与直播笔记；data.test 改守卫无 ![ / 无 img 目录；check、verify、tools+learn E2E 全绿；未新增 CHANGELOG（沿用未发布条目）
