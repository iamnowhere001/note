# M92-01 · components 根目录按域归位

何时读我：在 `apps/web/src/components/` 新增组件，或查找某个界面组件的归属目录时。

## 背景与痛点
- `apps/web/src/components/` 根目录平铺 69 个 `.tsx` 组件，设置/标签/笔记/外框/回顾/图标混在一起，找文件与判断归属靠文件名猜。
- 已有 `docs/` `ui/` `rich/` `learn/` `map/` `stats/` `walk/` `shortcuts/` 子目录，但根目录没有白名单约束，新组件继续平铺会回潮。

## 目标
1. 69 个根组件按域归位：`settings/`（24）`notes/`（14）`shell/`（11）`tags/`（9）`review/`（5）`icons/`（3）`ui/`（2：`DialogShell` `Toast`）`stats/`（1：`StatsHeatmap`）。
2. 全仓 `import` 相对路径随移动更新，不改任何组件行为与导出名。
3. `docs/architecture/overview.md` §2 补「`components/` 组件目录地图」。
4. `scripts/verify/guards.mjs` 新增 `COMPONENT_FLAT` 守卫：`components/` 根目录只允许子目录，禁止再平铺 `.ts`/`.tsx`；`line-budget-allow.json` 中移动文件路径同步。
5. 按 ≤30 文件拆多次 `M92-01` 提交（移动与引用更新分批，末次提交为守卫 + 文档 + 归档卡）。

## 非目标
不拆任何组件、不改 JSX/样式/文案/CSS；不新增依赖；不改 `scripts/verify/*` 既有阈值；不移动 `components/` 下已有子目录（`docs/` `ui/` `rich/` 等）。

## 验收标准（可测）
- [x] `components/` 根目录只剩目录（无 `.tsx` 平铺文件），69 个组件均在对应域子目录
- [x] 全仓 `pnpm check`（typecheck + 单测 + oxlint）通过，组件导出名与行为不变
- [x] `pnpm verify:guards` 通过；新增 `COMPONENT_FLAT` 守卫（临时在根目录放 `.tsx` 时失败、移走后通过）
- [x] `docs/architecture/overview.md` 含组件目录地图，`pnpm verify:docs-facts` 通过
- [x] `pnpm verify` 输出 `VERIFY_OK`；定向 E2E（`critical-path` `settings-dedupe` `tags-page`）通过；`git log` 显示同卡多提交均 ≤30 文件

## 涉及文件（预期）
- 移动：`apps/web/src/components/*.tsx` → 8 个域子目录（69 文件）
- 修改：引用这些组件的 `App.tsx` `views/*` `components/**` `app/lazyViews.ts`；`scripts/verify/guards.mjs`、`scripts/verify/line-budget-allow.json`、`docs/architecture/overview.md`、`docs/tasks/README.md`
- 新增：`docs/tasks/M92-01-components-by-domain.md`

## 规模 / 风险
约 120+ 文件（多数为纯 rename）；风险：低（纯移动 + 路径重写），需以 typecheck、单测与定向 E2E 兜底漏改引用。

## 验收证据
- 先红：新增 `COMPONENT_FLAT` 守卫后 `pnpm verify:guards` 报 70 条（69 个平铺组件 + 1）→ 移动后 `GUARDS_OK`（另跳过 `.DS_Store` 等点文件）
- 归位结果：`components/` 根目录无 `.tsx`；`settings/` 24、`notes/` 13、`shell/` 12、`tags/` 9、`review/` 5、`icons/` 3、`ui/` +2、`stats/` +1
- 引用重写：112 个 `.ts/.tsx` 文件相对 import 更新；全仓 grep 无 `components/<根组件>` 旧路径残留（`dist/` 构建产物除外）
- 质量门：`pnpm check` → 12 tasks successful，oxlint 0 warnings/0 errors；`pnpm verify` → VERIFY_OK（17.2s）
- 定向 E2E：`pnpm test:e2e critical-path settings-dedupe tag-sort home-menu related-dialog` 17 passed
- 提交拆分（同卡 6 笔，均 ≤30 有效文件）：设置域 → 笔记/外壳域 → 标签/回顾/图标/原语 → 装配层与视图引用 → 既有子目录引用 → 守卫+文档

## 实际改动与偏差

components 根目录 69 组件按域迁入 8 个子目录并重写全仓引用；新增 COMPONENT_FLAT 守卫与架构总览组件目录地图
