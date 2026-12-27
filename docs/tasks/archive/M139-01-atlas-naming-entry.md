# M139-01 · 思维工具脉络命名与首页入口统一

档位：M
何时读我：实现/评审思维工具首页脉络入口与命名一致性时。上游：`docs/design/thinking-tools-atlas-optimization.md`。

## 目标

把思维工具首页、板块脉络页与板块互接里的「脉络 / 深读 / 地基」统一称为「板块脉络」；九个板块（含 01 基本世界观）在首页都有同一套「板块脉络」折叠行、层链预览与一步入口，卡片与展开面板都露出「看脉络 →」。

## 非目标

不改阅读页正文内容、不改静态目录 `public/tools`、不新增依赖或数据迁移。

## 视觉目标

- 参考：`docs/design/mockups/thinking-tools/01-home.png`、`03-section-atlas.png`。
- 要点：① 首页顶部三栏带（左卷首 / 中九板块总图 / 右尾声）留白与对齐一致，按钮只保留一个主行动；② 九张板块卡片底部常驻「看脉络 →」；③ 板块脉络折叠行是层链预览（层号 + 层名 + 讲数 + 前三讲），不再列满讲次。

## 验收标准（可测）

- [x] 九个板块首页都有 `.tools-subcat-toggle-btn`（板块脉络）与 `.tools-subcat-go`（href `#/learn/deep/<id>`），01 也一样，不再有单独地基子类目
- [x] 展开板块脉络后显示 `.sa-preview-row` 层链预览（无按钮），再收起后隐藏
- [x] 每张 `.tools-card` 有 `.tools-card-atlas`（「看脉络 →」）且 href 指向对应 `#/learn/deep/<id>`；展开面板头有 `.tools-panel-atlas`
- [x] 板块脉络页眉标、互接 chip 与引文署名使用「板块脉络」，文案单测同步通过
- [x] `pnpm check`、`e2e/tools.spec.ts` 相关用例通过

## 验收证据

- `pnpm --filter @note/web exec vitest run src/domain/tools src/design`：23 文件 / 123 用例通过（含 `copy.test.ts` 更新后的「板块脉络」期望）。
- `e2e/tools.spec.ts` ›「首页：三栏叙事带、九张板块卡、脉络入口、学习九讲内嵌与视图偏好」：`.tools-card-atlas`×9、`href="#/learn/deep/growth"`、`.tools-panel-atlas`、`#/learn/deep/worldview`、`.sa-preview-row`×3 与收起。
- `e2e/tools.spec.ts` ›「板块脉络 02–09：层链预览…」：成长战略展开 `.sa-preview-row`×4、无按钮，`.tools-subcat-go` 进入 `#/learn/deep/growth`。
- 截图自检：`.screenshots/atlas-check/01-home-light.png`、`06-home-mobile.png`（首页 1440 浅 / 390 浅）。

## 涉及文件（预期）

`apps/web/src/design/{learnCopy,learnAtlasCopy,copy,copy.test}.ts`、`components/tools/{ToolsSubcats,ToolsSectionCard,ToolsHome,ToolsHomeView}.tsx`、`domain/tools/atlas/{growth,decision,learning,money,society,leader,evolution,meta}.ts`、`styles/atlas-home.css`。

## 规模 / 风险

约 15 文件 / 280 行；风险：旧文案测试与旧首页子类目分支牵连，需同步清理 01 特判。

## 实际改动与偏差



- 命名与入口统一覆盖 9 板块；另拆出 `learnAtlasCopy.ts` 承接总图/脉络/书挡文案，`learnCopy.ts` 收敛到 300 行以过守卫。
- 命名与入口统一覆盖 9 板块；另拆出 learnAtlasCopy.ts 承接总图/脉络/书挡文案，learnCopy.ts 收敛到 300 行以过守卫。
