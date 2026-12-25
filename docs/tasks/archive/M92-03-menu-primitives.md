# M92-03 · 菜单原语统一：收敛锚定菜单的状态、浮层与菜单项样板

何时读我：改 `apps/web/src/components/ui/Menu.tsx` 或任一 `…Menu.tsx` 下拉菜单组件时。

## 背景与痛点
- `TopicMenu` / `TagMenu` / `HomePageMenu` / `TagPageMenu` / `DocsMenu` 各自手写同一套 `open` 状态 + `triggerRef/menuRef` + `close(returnFocus)` + `useMenuPopover` 参数 + `createPortal(<div style={{left,top,width}}>)`，每处 35~45 行几乎逐行相同。
- 菜单项按钮 `<button role="menuitem" className="…-item">图标 + 文案` 在 6 个文件里各写一遍（含危险态/禁用态/单选勾选/分隔线/子菜单触发项与子菜单浮层外壳）。
- 改一次菜单可访问性（aria-haspopup、data-subtrigger、Esc 焦点归还）要改 5~7 处，容易漏。

## 目标
1. 新增 `components/ui/Menu.tsx`：`useAnchoredMenu`（open/toggle/close(returnFocus)+定位+键盘+子菜单全套）、`MenuTrigger`、`MenuPortal`（锚定浮层，支持单面板与带子菜单的 wrapper 两种结构）、`MenuItem`（图标/次要文案/单选勾选/危险/禁用）、`MenuSeparator`、`MenuSubTrigger`（data-subtrigger + aria-expanded + 点击/悬停展开）、`MenuSubmenuPanel`（窄屏内联 / 桌面浮出统一外壳）、`useInlineMenuKeyboard`（MemoMenu/TrashMenu 这类宿主托管定位的内嵌菜单只用键盘）。
2. 迁移 `TopicMenu`、`TagMenu`、`HomePageMenu`、`TagPageMenu`、`DocsMenu` 到锚定菜单原语；`PageSortMenu`、`MemoMenu`、`TrashMenu` 复用 `MenuItem` / `MenuSubTrigger` / `MenuSubmenuPanel` / `useInlineMenuKeyboard`。
3. DOM 类名、`role`/`aria-*`、`data-subtrigger`/`data-submenu`、定位样式（left/top/width）、Portal 挂载点与既有交互（Esc 逐层关闭并还焦点、外部点击收起、窄屏内联子菜单）完全不变。

## 非目标
不改 `useMenuPopover` / `menuSubmenu` 内核逻辑；不迁移 `AnnotationMenuItem`（懒加载小块）与 `BlockHandleMenus`（块级 listbox/pos 由编辑器托管）；不改任何 CSS；不新增依赖。

## 验收标准（可测）
- [x] 新增 `components/ui/Menu.test.ts`（SSR 标记断言）：MenuItem 的 menuitem/menuitemradio、aria-checked、is-danger/is-checked、图标容器、次要文案与尾部勾选；MenuSeparator；MenuTrigger 的 aria-haspopup/aria-expanded/aria-label；MenuSubTrigger 的 data-subtrigger/aria-expanded/danger；MenuSubmenuPanel 的 compact 内联与浮出定位
- [x] 5 个锚定菜单不再各自手写 `createPortal`、`close(returnFocus)`、`<button role="menuitem"` 菜单项与子菜单浮层 div
- [x] 既有测试文件 0 改动并全绿；`pnpm check`、`pnpm verify` 通过
- [x] 定向 E2E：`home-menu`、`menu-submenus`、`tag-sort`、`trash`、`docs-overview` 通过

## 涉及文件（预期）
- 新增：`apps/web/src/components/ui/Menu.tsx`、`Menu.test.ts`
- 修改：`components/{TopicMenu,TagMenu,HomePageMenu,TagPageMenu,MemoMenu,TrashMenu}.tsx`、`components/ui/PageSortMenu.tsx`、`components/docs/DocsMenu.tsx`
- 文档：`docs/tasks/M92-03-menu-primitives.md`、`docs/tasks/README.md`

## 规模 / 风险
约 11 文件 / 净减少 200+ 行；风险：菜单 DOM 结构与类名必须逐项一致，子菜单内联/浮出两态与焦点归还不可回归。

## 验收证据
- 先红：`pnpm --filter @note/web exec vitest run src/components/ui/Menu.test.ts` 失败（`./Menu.tsx` 不存在）→ 绿：与 `menuSubmenu.test.ts` 合计 2 文件 10 用例通过
- 样板复核：TopicMenu/TagMenu/HomePageMenu/TagPageMenu/DocsMenu/MemoMenu/TrashMenu/PageSortMenu 内已无 `createPortal`、`useMenuPopover` 直接调用与手写 `role="menuitem"` 按钮（仅余 PageSortMenu 注释一处）
- 质量门：`pnpm check`（12 tasks successful，0 warnings/0 errors）；`pnpm verify` → VERIFY_OK（17.8s）
- 定向 E2E：`pnpm test:e2e home-menu menu-submenus tag-sort trash docs-overview` 14 passed（含桌面浮出/窄屏内联子菜单、Esc 逐层焦点归还、回收站菜单二次确认与无障碍）；补跑 `docs-tree docs-import llm-annotation-entries` 15 passed
- 既有测试文件 0 改动

## 实际改动与偏差


新增 `components/ui/Menu.tsx`（336 行）：`useAnchoredMenu`（open/toggle/close+锚定浮层+子菜单，anchor 支持按 open 动态估算）、`MenuTrigger`、`MenuPortal`（单面板或 wrapper 两种结构）、`MenuItem`、`MenuSeparator`、`MenuSubTrigger`、`MenuSubmenuPanel`、`useInlineMenuKeyboard`。
迁移 8 个菜单组件，公开导出、类名、aria 与 data 属性不变；TagMenu 窄屏内联子菜单保持渲染在主面板内部（与迁移前 DOM 位置一致）。
偏差：修改 9 文件 +366/−540（既有文件净 −174 行），新增原语与单测 496 行；总量净增约 320 行（原语含注释与类型，换取 8 处重复样板收敛）。
新增 components/ui/Menu.tsx 菜单原语（锚定状态/浮层/触发项/菜单项/子菜单外壳/内嵌键盘 hook），迁移 8 个菜单组件，去除约 174 行重复样板。
