# M71-01 · 知识库体验优化 P0（参照语雀）：总览常用紧凑区 / 首页目录 / 操作收口 / ⌘J / 顶栏历史与常驻工具条

何时读我：改知识库总览（`#/docs`）、知识库首页 / 目录、文档顶栏或编辑态格式工具条时。上游：[knowledge-base-optimization.md](../../design/knowledge-base-optimization.md) §2（P0 五项规格）、[knowledge-base-docs.md](../../design/knowledge-base-docs.md) §3.1–§3.4。

## 目标

按优化方案的 P0 五项做纯前端交互与信息层级改造，不改数据模型、同步协议、首屏预算与运行时依赖：

1. **P0-1 总览**：置顶库改为「常用」紧凑入口条（图标 + 名称 + 单行描述，3/2/1 列），整组可收起并记本机；全部卡片去掉常驻垃圾桶按钮，操作只走「…」菜单（悬停 / 键盘聚焦 / 触屏显示）。
2. **P0-2 知识库首页**：主体改为「最近编辑 ≤3 + 整库目录」；父文档行首可折叠、缩进封顶 3 级，折叠集合按库写 `local_meta`；`/toc` 保留为平铺全展开视图并与首页共用行组件；统计行补千分位与 ⓘ 字数口径浮层。
3. **P0-3 首页头**：知识库级操作固定为 置顶（`aria-pressed`）→ 编辑 → 更多（删除，内联确认默认焦点「取消」）。
4. **P0-4 左栏搜索**：知识库路由内 `⌘J` / `Ctrl+J` 聚焦并全选库内搜索；无查询时搜索框右侧显示 `.kbd` 提示；规则写入 `domain/docs/keys.ts` 纯函数。
5. **P0-5 文档顶栏与工具条**：「历史版本」提为顶栏图标按钮并从「…」菜单移除；编辑态常驻工具条扩容为 段落样式下拉 / B I 行内代码 / 列表·引用·代码块·分割线 / 链接·图片·查找 / 模式切换 / 完成，按钮与下拉带当前激活态。

## 非目标

不做协作、分享、评论、权限锁、发布按钮；不做字号 / 颜色 / 对齐 / 缩进 / 删除线；不做知识库分组（P2）；不新增协议字段；不改阅读态标题降级渲染映射；不引入运行时依赖。

## 验收标准（可测）

- [x] 总览常用区为紧凑入口条且整组可收起（状态写 `docs_pinned_collapsed`，刷新保持）；全部卡片无常驻删除按钮，「…」菜单可打开并走内联确认删除。
- [x] 知识库首页为「最近编辑 ≤3 + 整库目录」；折叠父文档隐藏整棵子树、状态按库隔离并在刷新后保持；`/toc` 平铺无折叠且复用同一行组件；空库沿用空态 + 新建文档。
- [x] 统计行显示千分位与 ⓘ 口径说明（点击打开、Esc 关闭）；首页头提供 置顶 / 编辑 / 更多，删除确认默认焦点在「取消」。
- [x] 知识库路由内按 `⌘J` / `Ctrl+J` 聚焦并全选库内搜索（输入框 / 可编辑区 / 浮层打开时不拦截）；无查询时显示 `⌘J` 提示、有查询时切换为清空按钮。
- [x] 文档顶栏含「历史版本」图标按钮（`aria-expanded` 同步抽屉）且「…」菜单不再含该项；编辑态常驻工具条可切段落样式、插列表 / 引用 / 分割线 / 代码块、显示激活态，保存后阅读态正确渲染。
- [x] 新文案全部进 `docsCopy.ts`（含 `docsCopy.test.ts` REQUIRED 校验）；样式只用 tokens 变量并写入 `docs.css`；新本机偏好仅入 `local_meta`。
- [x] 单测：`kbView` / `prefs` / `keys` / `toolbar` / `docsCopy` 通过；E2E：`docs-tree`、`docs-history`、`docs-editor`、`docs-assets`、`docs-writing` 通过；`pnpm verify` 通过；`verify:guards` 行数基线未涨（`WysiwygEditor` 398 ≤ 400、`DocsOverview` 363、`KbHome` 195）。

## 涉及文件（预期）

`apps/web/src/domain/docs/{kbView,keys,prefs,toolbar}.ts`（含测试）、`apps/web/src/design/docsCopy.ts`（含测试）、`apps/web/src/components/docs/{DocsOverview,DocsPinnedStrip,KbHome,KbDirList,KbToc,KbPage,DocsRail,DocPage,DocToolbar}.tsx`、`apps/web/src/components/docs/editor/{DocEditor,EditorToolbar,WysiwygEditor,blockCommands,toolbarState}.ts(x)`、`apps/web/src/styles/docs.css`、`e2e/docs-{tree,history,editor}.spec.ts`、`docs/design/{knowledge-base-optimization,knowledge-base-docs}.md`、`docs/README.md`。

## 估时 / 风险

中等。已知风险：Chrome / Safari 桌面端可能把 `⌘J` 绑定到下载页，当前用 `preventDefault` 拦截并在 E2E 用 `ControlOrMeta+j` 验证，真机若被拦截按方案退路处理（不引入第二个全局键）；首页折叠组因目录为平铺 `<ol>` 未加 `aria-controls`（以 `aria-expanded` + `aria-label` 表达状态）；统计口径浮层用容器 blur + Esc 自行实现，未复用 `useMenuPopover`。

## 实际改动与偏差

按设计文档 P0 五项落地：总览紧凑常用条与卡片减负、首页目录即首页与统计 ⓘ、首页头操作收口、⌘J 库内搜索、顶栏历史前置与常驻格式工具条。
偏差：首页折叠组以 aria-expanded + aria-label 表达（目录为平铺 ol 未加 aria-controls）；统计口径浮层用容器 blur + Esc 自实现，未复用 useMenuPopover；未做 P0-5 验收里的 10 万字文档性能基准与 axe 扫描。
验证：pnpm check 与 pnpm verify 通过，文档系列 E2E 16 条通过；⌘J 在真实 Chrome / Safari 是否被拦截未实测。
