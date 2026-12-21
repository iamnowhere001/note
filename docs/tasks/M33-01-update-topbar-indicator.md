# M33-01 · 桌面端更新提示改为顶栏按钮 + 弹层

何时读我：改桌面端应用内更新入口、`UpdateIndicator.tsx` 或更新相关文案时。上游：ADR-0019（含 M33-01 增补）、`docs/product/invariants.md` E4/E8/E9、`apps/desktop/AGENTS.md`。

## 目标
把「发现新版本 / 下载中 / 安装中 / 就绪 / 失败 / 已更新到 vX」从占版面的长条横幅收敛为顶栏右侧紧凑按钮：按钮本身表达状态与下载百分比，点击展开弹层再操作，关闭弹层后台下载继续，安装完成提示重启更新。

## 非目标
不改更新状态机、Tauri 命令/事件协议与 `SettingsAbout`；不新增运行时依赖；不加入后台静默安装或自动重启。

## 验收标准（可测）
- [x] `UpdateIndicator.tsx` 挂在 `TopBar` 右侧（`updateEntry` 槽位）：`有新版本` / `下载中 xx%` / `正在安装…` / `重启更新` / `更新失败` / `已更新到 vX` 六态按钮；不再渲染正文上方长条
- [x] 点击按钮展开锚定弹层（portal，宽 336 夹紧视口，随按钮右对齐）：版本标题、更新内容（滚动列表）、进度条（`role=progressbar` + `aria-valuetext`）与大小/速度/剩余、分类错误建议；主操作右置（下载更新 / 立即重启 / 重试下载），次操作左置（稍后 / 下次启动生效 / 取消下载）
- [x] 关闭弹层（× / Esc / 点外部 / 滚动）不打断下载：按钮保留百分比与底边进度线，再点可继续取消；仅「稍后 / 下次启动生效」收起按钮；重试/取消/安装完成状态在按钮与弹层同步
- [x] 已更新确认：启动后按钮显示 `已更新到 vX`，弹层展示来源版本与更新内容，点「知道了」清除并移除按钮
- [x] 可访问性：`aria-haspopup="dialog"` / `aria-expanded` / `aria-controls`，弹层打开聚焦面板、阶段切换焦点回面板、Esc 归还焦点给按钮；读屏只播报阶段标题
- [x] 文案只从 `copy.ts` / `copyTemplates.ts` 取（新增 `updateIndicator*`、`updateBackgroundHint`、`updateDownloadingBadge`，删除被替换的 `updateBackground` / `updateNotesPrefix` / `updateNotesShow` / `updateNotesHide` / `updateFailedDesc` 等死键）；`copy.test.ts` 覆盖
- [x] `e2e/desktop-update.spec.ts` 7 例更新并通过（顶栏按钮 + 弹层全流程、后台下载、取消/重试、失败分类、已是最新、关于页、已更新确认）
- [x] `pnpm verify` 全绿（首屏预算内）；截图目检浅色弹层各状态排版正常

## 涉及文件（预期）
`apps/web/src/components/UpdateIndicator.tsx`（替换 `UpdateBanner.tsx`）、`components/TopBar.tsx`、`App.tsx`、`design/{copy,copyTemplates,copy.test}.ts`、`e2e/desktop-update.spec.ts`、`apps/desktop/AGENTS.md`、`docs/release.md`、`docs/adr/0019-macos-in-app-update.md`、本卡与任务卡索引。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：弹层 portal 的定位/滚动/焦点管理易出现与设置弹窗层级冲突（z-index 45 位于 TopBar 之上、设置/灯箱之下）；样式全部内联（复用 `.btn` 类与 `.pop-in`），不占首屏 CSS 预算；Rust 真机更新流程仍需发版实测。

## 实际改动与偏差

完成：桌面端更新提示由正文长条改为顶栏右侧状态按钮（有新版本 / 下载中 xx% / 正在安装… / 重启更新 / 更新失败 / 已更新到 vX），点击展开锚定弹层：更新内容滚动列表、进度条与大小/速度/剩余、分类错误与主次操作；关闭弹层不打断下载（按钮保留百分比与底边进度线），仅稍后/下次启动生效收起按钮，已更新确认在弹层点知道了清除。；偏差：弹层与按钮样式全部内联并复用 .btn/.pop-in，首屏 CSS 未增长（14.6/15KB）；移除被替换的 updateBackground/updateNotesPrefix/updateNotesShow/updateNotesHide/updateFailedDesc 文案键，顶部更新按钮挂在 TopBar.updateEntry 槽位；不改状态机/IPC/设置关于页。；验证：e2e/desktop-update.spec.ts 7 例通过（含后台下载、取消/重试、失败分类、已更新确认），浅色截图目检通过；pnpm verify 全绿（JS 179.2/200KB、CSS 14.6/15KB）。
