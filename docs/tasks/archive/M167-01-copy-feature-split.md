# M167-01 · copy 文案按 feature 命名空间重组（E4 尾巴）

档位：M
何时读我：调整 `design/copy.ts` 拆分、回顾 / 每周回顾文案归属或搜索类文案模板时。上游：[agent-governance-2027.md](../../architecture/agent-governance-2027.md) E4。

## 目标

把 `apps/web/src/design/copy.ts` 中「每日回顾 / 每周回顾」文案键抽到 `reviewCopy.ts`（`REVIEW_COPY` / `WEEKLY_COPY`），搜索 / 标签纯函数模板抽到 `searchCopy.ts`，由 `copy.ts` 汇入 `COPY` 并再导出；`COPY` 对外形状与导入路径保持不变，`copy.ts` 明显瘦身。

## 非目标

不动 `settingsCopy.ts`（仍 < 600 行）；不改任何文案值；不改调用方导入路径。

## 验收标准（可测，每条须能指向证据）

- [x] 新增 `apps/web/src/design/reviewCopy.ts`（REVIEW_COPY / WEEKLY_COPY）与 `searchCopy.ts`（搜索 / 标签模板函数）
- [x] `copy.ts` 删除已迁移键与函数、改为 import + spread + `export *`；`COPY` 键快照与文案测试全过
- [x] `pnpm --filter @note/web exec vitest run src/design/copy.test.ts` 与 `copyBoundary.test.ts` 全过
- [x] `pnpm verify` 全绿

## 涉及文件（预期）

`apps/web/src/design/copy.ts`、`apps/web/src/design/reviewCopy.ts`、`apps/web/src/design/searchCopy.ts`

## 规模 / 风险

约 3 文件 / 240 行（大部分是代码搬移）；风险：漏搬 / 重名键导致 `COPY` 类型错误，由 typecheck 与 copy 测试兜底。

## 实际改动与偏差

完成：copy.ts 拆出 reviewCopy.ts（REVIEW_COPY / WEEKLY_COPY，70 行）与 searchCopy.ts（搜索 / 标签 6 个模板函数），copy.ts 汇入 COPY 并 export *，对外形状与导入路径不变；copy.ts 583→498 行。
验证：copy.test.ts / copyBoundary.test.ts 19 例全过、web tsc 无错、pnpm verify 全绿。
