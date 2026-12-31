# M181-01 · 回看改回侧栏「回看」组五项入口，移除回看台单入口与时间镜头条

档位：M
成本自报：轮次 0 / 返工 0 / 模型 强
何时读我：改侧栏「回看」组入口、回看五页公共壳或回看导航时。上游：[ADR-0065](../../adr/0065-recall-hub-four-nav-groups.md)（部分回退）；依赖：无。

## 目标

把回看从「回看台」单入口 + 五页共用页顶时间镜头条改回原来的五项入口形式：侧栏「回看」组下直接列出每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计（各自指向既有路由），五个回看页不再渲染页顶镜头条。保留一级导航四组（记录 / 回看 / 书写 / 思考）与分组折叠。

## 非目标

不改回看五页内部内容与路由解析；不改四组分组与折叠偏好；不改协议 / schema / 同步 / Worker；不新增依赖。

## 视觉目标

- 问题：侧栏「回看」只剩「回看台」，五个回看页顶部多出一条镜头条；改回后侧栏「回看」下展开即见五项，与其他组条目同为 `.nav-item`，页面顶部恢复各自页头。
- 版式：回看组五项纵向排列（书 / 日历 / 交叉箭头 / 地图 / 柱状图标），顺序固定；当前页仅对应项高亮。

## 验收标准

- [x] 侧栏「回看」组渲染五个 `.nav-item`：每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计，分别指向 `#/review` / `#/weekly` / `#/random` / `#/map` / `#/stats`；各回看路由只高亮对应项；四组与折叠行为保持
- [x] 五个回看页不再渲染 `.recall-lens`；`RecallLens` / `domain/recall/lens` / `recallCopy` / `styles/recall-lens.css` 已删除且无残留引用
- [x] `Sidebar.test.ts` 更新并通过；受影响 E2E（tools / map / walk / llm-annotation / llm-stop / settings-llm）改回侧栏入口并通过；`pnpm check` 与 `pnpm verify` 通过
- [x] 视觉取证：截图核对侧栏五项与页面无镜头条；`pnpm ui:audit` 桌面通过（移动仅存量命中区提示）

## 验收证据

- **单测**：`pnpm --filter @note/web exec vitest run src/components/shell/Sidebar.test.ts src/domain/prefs/navGroups.test.ts` → 2 文件 12 例全过（`Sidebar.test.ts` 6 例：组内顺序 全部笔记 → 每日回顾 → 每周回顾 → 随机漫步 → 认知地图 → 记录统计 → 知识库 → 思维工具；五个回看路由各自唯一 `aria-current="page"`、离开回看不亮；四组标题与默认展开 / 可折叠不变）。
- **类型与静态检查**：`pnpm check`（Node 26）→ 14 任务成功，oxlint 0 警告 0 错误。
- **全量门禁**：`pnpm verify` → `VERIFY_OK`（guards / tests / build / budget / docs-facts 全绿）。
- **E2E**：`pnpm test:e2e:affected` → 29 spec，119 passed / 5 skipped；1 failed 为既有无关失败 `e2e/settings-smart.spec.ts`（设置侧栏期望列表缺 M176-01 已并入设置的「回收站」，本次未改设置文件；仅 `navGroups.ts` 注释改动触发 settings 映射）。本次直接修改的 tools / map / walk / llm-annotation / llm-stop / settings-llm 用例全部通过。
- **截图**：`pnpm screenshot home review weekly map stats --out .screenshots/m181-01` → 15 张（5 场景 × desktop-light / desktop-dark / mobile-light）。查看 `home-desktop-light.png`：侧栏「回看」组展开为 每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计 五项，无「回看台」；`review-desktop-light.png` 与 `review-desktop-dark.png`：每日回顾高亮，页顶无镜头条，页头留白恢复正常；`review-mobile-light.png`：无镜头条、版式正常。
- **机检**：`pnpm ui:audit home review weekly random map stats` → 桌面 6 路由全部通过（axe serious/critical 0、无横向溢出）；移动 6 路由通过，仅存量命中区提示（home 7 / review 3 / weekly 20 / random 4 / map 6 / stats 13）。

## 实际改动与偏差



- 实改：`SideNav.tsx` 恢复回看组五项入口与图标并去掉单入口高亮特判；`AppViewport.tsx` 与五个回看视图移除 `RecallLens` / `recall-lens.css` 引用；删除 `RecallLens.tsx`、`RecallLens.test.ts`、`domain/recall/lens.ts`、`lens.test.ts`、`design/recallCopy.ts`、`styles/recall-lens.css` 与 `e2e/recall-lens.spec.ts`；E2E 受影响用例改回侧栏入口并删 `openRecallLens`；同步 v3.0 规格、ADR-0065 状态（部分废弃）、overview、visual-system、product-ux-plan 与 CHANGELOG（移除未发布的回看台条目，四组条目改写为含回看五项入口）；`scripts/screenshot-changed-lib.mjs` 去掉 `design/recallCopy` 映射。
- 偏差 1：`e2e/bench.spec.ts` 切换列表顺带去掉 M176-01 已移入设置的「回收站」（保留会找不到入口；仅 `NOTE_BENCH=1` 跑，本次未跑基准）。
- 偏差 2：`pnpm test:e2e:affected` 含 `settings-smart.spec.ts` 既有失败（与本次改动无关，未改设置实现与用例）。
- 偏差 3：`docs/spec/*` 属 A2 门控路径，改动已按用户要求同步，提交信息需带 `A2-approved: <批准说明>`。

## 涉及文件（预期）

`apps/web/src/components/shell/SideNav.tsx`、`Sidebar.test.ts`、`apps/web/src/app/AppViewport.tsx`、五个回看 `views/*View.tsx`、删除 `components/review/RecallLens.tsx` / `RecallLens.test.ts` / `domain/recall/lens.ts` / `lens.test.ts` / `design/recallCopy.ts` / `styles/recall-lens.css`；`e2e/helpers.ts` 及受影响既有 E2E（删除 `e2e/recall-lens.spec.ts`）；`scripts/screenshot-changed-lib.mjs`；`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/adr/0065-recall-hub-four-nav-groups.md`、`docs/architecture/overview.md`、`docs/design/visual-system.md`、`docs/design/product-ux-plan-2026-12.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 15 文件、~250 行（以删除与回退为主）；风险：`docs/spec/*` 属 A2 门控路径，改动需在提交信息写 `A2-approved:`；回看五页移除公共样式 import 后需确认页头留白恢复原状。

## 实际改动与偏差
回看改回侧栏「回看」组五项平级入口（每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计），移除回看台单入口、页顶时间镜头条及其组件 / 样式 / 文案 / 纯函数；单测、verify、受影响 E2E（1 例既有无关失败）、截图与 ui:audit 完成；文档与规格同步。
