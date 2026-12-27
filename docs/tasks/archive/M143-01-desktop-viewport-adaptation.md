# M143-01 · 桌面分辨率适配（三档版心 · 弹窗兜底 · 多视口守卫）

档位：L
何时读我：调整桌面主列 / 侧栏 / 顶栏 / 提示条宽度断点、弹窗兜底或新增桌面视口断言时。上游：`docs/design/design-system.md`（布局）、`docs/design/visual-system.md`、`docs/design/knowledge-base-docs.md`、`docs/design/ui-checklist.md`。

## 目标

- 桌面最小目标为 13 寸 MacBook Air（默认逻辑 1470×956，缩放档 1280×832 / 1024×665），向上覆盖 1680 / 1920 / 2560 与 4K 外接屏：一套版心令牌 + 三档断点，主列 / 侧栏 / 顶栏 / 提示条宽度统一由 `tokens.css` 驱动。
- 修掉矮视口硬伤：`DialogShell` 弹窗在 1024×665、720 高视口不再被裁到视口外，遮罩可滚、面板限高内滚，底部操作可达。
- 大屏（≥1680 / ≥2080）版心分级放宽、侧栏加宽、知识库工作区整页白纸铺满窗口；紧凑桌面（768–1100）侧栏收窄、主列留白收紧。
- 新增多视口 E2E 守卫防回归。

## 非目标

不改字号 / 文案 / 功能与路由；不改文档正文列与大纲宽度（760 / 224 锁定）；不改移动端（<768）布局与抽屉宽度；不改 Tauri 窗口配置；不动协议 / schema / 依赖 / 首屏入口。

## 视觉目标（参考图 + 3 个具体点）

参考：走查截图（仓库 `.screenshots/responsive-probe/`，已 gitignore）与会话交付的 `桌面分辨率走查/`。
1. **大屏不空**：≥1680 为 首页 / 回顾 840、统计 920、地图 1380、思维工具 1520、知识库白纸铺满；≥2080 再升到 880 / 1000 / 1500 / 1640；侧栏 272 / 288。
2. **紧凑不挤**：768–1100 侧栏 232、主列左右留白 24，1024×665 主区可用宽 708 → 744。
3. **弹窗可达**：1024×665 新建知识库弹窗完整落在视口内、面板内部可滚动到底部「新建」；桌面顶部留白收紧到 ≤48px。

## 拆解与依赖（L 档必填）

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 版心令牌与三档覆盖（紧凑 48–68.75rem / 大屏 105rem / 130rem） | `styles/tokens.css` | `design/tokens.test.ts`、`pnpm --filter @note/web typecheck` | — |
| 2 | 新 `layout-responsive.css`：`.app-main` 版心与留白、`.topbar-inner`、`.notice-banner`、`.sidebar` 宽、`.dialog-overlay` 兜底；`styles.css` 引入 | `styles/layout-responsive.css`（新）、`styles.css`、`components/ui/DialogShell.tsx` | `pnpm verify:guards`、多档截图 | 1 |
| 3 | 去硬编码：`AppViewport` 的 `max-w-[…]` → `data-width`；`TopBar` / `NoticeBanners` → 令牌类；`Sidebar` 去掉 `w-[268px] md:w-[252px]` | `app/AppViewport.tsx`、`components/shell/{TopBar,NoticeBanners,Sidebar}.tsx` | `pnpm check`、多档截图 | 2 |
| 4 | 新增 `e2e/desktop-layout.spec.ts`：6 档视口 × 关键路由（无横向溢出、版心 / 侧栏断言、知识库铺满、弹窗可达可建库） | `e2e/desktop-layout.spec.ts`（新） | `pnpm test:e2e e2e/desktop-layout.spec.ts` | 3 |
| 5 | 设计文档回写：版式表、视觉系统、知识库白纸说明 | `docs/design/design-system.md`、`visual-system.md`、`knowledge-base-docs.md` | `pnpm verify:docs-facts`、`verify:guards` | 4 |
| 6 | 全量质量门、截图自评与收尾 | 本卡、`docs/tasks/README.md`、`CHANGELOG.md` | `pnpm verify`、`pnpm verify:full` | 5 |

## 验收标准（可测）

- [x] 版心令牌：1470×956 下 `.app-main` 按 `data-width` 取 reading 760 / stats 760 / map 1180 / tools 1360 / docs-kb 1520；≥1680 取 840 / 920 / 1380 / 1520 / none；≥2080 取 880 / 1000 / 1500 / 1640 / none
- [x] 侧栏宽度：768–1100 为 232、≥1101 为 252、≥1680 为 272、≥2080 为 288；紧凑档主列左右留白 24；<768 抽屉仍 268
- [x] 弹窗兜底：1024×665 与 720×520 下「新建知识库」面板底边在视口内（`max-height:100%` 内滚）、提交按钮滚入后可点并成功建库；`related-dialog` / `tag-sort-panel` 自带内滚不被覆盖
- [x] `e2e/desktop-layout.spec.ts` 全过（1024×665 / 1280×720 / 1470×956 / 1680×1050 / 1920×1080 / 2560×1440）：关键路由无横向溢出，知识库工作区 ≥1680 主区宽度 = 视口宽
- [x] 大屏下 learn 各子页（总图 / 板块脉络 / 讲次阅读）、知识库总览、统计、地图无拉伸 / 裁切（截图自评）
- [x] `pnpm check`、`pnpm verify` 通过；`pnpm verify:full` 结果如实记录；三份设计文档与 `docs/tasks/README.md` 同步

## 验收证据（L 档必填）

- 令牌与样式：`tokens.css` 新增 9 个版心令牌（`--col-reading/stats/map/tools/kb`、`--sidebar-w/drawer-w`、`--main-gutter`）与 3 段 `@media` 覆盖（48–68.75rem / ≥105rem / ≥130rem）；新 `styles/layout-responsive.css` 接管 `.app-main[data-width]`、`.topbar-inner` / `.notice-banner`、`.sidebar` 与 `.dialog-overlay` / `.dialog-panel`；`DialogShell` 加 `dialog-overlay` 类，`AppViewport` 改 `data-width`，`TopBar` / `NoticeBanners` / `Sidebar` 去掉宽度硬编码类。
- 多档实测（探针 `.screenshots/responsive-probe/probe.mjs --only 1024x665,1470x956,1680x1050,2560x1440`，17 场景 × 4 档）：1024/1470 档 max-width = reading·stats 760 / map 1180 / tools 1360 / docs-kb 1520，侧栏 232 / 252；1680 档 = 840 / 920 / 1380 / 1520 / none，侧栏 272，知识库 mainW=1680；2560 档 = 880 / 1000 / 1500 / 1640 / none，侧栏 288，知识库 mainW=2560；横向溢出与被裁切元素均为 0。
- 弹窗体检（`.screenshots/responsive-probe/dialog-check.mjs`，9 档）：1024×665 面板 48→649（视口 665，内滚 599/650，滚入提交后建库成功）；720×520 面板 62→504（视口 520，内滚 440/662，建库成功）；768×640 / 1100×700 同样面板底边在视口内且建库成功；1280×720 起 652 高整屏展示；全部 9 档 `overlay overflow-y=auto`、`created=true`。修改前 1024×665 面板底边 732 > 665、提交按钮 673→709 越界不可点。
- E2E：`pnpm test:e2e e2e/desktop-layout.spec.ts` → 9 passed（6 档视口 × 首页/统计/地图/思维工具/知识库总览 + 建库后知识库工作区铺满；1024×665 与 720×520 弹窗几何 + 真实建库；标签排序 82vh 与相关笔记 `overflow:hidden` 不被兜底规则覆盖）；`e2e/visual.spec.ts` → 3 passed。
- 单测与守卫：`pnpm verify:guards` → GUARDS_OK；`vitest run src/design/tokens.test.ts` → 11 passed；`pnpm check` → 14 tasks successful、oxlint 0 warnings / 0 errors。
- 全量门：`pnpm verify` → VERIFY_OK（17.6s）；`pnpm verify:full` → verify 通过 + E2E 262 passed / 5 skipped / 1 failed，唯一失败为 `e2e/menu-submenus.spec.ts`「窄屏：标签页与侧栏标签菜单…」；把本卡改动 stash 到 HEAD `5271318` 基线上单跑同一用例仍失败，属存量问题、与本卡无关（未顺手修）。
- 文档：`docs/design/design-system.md` §5 布局表与 §6 首屏链、`visual-system.md` §4.1 骨架 / 顶栏、`docs/design/knowledge-base-docs.md` §1.3 / §1.4（新增 ≥1680 行与白纸铺满说明）已同步；`docs/tasks/README.md` 已登记。

## 截图证据（UI / 样式卡必填）

- `1024x665/home.png`：侧栏 232、主列 760 居中、紧凑留白 24，顶栏与卡片左右缘对齐、无裁切。
- `dialogs/kb-dialog-1024x665.png` / `kb-dialog-720x520.png`：弹窗顶部留白 48 / 62，面板底边 649 / 504 完整落在视口内，图标区自然截断提示内滚，底部「新建」滚入可点并建库成功。
- `1680x1050/home.png`：首页版心 840、侧栏 272，卡片流与输入台同步放宽，留白不再过大。
- `2560x1440/learn.png`：思维工具 1640 版心三列铺开，「继续阅读」与九板块卡片左右对齐；`atlas-overview.png` / `section-atlas.png` / `tool-reader.png`：总图双栏、板块脉络（左骨架右讲解）、讲次窄列居中，无拉伸 / 裁切。
- `2560x1440/docs-empty.png` / `docs-doc.png`：知识库总览 1640 网格对齐；文档工作区白纸铺满整窗，左栏、正文 760、右大纲层次清楚，无拉伸。
- `2560x1440/map.png`：地图 1500 版心，地形舞台 + 右旁白并排不挤压、高地一览通栏；`settings.png`：设置弹窗居中、上下不越界。
- `1024x665/learn.png` / `docs-doc.png`：窄桌面下思维工具卷首 / 尾声并排、九板块三列整齐，知识库文档白纸全宽可读。
- 结论：符合纸墨金与 UI 清单（无重描边 / 多余装饰）；紧凑档更宽裕，大屏档内容铺开但阅读列仍守 760–880，知识库大屏铺满。

## 涉及文件（预期）

`apps/web/src/styles/{tokens.css,layout-responsive.css,styles.css}`、`components/ui/DialogShell.tsx`、`app/AppViewport.tsx`、`components/shell/{TopBar,NoticeBanners,Sidebar}.tsx`、`e2e/desktop-layout.spec.ts`、`docs/design/{design-system,visual-system,knowledge-base-docs}.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险

约 14 文件 / 330 行；风险：样式棘轮（零散 px / 行数 / `!important`）、Tailwind utilities 层与组件层优先级、`related-dialog` / `tag-sort-panel` 自带内滚被误套、learn 子页在大屏放宽后内部网格拉伸需截图复核。

## 实际改动与偏差

桌面分辨率适配：版心/侧栏/顶栏改走令牌三档分档，弹窗矮视口内滚兜底，新增多视口守卫
