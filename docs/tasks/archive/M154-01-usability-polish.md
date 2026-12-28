# M154-01 · 功能视角体验打磨：发得出、接得上、写得起来

档位：M（6 处界面 / 交互小修 + 1 个新 E2E，约 14 文件）
何时读我：追溯输入台句尾标签快捷键、回顾回应聚焦、搜索浮层预热、空白文档入口、回收站一键恢复的由来。上游：用户 2026-12-28 要求「从功能视角做极致的产品设计与体验打磨（网络问题暂不考虑）」。

## 场景与目标

按「用户能不能用 → 功能是否完整 → 体验是否流畅」逐条走查首启 / 记录 / 回顾 / 搜索 / 知识库 / 回收站后，修掉 5 个真实卡点与 1 处脚本维护：

1. **输入台 / 编辑态 `⌘Enter` 被补全吞掉**：笔记以 `#标签` 结尾时补全浮层打开，`⌘/Ctrl+Enter` 命中「Enter 接受补全」分支 → 笔记发不出去、编辑保存不了。改为带修饰键的 Enter 先走发送 / 保存。
2. **每日回顾「写一句回应」不聚焦**：展开回应框后焦点仍在切换按钮上，直接打字落空；展开即聚焦 textarea 并滚到可见。
3. **搜索浮层 `⌘K` 打开前丢字**：浮层懒加载，挂载前敲的字符丢失；`useViewPrefetch` 就绪后先空闲预取搜索浮层（省流量不取），`AppOverlays` 复用同一加载器。
4. **新建文档落在空白阅读页无开始写入口**：只靠右上角小「编辑」；空正文时在纸面画内给「这篇文档还是空白的」+「开始写」主按钮（点击 / 键盘均可进入编辑，纸面点击仍可进）。
5. **回收站恢复藏在「…」菜单**：卡片头部直接露出「恢复」文字按钮，一键放回时间线（菜单项保留）。
6. **截图脚本过期选择器**：`menu` / `trash*` 场景仍用旧 `aria-label="卡片操作"` → 改用 `.memo-more`，截图链路恢复；种子注释同步更新。

## 改动范围

- 交互：`components/rich/RichEditor.tsx`、`components/review/ReviewStage.tsx`、`components/notes/MemoCard.tsx`、`components/docs/DocPage.tsx`。
- 预取：新增 `app/searchPreload.ts` + 单测；`app/useViewPrefetch.ts`、`app/AppOverlays.tsx`。
- 文案 / 样式：`design/docsCopy.ts`、新增 `styles/docs/doc-empty.css`（`docs.css` 引入）、新增 `styles/trash-actions.css`（`TrashView` 引入，全部走令牌，不动存量超限样式）。
- 工具与测试：`scripts/screenshot.mjs`；新增 `e2e/usability-polish.spec.ts`。

## 非目标

不改协议 / 数据模型；不做移动端专项；不改「新建文档先落阅读态」的既有契约；不引入运行时依赖。

## 验收标准（可测）

- [x] 输入台以 `#标签` 结尾、补全浮层打开时按 `⌘/Ctrl+Enter` 仍把笔记记下（标签正确解析）；编辑态同一快捷键保存。
- [x] 每日回顾点「写一句回应」后 textarea 已聚焦，可直接键入并按 Enter 提交。
- [x] 页面就绪后空闲即预取搜索浮层（省流量跳过）；单测覆盖只加载一次与失败可重试。
- [x] 空文档阅读态显示空态与「开始写」按钮，点击进入编辑器；有正文的文档不显示；有标题无正文仍显示。
- [x] 回收站可恢复卡片头部直接见「恢复」，一键恢复；彻底删除 / 清空 / 菜单流程不回归；390 窄屏不溢出。
- [x] `pnpm screenshot menu trash trash-menu trash-clear` 成功出图；`pnpm verify` 全绿；相关 E2E 通过。

## 实际改动与偏差



- `RichEditor.tsx`：补全分支的 Enter 接受条件加 `!e.metaKey && !e.ctrlKey`，带修饰键的 Enter 先走发送 / 保存；输入台与编辑态共用同一组件，两处同时生效。
- `ReviewStage.tsx`：`replyOpen` 变 true 后 `replyRef.focus({ preventScroll: true })` + `scrollIntoView({ block: 'nearest' })`。
- 新增 `app/searchPreload.ts`（`loadSearchOverlay` / `createOncePreloader` / `preloadSearchOverlay`）+ 单测；`useViewPrefetch.ts` 就绪且非省流量时占一个空闲槽预取；`AppOverlays.tsx` 改走同一加载器。
- 空白文档：`DocPage.tsx` 在 `<article class="docs-paper">` 内按 `doc.content.trim().length === 0` 渲染；为守住 400 行新文件上限抽成新组件 `components/docs/DocBlank.tsx`（并把同文件 `toggleOutline` 回调收成一行，净 -4 行）。样式新增 `styles/docs/doc-empty.css`（`docs.css` `@import`），复用通用 `.docs-empty` 虚线空态盒（`overview.css`），用 `.docs-paper .docs-empty-*` 作用域把标题回调成衬线 22px，不依赖加载顺序、无零散 px。文案在 `docsCopy.ts` 新增 3 键。
- 回收站：`MemoCard.tsx` 在 `!confirmDelete` 时头部渲染 `.memo-restore`（`IconRestore` + `COPY.restore`），菜单项保留；新增 `styles/trash-actions.css`（`TrashView.tsx` 引入），桌面与 390 窄屏均验证；窄屏下 `.trash-view .memo-meta` 改竖排两行，避免多出「恢复」后删除时间折行；断点 47.9375rem（沿用 review/map-layout 写法，避开 raw-px 守卫）。
- `scripts/screenshot.mjs`：`menu` / `trash*` 场景选择器改 `.memo-item .memo-more`，种子注释同步。
- 新 E2E `e2e/usability-polish.spec.ts` 4 例；其中回顾用例最初断 `.review-reply-input` 消失，但完成页「写给今天的话」沿用同一 class，改为断 `.review-reply` 收起 + `.review-done-title` 可见。
- 偏差：无新增运行时依赖，未改协议 / schema / 既有「新建文档先落阅读态」契约。

## 验收证据

- 输入台句尾 `#标签` 补全打开时 `⌘/Ctrl+Enter` 发送：`e2e/usability-polish.spec.ts` 第 1 例（断言卡片出现、标签解析、输入台清空、浮层关闭）通过；`e2e/rich-editor.spec.ts` 全量通过（编辑态同为 `RichEditor`）。
- 回顾回应自动聚焦 + Enter 提交：`usability-polish.spec.ts` 第 2 例（`toBeFocused` → 键入 → Enter → `.review-reply` 收起 + `.review-done-title` 可见）通过；dev 截图 `v02-review-reply-focus.png`、`v03-review-done.png`。
- 搜索浮层预取：单测 `apps/web/src/app/searchPreload.test.ts` 通过（`pnpm check` 14 tasks 全绿）；`pnpm verify` 全绿；dev 实测空闲后请求 SearchOverlay 分块、`⌘K` 后立即键入不丢字（走查 `verify1-3.mjs`）。
- 空文档引导：`usability-polish.spec.ts` 第 3 例（显示 → 点「开始写」进编辑器 → 写正文退出后正文可见且引导消失）通过；截图 `final-desktop-doc-empty.png`、`final-mobile-doc-empty.png`、`v05-doc-editor.png`（桌面 + 390 窄屏均居中虚线盒不溢出）；阅读态点击任意处 / 按 E 进入编辑由 `useDocEditEntry` + DocPage keydown 保证，既有 `e2e/docs-edit-entry-chrome.spec.ts` 通过。
- 回收站直接恢复：`usability-polish.spec.ts` 第 4 例通过；`e2e/trash.spec.ts`（删除时间、菜单恢复、单卡彻底删除、清空、axe）通过；截图 `final-mobile-trash.png`（390 头部两行不溢出）、`final-desktop-trash.png`、`.screenshots/latest/trash-menu-desktop-dark.png`（暗色）。
- 截图脚本：`pnpm screenshot menu trash trash-menu trash-clear` → `SCREENSHOT_OK 12 张`，目视 `menu-desktop-light.png` / `trash-menu-desktop-dark.png` 菜单已展开。
- 质量门：`pnpm verify` → `VERIFY_OK（12.6s）`（guards / check / test:sync / test:contract / desktop / build / budget 全过）；E2E 回归 `trash / rich-editor / ux-empty-recovery / docs-edit-entry-chrome / usability-polish` 共 29 passed。
修 6 处走查卡点：句尾标签吞⌘Enter、回顾回应自动聚焦、搜索浮层空闲预取、空文档开始写引导、回收站一键恢复、截图脚本选择器；新增 E2E 4 例。
