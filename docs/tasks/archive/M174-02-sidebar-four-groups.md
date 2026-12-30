# M174-02 · 侧栏一级导航收敛为四组：记录 / 回看 / 书写 / 思考（分组可折叠，先行版）

档位：M
成本自报：轮次 0 / 返工 0 / 模型 强
何时读我：改侧栏主导航结构、分组折叠或导航激活态时。上游：[ADR-0065](../../adr/0065-recall-hub-four-nav-groups.md)、[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) 提案 A；依赖：M174-01。

## 目标

把侧栏原 8 个平级入口收成四组、每组分组标题可折叠（状态存本机、默认全展开、折叠时当前页所在组留金点）：**记录**（全部笔记含分类子项 + 置顶标签 / 全部标签树 / 主题）、**回看**（先行版仍列每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计五项）、**书写**（知识库）、**思考**（思维工具）。不改任何路由与页面。

## 非目标

不删任何旧路由与深链；不新增/合并页面；不改回看五页内容（M174-03）；不改顶部统计与热力；不把搜索搬进侧栏；不改标签树内部展开逻辑。

## 视觉目标

- 参考：flomo / Linear / Notion 侧栏分组标题（小号疏排全大写眉题 + 轻箭头，整行可点，弱于条目文字）；现有 `.side-label`（`11px / 0.18em / ink-muted`）与「全部笔记」行的语言。
- 版式：组标题（高 28px，桌面）/ 条目（`.nav-item` 原样式，高 36px）/ 组间距 6px；记录组内部沿用现有分类子项缩进与标签树；折叠后只留标题行，不留空槽。
- 签名细节：折叠时当前页所在组标题保留一枚 5px 金点（不靠红点、不加粗堆叠）；展开时条目自上而下淡入 180ms，`prefers-reduced-motion` 关闭；粗指针 / 窄屏标题行与条目触控高 44px。

## 验收标准

- [x] `domain/prefs/navGroups.ts` 单测：四组默认展开、折叠读写持久化、损坏值忽略、`navGroupOf` 归属（all/tag/topic → record；五个回看路由 → recall；docs → write；learn → think；其余 → null）
- [x] 侧栏渲染四个分组标题（`aria-expanded` / `aria-controls`，可键盘展开 / 收起），记录组内含全部笔记 + 分类 + 标签树 + 主题，回看组五项、书写组知识库、思考组思维工具，顺序与 ADR-0065 一致
- [x] 折叠某组后从其他入口跳到该组页面：组保持折叠且标题显示当前页金点（`data-active` / 视觉可见）；重新展开后条目 `aria-current="page"` 仍在
- [x] `Sidebar.test.ts` 增渲染断言；相关 E2E（导航文案集合 `tools.spec.ts`、标签分类 `category-filter.spec.ts`、移动端命中区 `cohesion.spec.ts`）更新并通过
- [x] `pnpm screenshot`（home 桌面浅 / 深 + 移动）+ `pnpm ui:audit home` 摘要；`pnpm verify` 全绿

## 涉及文件（预期）

`apps/web/src/domain/prefs/navGroups.ts`（新）、`navGroups.test.ts`（新）、`apps/web/src/components/shell/SideNav.tsx`、`Sidebar.tsx`、`Sidebar.test.ts`、`apps/web/src/styles/nav-groups.css`（新）、`apps/web/src/styles.css`、`apps/web/src/design/copy.ts`、`copy.test.ts`、`docs/tasks/README.md`、`e2e/tools.spec.ts`（导航断言更新）。

## 规模 / 风险

约 8–10 文件、~250 行；风险：`sidebar.css` 为零散 px / 行数棘轮基线（1067 行），新样式单独放 `nav-groups.css`；首屏 CSS 预算增量需在 30KB 内。

## 实际改动与偏差



实际改动：新增 `domain/prefs/navGroups.ts`（四组常量、归属组、折叠偏好读写与损坏兜底）与单测 6 例；`SideNav.tsx` 重写为四组可折叠分组（`aria-expanded` / `aria-controls`、当前组金点、折叠偏好存 `note.sidebar.groups.v1`），回看组先行版仍列五个回看页；`Sidebar.tsx` 把全部笔记 + 分类子项 + 标签树 + 主题 / 回收站移入「记录」组槽位，并抽出 `SidebarTagSearch.tsx` 给 Sidebar 减行（405 → 380 行，避免触 400 行新文件上限）；新增 `styles/nav-groups.css`（零裸 px，标题 11px 疏排、金点 5px、组体淡入 180ms、粗指针 44px）并在 `styles.css` 于 sidebar.css 之后引入；`copy.ts` 增 `navGroupRecord/Recall/Write/Think`；更新 `tools.spec.ts` 导航断言（组标题 + 新顺序）。

验证：`pnpm check` 绿；`navGroups.test.ts` 6 例、`Sidebar.test.ts` 5 例（新增四组渲染 / 组内顺序 / 当前组 is-current）；E2E `tools.spec.ts` 11 例、`cohesion/category-filter/a11y/tag-sort/trash` 18 例通过；`pnpm ui:audit home` 桌面通过、移动端仅存量命中区提示；`pnpm screenshot home` 3 张与人机交互脚本核对（折叠 → 刷新保持、折叠组当前页金点、键盘 Enter 展开）；`pnpm verify` → VERIFY_OK。

偏差：分组标题初始色从 `--ink-muted` 提到 `--ink-muted-strong`（原色在 11px 下 axe 对比度不达标，与「全部标签 / 主题」小标题一致）。
侧栏四组可折叠导航落地；回看组先行版仍列五页；新增 nav-groups.css 与 SidebarTagSearch 拆分；单测 / 受影响 E2E / ui:audit / 截图 / verify 全过。
