# M192-01 · 三端产品设计细节打磨：去重复日期、去重复入口、去重复文案、触控目标对齐 44px

档位：M
何时读我：实现/评审三端（Web / 桌面 / 移动）细节打磨时。上游：v3.0 §3.4、`design-system.md` §5、`product-ux-plan-2026-12.md` 问题 05/12；依赖：无。

## 目标
以产品设计师视角对三端做一轮细节收敛：卡片时间按规格统一为精简格式（去掉日分组内重复的完整日期）；去掉 Android 首页重复的「那年今日」入口；去掉导入导出页同一说明出现四次的冗余文案；把触屏表单控件与主要按钮统一到设计系统 §5 的 44px 下限。

## 非目标
不改协议 / schema / 同步语义；不新增依赖；不新增导航；不重做版式骨架。

## 视觉目标（U1 + U2 局部）
- 参考图：flomo 时间线（同一天卡片只留 `HH:mm`，日期交给日分组头）与 iOS HIG 44pt 触控下限。
- 版式草图：不动区块骨架；卡片 meta 行变短（`09:05` / `01-05 00:03` / `2026-12-31 08:00`），触屏控件高度 ≥ 44。

## 验收标准（可测）
- [x] `cardTimeText` 全端输出精简时间（当天 `HH:mm`、同年 `MM-DD HH:mm`、跨年完整）；悬停仍为完整日期；新增 `cardTime.test.ts`
- [x] Android 首页（首页回看入口开启时）「那年今日」只出现一次；关闭回看入口时回退到原按钮
- [x] 导入导出页同一屏「本机进度」说明只出现一处；e2e `settings-data` 仍通过
- [x] 触屏下 `.btn` / `.field` / `SelectField` / `.seg-btn` / `.stats-face-tab` / `.search-input` / `.tag-stat-row` / 地图缩放 / 工具视图切换 / 面包屑主页达到 44px；开关与小图标按钮命中区扩到 44px
- [x] `pnpm check`、`pnpm verify:guards`、`pnpm verify:ux` 全绿；`pnpm ui:audit` 桌面 0 错误、移动提示数下降

## 验收证据
- `cardTime.test.ts` 3 passed；e2e `mobile-shell` 卡片时间用例双 project passed。
- e2e `mobile-shell`「连写 20 条…跨年那年今日 chip 可达」新增 `getByRole('button', { name: /那年今日/ }).toHaveCount(1)`，双 project passed。
- e2e `settings-data` 3 passed；`home-polish` / `experience` 同步 passed。
- `pnpm ui:audit`：桌面 11 路由全通过；移动提示命中区由 home 7→4、review 3→1、weekly 20→15、map 6→1、stats 13→3、settings 27→6、search 7→4、tags 7→4、learn 27→2、random 3→1、trash 3→1（余量多为热力格 / 图表柱 / 已用伪元素外扩的开关与标签）。
- `pnpm verify` VERIFY_OK；`pnpm verify:guards` GUARDS_OK；`pnpm verify:ux` 34 passed；`pnpm verify:budget` CSS 20.2 KB / 30 KB OK。

## 涉及文件
`apps/web/src/components/notes/cardTime.ts`（+ test）、`views/HomeView.tsx`、`design/settingsCopy.ts`、`styles/touch.css`、`styles/map.css`、`docs/tasks/README.md`

## 规模 / 风险
约 6 文件 / 120 行；风险：触屏控件增高可能改变移动端页高，用 `ui:audit` 与 e2e 验证不溢出。

## 实际改动与偏差


- 卡片时间全端改用 `formatCardTimeCompact`（去掉日分组内每卡重复的完整日期），与 Android 旧行为统一；新增单测。
- Android 首页回看 chips 含「那年今日」时不再重复渲染下方入口；导入导出页把「本机进度」说明收敛到 chip 一处。
- 触屏控件统一到 44px（`touch.css` + `map.css`，小图标按钮用伪元素外扩命中区）；偏差：本环境图片读取失败，未取得截图自评，改用 `ui:audit` + 脚本实测命中区代替。
卡片时间全端精简（去掉日分组内重复日期）；Android 首页去掉重复「那年今日」入口；导入导出页文案去重；触屏控件与按钮对齐 44px 下限
