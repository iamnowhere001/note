# M172-01 · 卡片与文档互生：doc: 回链、「摘成卡片」与「从卡片起文」

档位：L
成本自报：轮次 3 / 返工 1 / 模型 强
何时读我：修改卡片富文本引用、文档编辑器选区动作或知识库路由时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) A 项、[ADR-0064](../../adr/0064-card-doc-bridge-local-progress-stats.md)。

## 目标

让卡片与文档互相生长：卡片 / 文档正文里的 `doc:<id>` 引用渲染成可点击回链；文档选区与块菜单可把一段内容「摘成卡片」并保留文档回链；空白文档可「从卡片起文」，把已有卡片变成起文素材。

## 非目标

不批准一级导航收敛 / 回看台；不做多人协作、评论、分享；不新增运行时依赖；不改同步协议。

## 验收标准

- [x] `doc:<id>|label>` 渲染为带文档标识的引用按钮，点击进入 `#/doc/<id>`；文档删除或缺失时降级纯文本（`richText` / `RichContent` / `router` 单测）
- [x] 编辑器选区浮条与块菜单均出现「摘成卡片」；生成内容为摘录 + 空行 + 文档回链，给出已摘成卡片提示与「查看」入口
- [x] 空白文档「从卡片起文」弹层支持搜索、排除已删除卡、最多选 8 张并生成素材 Markdown；文档菜单抽到独立模块守住行数
- [x] `richText` 14 / `RichContent` 3 / `router` 11 / `docBridge` 5 / `appSplit` 2 用例通过；`pnpm verify`、`pnpm verify:full` 全绿

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 富文本协议支持 doc mention | `domain/rich/richText.ts`、`components/rich/richDom.ts` | `richText.test.ts` | 无 |
| 2 | 渲染 doc 回链与缺失降级 | `components/rich/{DocDirectory,RichContent}.tsx`、`AppScope` | `RichContent.test.ts` | 1 |
| 3 | `#/doc/<id>` 路由与文档归属反查 | `app/router.ts`、`views/DocsView.tsx` | `router.test.ts` | 2 |
| 4 | 摘成卡片 / 从卡片起文 | `domain/docs/docBridge.ts`、`CardPickDialog`、`useDocCardBridge` | `docBridge.test.ts`、选区透传 | 1、2 |
| 5 | App 行数与公共菜单收敛 | `DocPage`、`docMenuItems`、`App.tsx` | `appSplit.test.ts`、guards | 2–4 |

## 规模说明

- **为何不拆**：doc 回链、摘卡与起文共用同一个文档目录上下文与 createNote 回调，拆卡会留下半套入口；已拆出纯函数与弹层控制复杂度。
- **回滚顺序**：先撤文档菜单 / 选区「摘成卡片」与「从卡片起文」入口，再撤 `#/doc/<id>` 路由与 `DocDirectory`；已有笔记内容无需迁移。
- **每步验证**：协议 / 渲染 / 路由 / 桥接分别跑对应单测，最后跑 `pnpm verify` 与 `pnpm verify:full`；`App.tsx` 行数由 `appSplit.test.ts` 守住。

## 已知缺口

- 本次未为文档选卡弹层补独立截图场景，视觉验收以统计 / 设置截图与 E2E 行为断言为准。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/rich/richText.test.ts src/components/rich/RichContent.test.ts src/app/router.test.ts src/domain/docs/docBridge.test.ts src/app/appSplit.test.ts` → 全部通过。
- 全量：`pnpm verify` → `VERIFY_OK`；`pnpm verify:full` → E2E 279 passed / 5 skipped（详见 `M172-03` 收尾记录与 `.metrics/gate.json`）。
- 守卫：`pnpm verify:guards` → `GUARDS_OK`。

## 实际改动与偏差

实际改动：doc mention 协议/渲染/路由、文档选区与块菜单摘卡、空白文档从卡片起文（CardPickDialog ≤8 张）与 AppScope 目录上下文；App.tsx 压回 359 行。
