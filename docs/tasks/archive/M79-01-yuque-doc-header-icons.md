# M79-01 · 知识库文档页头部语雀化与彩色图标系统
档位：M
何时读我：实现/评审知识库文档页头部布局与知识库/文档/标签预设图标外观时。上游：[knowledge-base-docs.md](../../design/knowledge-base-docs.md) §10、[visual-system.md](../../design/visual-system.md)；依赖：M76-01。

## 目标

按语雀文档页头部参考把文档页顶区重排为两行，并把 48 个预设图标统一渲染为语雀风「彩色圆角方块 + 白色矢量图形」：

1. **两行头部**：第一行为面包屑「知识库图标 › 知识库名（+ 祖先路径）」；第二行为「文档图标 + 粗体标题 + 右侧操作（置顶 / 历史 / 编辑 / 更多）」，编辑态只保留第一行。
2. **左栏顶部同步**：知识库切换器改为「圆角方块图标 › 知识库名」，保留返回总览按钮与切换菜单。
3. **图标系统**：不改变 48 个预设的 emoji 存储值与白名单（协议/数据兼容），新增 `PresetIcon` 把预设渲染为彩色圆角方块 + 白色线性图形（未知值降级为中性方块）；知识库 / 文档 / 标签界面与图标选择器统一使用。
4. **可访问性**：按钮可访问名称、菜单语义、焦点环与对比度不回退（白色图形在色块上 ≥ 3:1）。

## 非目标

不改协议、schema、迁移、路由与运行时依赖；不复制语雀品牌 Logo；不新增分享/公开可见性（参考图中的地球/下拉为语雀权限控件，本应用不引入空操作图标）；不改首屏预算与编辑器保真。

## 验收标准（可测）

- [x] 文档页阅读态头部分两行：第一行知识库图标 + › + 知识库名（可点回首页，多级祖先仍可点），第二行文档图标 + 标题 + 右侧操作；编辑态不渲染第二行且 `.docs-toolbar` 专注模式隐藏回归
- [x] 左栏顶部为圆角方块知识库图标 + › + 知识库名，返回总览按钮仍可点；切换菜单仍正常开合
- [x] `PresetIcon` 覆盖 `DOC_ICONS` 全部 48 项（单测），未知值走中性降级；`IconPicker`、文档图标触发、左栏切换器、首页头、总览卡片/常用条、文档树/全部文档均渲染彩色方块图形
- [x] 浅色 / 深色 / 390px 窄屏截图人工复核无溢出、无对比度回退
- [x] `pnpm check`、`pnpm verify`、文档系列 E2E（docs-tree / docs-polish / docs-writing / docs-editor / docs-history）通过

## 验收证据

- 验收 1：`DocToolbar` 拆为 `.docs-toolbar-crumb`（`PresetIcon 22` + `IconChevron` + 知识库名，多级祖先保留首/末与 `…`）与 `.docs-title-row`（`DocIconPicker` 38px + `h1` + 置顶/历史/编辑/更多）；`editing` 为真时只渲染第一行。`pnpm test:e2e` 的 `docs-tree.spec.ts`、`docs-polish.spec.ts`、`docs-writing.spec.ts`（专注模式隐藏 `.docs-toolbar`）、`docs-editor.spec.ts`、`docs-history.spec.ts` 全部通过（24/24）；截图 `.screenshots/m79-01/docs-light-1440.png`、`docs-edit-1440.png`（1440×900 浅色）。
- 验收 2：`DocsRail` 顶部触发按钮改为 `PresetIcon 22` + `IconChevron 11` + `.docs-kb-switcher-name`；切换菜单项图标同为 `PresetIcon 26`；返回按钮保留原 `aria-label`。E2E `docs-tree.spec.ts:328` 返回总览与菜单开合用例通过；截图 `.screenshots/m79-01/docs-light-1440.png`（1440×900 浅色）。
- 验收 3：`presetGlyphs.test.ts` 断言 `DOC_ICONS.length === 48` 且每项有图形、未知值回退 `PRESET_FALLBACK`（2/2 通过）；`tokens.test.ts` 新增色块白字 ≥4.5:1 与 `tokens.css` 同名变量校验（通过）；`IconPicker`、文档图标触发、左栏切换器/菜单、`KbHome`、`DocsOverview`/`DocsPinnedStrip`、`DocsTree`/`DocsFlatList`、`TagTree`/`TagSortDialog` 均接入 `PresetIcon`；`docs-tree.spec.ts:351` 48 图标用例、`tag-sort.spec.ts:67` 图标选择器用例通过；截图 `.screenshots/m79-01/icon-picker-1440.png`、`kb-home-1440.png`。
- 验收 4：实拍 `.screenshots/m79-01/docs-light-1440.png`、`docs-dark-1440.png`（1440×900 深色）、`docs-mobile-390.png`（390×844 浅色）人工复核：两行头部对齐、390px 下操作换行右对齐、无横向溢出；`pnpm verify:ux` 色板对比度通过。
- 验收 5：`pnpm check` 输出 `Tasks: 12 successful, 12 total` + oxlint `0 warnings 0 errors`；`pnpm test:e2e docs-tree docs-polish docs-writing docs-editor docs-history tag-sort` → `24 passed (33.4s)`；`pnpm verify` → `VERIFY_OK（共 6.1s）`。

## 涉及文件（预期）

`apps/web/src/components/ui/{PresetIcon.tsx,presetGlyphs.ts,presetGlyphs.test.ts}`、`apps/web/src/components/ui/IconPicker.tsx`、`apps/web/src/components/docs/{DocToolbar,DocPage,DocIconPicker,DocsRail,KbHome,DocIconPicker,DocsOverview,DocsPinnedStrip,DocsTree,DocsFlatList}.tsx`、`apps/web/src/components/{TagTree.tsx}`、`apps/web/src/styles/{tokens.css,docs.css,sidebar.css,base.css}`、`apps/web/src/design/tokens.ts`、`apps/web/src/design/tokens.test.ts`、`docs/design/knowledge-base-docs.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 16 个文件；风险：`DocPage.tsx` / `DocsRail.tsx` 行数接近 400 行基线（拆出图标组件、只做小幅改动），`docs-tree.spec.ts` 断言文档图标按钮文本为 emoji（保留视觉隐藏 emoji 文本兼容可访问名称）。

## 实际改动与偏差

改动：文档页头部改为语雀两行（知识库图标+›+名称面包屑；文档图标+标题+置顶/历史/编辑/更多同行），编辑态只留面包屑；左栏顶部切换器同步为彩色方块图标+›+名称；新增 PresetIcon/presetGlyphs 把 48 个 DOC_ICONS 预设（存储值不变）统一显示为彩色圆角方块+白色矢量图形，未知值中性降级，覆盖 IconPicker、文档图标触发、左栏、首页、总览/常用条、文档树/全部文档、标签树/排序弹窗，自定义标签字符仍纯文本；新增 --icon-tone-* 令牌（白字对比度 ≥4.5:1）与单测。偏差：参考图中的地球/下拉为语雀公开可见性控件，本应用无对应能力，按非目标不引入空操作图标；上传的参考图未落库，验收截图另存 .screenshots/m79-01/（被 .gitignore 忽略）。
