# M139-02 · 01 基本世界观并入脉络与九板块双向关系数据

档位：M
何时读我：实现/评审板块脉络数据结构、01 并入与九板块托举/互接/书挡关联时。上游：`docs/design/thinking-tools-atlas-optimization.md`。

## 目标

把 01 基本世界观从独立的「地基」模型并入统一的板块脉络数据（由 `foundation.ts` 派生，保留 6 基石隐喻）；为九个板块建立对称的托举、互接与书挡关联数据，并把旧 `#/learn/diji[/001–006]` 收敛到 `#/learn/deep/worldview[/006]`。

## 非目标

不修改静态内容目录与讲次正文、不改同步/协议/存储、不新增依赖。

## 验收标准（可测）

- [x] `allAtlasSections()` 返回 9 个板块（01–09）；`WORLDVIEW_ATLAS` sectionId=`worldview`、ordinal=`01`、3 组含 handoff、6 讲含 `overturns`、questions 001–006
- [x] 02–09 数据文件不再含 `grounds/bridges`，每层含 handoff；`SECTION_RELATION_PAIRS` 16 对，每对含 `aToB/bToA`，不含误加的 `decision-society`
- [x] `sectionsSupportedByFoundation()` 返回 8 个板块 / 24 条托举，`foundationSupportOf`、`supportersOfStone`、`sectionConnections`、`bookendLinksOf` 查询结果与板块数一致
- [x] `parseSectionAtlasRoute` 兼容 `diji`、`diji/006` 并解析到 `worldview[/006]`；`foundationHash` 输出 canonical `#/learn/deep/worldview[/focus]`
- [x] 领域与文案单测全绿：`pnpm --filter @note/web exec vitest run src/domain/tools src/design`

## 验收证据

- `pnpm --filter @note/web exec vitest run src/domain/tools src/design`：23 文件 / 123 用例通过，覆盖 `atlasGraph.test.ts`、`sectionAtlas.test.ts`、`foundation.test.ts`。
- `atlasGraph.test.ts`：9 板块、99 工具、6 基石、24 托举、16 对互接与 `ATLAS_GRAPH_STATS` 一致；01 托举八板块。
- `e2e/tools.spec.ts` ›「01 基本世界观并入脉络…」：`#/learn/diji/006` 解析并定位 `#sa-card-006`，接线区 `.sa-wire-section`×8、`.sa-wire-stone`×24、`.sa-wire-bookend`×2。
- `pnpm check`：14 tasks successful，oxlint 0 warnings / 0 errors。

## 涉及文件（预期）

`apps/web/src/domain/tools/atlas/{growth,decision,learning,money,society,leader,evolution,meta,worldview,relations}.ts`、`domain/tools/{atlasGraph,sectionAtlas,foundation,atlasRoutes}.ts` 及对应 `*.test.ts`。

## 规模 / 风险

约 18 文件 / 500 行；风险：01 的派生模型与 02–09 数据结构统一、旧路由兼容与已读工具 ID 映射。

## 实际改动与偏差



- 新增 `relations.ts`（16 对互接）与 `worldview.ts`（由 foundation 派生），旧 `FoundationAtlas` 保留但不再被路由引用；旧 `diji` 地址由路由兼容。
- 新增 relations.ts（16 对互接）与 worldview.ts（由 foundation 派生），旧 FoundationAtlas 保留但不再被路由引用；旧 diji 地址由路由兼容。
