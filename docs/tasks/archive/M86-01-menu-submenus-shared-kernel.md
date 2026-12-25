# M86-01 · 菜单子菜单共享内核：三个标签/页题菜单复用键盘与定位

档位：M

何时读我：改 `components/ui/useMenuPopover.ts`、`components/ui/PageSortMenu.tsx`、`components/TagMenu.tsx`、`TagPageMenu.tsx` 或 `HomePageMenu.tsx` 时。

## 背景与痛点
- `TagMenu`、`TagPageMenu`、`HomePageMenu` 都传 `keyboard: false` 给 `useMenuPopover`，各自手写方向键 / Home / End / Tab、ArrowRight / ArrowLeft 进入与退出子菜单、Esc 逐层关闭并归还触发项焦点、桌面端右侧优先 / 空间不足翻左与窄屏 `< 560` 内联展开。
- `TagPageMenu` 与 `HomePageMenu` 的锚定定位、portal 外壳、排序标签与排序子菜单几乎逐段相同，改一处容易漏另一处。

## 目标
1. 扩展 `useMenuPopover` 可选子菜单能力：集中管理子菜单 id / 定位 / 窄屏状态、hover 与点击开关、方向键与 Esc 逐层关闭、焦点归还；纯定位逻辑独立可单测。
2. 三个菜单统一改用 `useMenuPopover` 的子菜单能力，删除各自手写状态与 `onKeyDown`。
3. 抽出共用排序触发按钮与排序子菜单组件，`TagPageMenu` / `HomePageMenu` 共用 `SORT_LABELS` 与选项顺序。

## 非目标
不改协议 / schema / 状态机；不改菜单入口按钮类名、DOM 层级、`data-subtrigger` / `data-submenu`、`aria-*` 与文案；不改 CSS 令牌；除修正 `.tag-page-menu-main` 被 `.tag-menu` 后置规则覆盖的定位外不改样式；不新增依赖。

## 验收标准（可测）
- [x] 新增 `menuSubmenu.test.ts` 定位纯函数单测（先红后绿）：右侧空间足够贴主菜单右侧、空间不足翻左并钳制、触发器顶部偏移与视口边缘钳制、`parentLeft` 缺失回退、窄屏 `< 560` 阈值
- [x] `TagMenu` / `TagPageMenu` / `HomePageMenu` 共用 `useMenuPopover` 子菜单状态与键盘逻辑，不再各自保留子菜单状态 / `onKeyDown` / `subPos` / `subLeft`
- [x] 桌面端子菜单浮在主菜单右侧，空间不足翻左；窄屏 `< 560` 内联展开在主菜单下方；修正 `.tag-page-menu .tag-page-menu-main` 定位覆盖导致的宽度错位
- [x] `TagPageMenu` / `HomePageMenu` 复用 `PageSortMenu.tsx` 的排序触发 / 子菜单，`SORT_LABELS` 与 `SORT_OPTIONS` 只保留一份（`HOME_SORT_LABELS` 兼容导出）
- [x] E2E `e2e/menu-submenus.spec.ts`：首页排序子菜单与标签页菜单方向键 / Esc 逐层退出并归还焦点；侧栏标签行尾菜单 End / 方向键进出；标签页与窄屏抽屉侧栏菜单内联展开（首页页题菜单在窄屏 `< md` 由 TopBar 隐藏，保持原行为）
- [x] `pnpm check`、相关单测 / E2E、`verify:ux`、`verify:budget` 通过，`verify:guards` 通过；`pnpm verify` 的 `docs-facts` 仅受并发未提交 M85-01 影响（见尾注）；三个菜单文件行数下降

## 验收证据
- 定位纯函数：先红（`Cannot find module './menuSubmenu.ts'`）→ 绿：`pnpm --filter @note/web exec vitest run src/components/ui/menuSubmenu.test.ts`（4 passed）
- 键盘 / 定位 / 窄屏：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/menu-submenus.spec.ts`（4 passed，1440×900 桌面与 500×844 窄屏）
- 回归：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/home-menu.spec.ts e2e/tag-sort.spec.ts e2e/cohesion.spec.ts e2e/a11y.spec.ts`（16 passed）
- 类型 / lint / 单测 / 对比度 / 首屏预算：`pnpm check`、`pnpm verify:ux`（28 passed）、`pnpm verify:budget`（JS 205.5/240 KB、CSS 15.1/30 KB OK）
- 守卫：`pnpm verify:guards` 通过；`pnpm verify:docs-facts` 当前因并发未提交 M85-01（活区任务卡超 3、`docs/design/knowledge-base-docs.md` 行数上限）未绿

## 涉及文件（预期）
- 新增 `apps/web/src/components/ui/menuSubmenu.ts`、`menuSubmenu.test.ts`、`PageSortMenu.tsx`
- 修改 `apps/web/src/components/ui/useMenuPopover.ts`、`TagMenu.tsx`、`TagPageMenu.tsx`、`HomePageMenu.tsx`、`styles/sidebar.css`
- 新增/修改 `e2e/menu-submenus.spec.ts`
- 文档 `docs/tasks/M86-01-menu-submenus-shared-kernel.md`、`docs/tasks/README.md`

## 规模 / 风险
预计 8–10 文件 / 250–350 行（M）。风险：子菜单桌面坐标沿用 `pos.top + trigger.offsetTop - 6` 以与旧 `offsetTop` 结果一致，水平坐标由 `placeSubmenu` 计算；外部点击收起依赖 `menuRef` 包裹主/子菜单；窄屏侧栏需先打开抽屉才能验证行尾菜单。

## 实际改动与偏差

实际改动：扩展 `useMenuPopover` 子菜单状态 / 定位 / 键盘 / 窄屏内联，三个菜单改用它；新增 `menuSubmenu` 纯函数与 `PageSortMenu` 共享排序触发 / 子菜单，修正 `.tag-page-menu .tag-page-menu-main` 定位覆盖。
偏差：首页页题菜单窄屏由 TopBar 隐藏，窄屏 E2E 覆盖标签页与侧栏标签菜单；`pnpm verify` 的 `docs-facts` 仍受并发未提交 M85-01（活区任务卡、knowledge-base-docs 行数上限）影响，其余 check / guards / 相关 E2E / UX / 预算通过。
行数：TagMenu 243→141、TagPageMenu 326→187、HomePageMenu 239→125；新增 `menuSubmenu.ts` 39、`PageSortMenu.tsx` 77。
