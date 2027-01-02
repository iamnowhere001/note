# M193-01 · Android 移动端体验深度打磨：输入面板手势闭环、卡片菜单避让视口、触控命中补齐

档位：L
何时读我：继续打磨 Android 手机壳的组件交互 / 布局细节 / 操作流畅性，或调整输入面板进退场、卡片菜单定位、抽屉与周报触控命中时。上游：`docs/design/android-mobile-plan.md` §2.2 / §2.5、`docs/design/ui-checklist.md`；依赖：M187-01 / M188-01。

## 目标

1. **输入面板手势与退场闭环**：头部加可见抓条；下滑未达阈值回弹不再重播入场动画且带过渡复位；`pointercancel` 不误收起；完成 / 返回 / Esc / 拖拽共用 200ms 下滑退场后再卸载（reduced-motion 即时）；面板打开时 `#root` inert、焦点圈定在面板内，关闭后回到输入坞。
2. **卡片菜单不被视口 / 滚动容器底部裁切**：Android 上「…」菜单空间不足时自动向上翻转；上下都不足时选空间大的一侧并限高滚动；回收站菜单同样接入，桌面 / PWA 保持默认向下。
3. **触控命中补齐（Android 专属）**：抽屉标签搜索输入框与清空键 ≥44px；周报七日柱宽与翻周箭头 ≥44px；卡片 `#标签` 命中区外扩到 ≥44px（视觉尺寸不变）。
4. **Android 抽屉可访问性**：宽屏 / 横屏（≥768）抽屉关闭时也 `inert`（此前只看 ≤767）；抽屉打开时主列 `inert`，焦点不落到遮罩后的内容。
5. **非目标**：不改协议 / schema / 同步 / 返回键语义；不改桌面与 PWA 视觉；不改原生 Kotlin / Rust；不新增运行时依赖；不动抽屉热力图小格（紧凑图表交互，记录为已知余量）。

## 视觉目标（U3）

- 参考：flomo 输入面板顶部抓条 + 下滑收起；iOS / Material 底部弹层 200ms 收起；Material 溢出菜单自动贴近视口边缘。
- 三个具体点：① 面板头部顶中 36×4 圆角抓条，不增头部高度（仍 52px），不抢「完成 / 写一条」；② 下滑回弹无入场动画重播、退场顺滑下滑 200ms；③ 屏幕底部卡片菜单向上展开、末项（删除 / 字数）完整可见；④ 抽屉标签搜索 44px 输入框 + 44px 清空键；周报七日柱宽 ≥44px 且不横向溢出。
- 版式草图：不改页面区块骨架；仅增面板抓条、菜单上下方向、输入框 4px 高度与周报列间距收紧（6px→2px）。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 面板状态机 / 退场 / inert + a11y | `MobileComposeSheet.tsx`、`useDialogA11y.ts`、`mobile-shell.css` | E2E 面板用例 + 既有 mobile-shell | 无 |
| 2 | 菜单视口避让纯函数与 hook 接入 | `menuPlacement.ts` + test、`useMenuViewportPlacement.ts`、`MemoMenu` / `TrashMenu` | 单测 + E2E 卡片菜单用例 | 无 |
| 3 | Android 触控命中 | `mobile-shell.css` | E2E 触控用例 + 截图 | 无 |
| 4 | 抽屉 / 主列 inert | `Sidebar.tsx`、`App.tsx` | E2E 390 / 844 横竖屏用例 | 无 |
| 5 | E2E 扩展 | `e2e/mobile-shell.spec.ts` | `playwright test mobile-shell.spec.ts` | 1–4 |
| 6 | 截图自评 + 审计 + 质量门 | 卡内验收证据 | `ui:audit`、`verify`、`verify:full` | 5 |

## 验收标准（可测）

- [x] 面板头部有可见抓条；下滑 40px 回弹后无 `mobile-sheet-in` 动画重播且 `style.transform` 清空；`pointercancel`（已滑 140px）不关闭面板
- [x] 完成 / 返回键 / 拖拽 140px 收起：先进入 `is-closing`，约 300ms 内卸载；reduced-motion 下即时卸载且无运行中动画
- [x] 面板打开时 `#root` 带 `inert`、焦点在编辑器；关闭后移除 `inert` 且焦点回到 `.mobile-dock`
- [x] 390×844 滚动到最后一张卡片打开菜单：菜单矩形在 `.feed-scroll` 可视区内（`top ≥ 0`、`bottom ≤ 滚动区底`），`is-up` 生效且「编辑」可点；`TrashMenu` 同样使用定位 hook
- [x] `menuPlacement` 单测覆盖下方足够、下方不足向上、上下都不足取大者并限高、边界非负
- [x] 390×844 Android：`.tag-search-input` / `.tag-search-clear` ≥44px；`.weekly-day` 宽 ≥44px、`.weekly-nav-btn` ≥44px；卡片标签伪元素命中区上下各扩 ≥10px（`elementFromPoint` 验证）
- [x] 844×390 Android 侧栏关闭时 `inert`；390 打开抽屉时 `.feed-column` 带 `inert`，关闭后移除
- [x] 桌面 1440×900 与 PWA 390 无新增/变化（Android 规则全部收在 `html[data-platform='android']` 下，菜单定位仅在 Android 生效）
- [x] 截图 390×844 浅 / 深：home / sheet / drawer / drawer-search / card-menu-bottom / weekly + 844×390 菜单；`ui:audit home search settings stats weekly map learn`；`pnpm verify` + `pnpm verify:full` 绿

## 涉及文件

`components/composer/MobileComposeSheet.tsx`、`components/notes/{MemoMenu,TrashMenu}.tsx`、`hooks/{menuPlacement.ts,menuPlacement.test.ts,useMenuViewportPlacement.ts}`、`components/shell/Sidebar.tsx`、`App.tsx`、`styles/mobile-shell.css`、`e2e/mobile-shell.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险

约 11 文件 / ~350 行；风险：面板延迟卸载与既有返回键 / 草稿测试时序，菜单翻转需保证桌面与 PWA 仍默认向下。

## 验收证据

- E2E `e2e/mobile-shell.spec.ts` 24 passed（新增「M193-01」5 例：输入面板手势/退场/焦点、卡片菜单避让、触控命中与抽屉 inert、844×390 抽屉/主列 inert、PWA 对照）→ `pnpm exec playwright test --config e2e/playwright.config.ts mobile-shell.spec.ts --project=mobile --trace=off`
- 单测 `src/hooks/menuPlacement.test.ts` 5 passed（`pnpm --filter @note/web test`）；`pnpm check` 全绿；`pnpm verify` `VERIFY_OK`（guards / budget / docs-facts 全过）
- `pnpm ui:audit home settings stats review weekly map learn search`：桌面 8 路由 + 移动 8 路由全部通过（0 serious/critical、无横向溢出）；命中区提示为 PWA 既有未改项（Android 专属命中由 E2E 实测）
- 截图 `.screenshots/m193-01/*.png`（390×844 浅/深：home / sheet / drawer / drawer-search / card-menu-bottom / weekly；844×390：landscape-menu）已逐张自评：抓条不撑高头部、回弹不重播；底卡菜单向上翻转且末项完整；抽屉搜索 44px；周报七日柱等宽无溢出；横屏菜单不遮底栏
- `pnpm verify:full`：365 passed / 5 skipped；2 个既有白名单失败（`visual-移动浅色` → M191-01；`walk-循迹` → M194-01），M193 相关内容全绿，白名单门放行

## 实际改动与偏差

- 面板：`MobileComposeSheet` 进退场状态机（`is-entering` 仅首播、`is-closing` 200ms 退场、`pointercancel` 复位）、抓条、`#root` inert + 焦点归还输入坞；`useDialogA11y` 增 `restoreFocus` 可选参数；草稿摘要改为退场卸载后补刷。
- 菜单：新增 `menuPlacement.ts` 纯函数与单测、`useMenuViewportPlacement.ts`（仅 Android 生效，自动上下翻转 + 限高滚动），`MemoMenu` / `TrashMenu` 接入；`App.tsx` 保持 360 行基线（`platform`/`settingsOpen` 局部简名）。
- 触控 / inert：Android 规则全部收在 `mobile-shell.css`（0 raw px）；`Sidebar` 宽屏抽屉关闭也 inert、`App` 主列在 Android 抽屉打开时 inert。偏差：发现 M192-01 后既有 `walk.spec.ts` 失败，按白名单流程新建跟踪卡 M194-01（不改测试凑绿）。
