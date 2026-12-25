# M93-01 · 编辑态语雀式块首胶囊、块菜单与选区浮条样式菜单

档位：L
何时读我：实现或调整文档编辑态块首手柄、块菜单、块高亮、选区浮条样式菜单与块类型切换时。上游：[文档主方案](../../design/knowledge-base-docs.md) §3.4 / §8.3；依赖：M88-03、M90-01；参考截图：块首胶囊（类型图标 + 六点拖拽柄）、块菜单（类型网格 / 缩进 / 剪切·复制·删除 / 在下方添加）、选区浮条（类型图标下拉 + 行内格式）。

## 目标
把编辑态块操作与选区工具条对齐参考截图：块首改为「当前块类型图标 + 六点拖拽柄」单个圆角胶囊并高亮当前块；点击胶囊打开完整块菜单（T / H1–H5、有序 / 无序 / 任务 / 代码块 / 引用、缩进子菜单、剪切 / 复制 / 删除、在下方添加子菜单）；选区浮条左端为类型图标 + 下箭头，样式下拉含正文 / H1–H5 / 有序 / 无序 / 任务 / 代码块 / 引用（带图标与勾选），行内格式按钮显示激活态。所有结构修改一步可撤销，Markdown 仍为唯一事实源。

## 非目标
不改协议 / schema / 同步 / 阅读态；不新增运行时依赖；不做评论（ADR-0049 永久不做）；不引入下划线 `<u>` / 高亮 `==` / 行内公式 `$…$`（保真契约 ADR-0052 下会强制源码模式），浮条不放假按钮（E4）。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 纯逻辑：顶层块类型推导（可切换 / 可缩进）、块类型面板元数据（11 类，顺序与文案同源）、样式菜单选项扩展 | `domain/docs/blockKind.ts(+test)`、`domain/docs/blockPalette.ts`、`editor/selectionBar.ts(+test)` | vitest：标题层级 / 任务 / 表格不可转 / 选项 11 项 | — |
| 2 | 块类型切换与缩进：列表提升与包裹（标题 / 正文 / 引用 / 代码块与列表互转、任务两步转）、增加 / 减少缩进、单块选区定位 | `editor/blockTurnInto.ts`、`editor/blockTransactions.ts`（下方插入、整块选区） | 单测 + E2E（正文↔H2↔有序→无序→任务→引用→代码块→正文） | 1 |
| 3 | 块首胶囊与块高亮：单按钮「类型图标 + 六点柄」，点按开菜单、拖拽重排保留；当前块浅底高亮（视口覆盖层 `.docs-block-active-bg`，不改 PM DOM） | `editor/BlockHandle.tsx`、`editor/blockHandleGeometry.tsx`、`editor/BlockTypeGlyph.tsx`、`styles/docs/editor-blocks.css` | E2E：胶囊可见与高亮、拖拽仍一步撤销 | 1 |
| 4 | 块菜单：类型网格 + 缩进子菜单 + 剪切 / 复制 / 删除 + 在下方添加子菜单 + 上移 / 下移；键盘 ↑↓←→ / Enter / Esc / 外点；复制写三 MIME、剪切=复制后删块；窄屏内联子菜单按余高滚动 | `editor/BlockMenu.tsx`（替换 `BlockHandleMenus.tsx`）、`editor/BlockHandle.tsx`、`WysiwygEditor.tsx`（块序列化）、`ui/Menu.tsx`（`MenuSubTrigger` 支持 disabled） | E2E：换类型、缩进、复制 / 剪切 / 删除与 ⌘Z、在下方添加、键盘与 390 | 2, 3 |
| 5 | 选区浮条：左端类型图标 + 下箭头；样式下拉 11 项带图标与勾选；B / S / I / 链接 / `</>` 接入 mark 激活态（`aria-pressed` + `.is-active`） | `editor/EditorOverlays.tsx`、`editor/WysiwygEditor.tsx`、`editor/WysiwygOverlays.tsx`、`editor/EditorIcons.tsx`、`styles/docs/editor-blocks.css` | E2E：样式下拉切列表 / 任务 / 引用、激活态、Esc 只关菜单、axe | 1, 2 |
| 6 | 文案 / 文档 / E2E 迁移与质量门：`docsCopy` 补块菜单键，设计文档 §3.4 / §8.3 同步，`docs-editor-block-handle` 重写并跑相关 E2E、`pnpm verify` | `docsCopy.ts(+test)`、`docs/design/knowledge-base-docs.md`、`e2e/docs-editor*.spec.ts` | `pnpm verify` + E2E + 截图 | 1–5 |

## 验收标准（可测）
- [x] 块首为单个圆角胶囊（类型图标随块变化 + 六点柄），当前块浅底高亮；移出 / 滚动隐藏（E2E + 截图）
- [x] 点胶囊打开块菜单：类型网格（T / H1–H5 / 有序 / 无序 / 任务 / 代码块 / 引用）可切换目标块类型且 Markdown 正确（E2E）
- [x] 块菜单「缩进」子菜单可增加 / 减少缩进；「剪切 / 复制 / 删除」正确（复制三 MIME、剪切一步 ⌘Z 恢复）；「在下方添加」插入所选块类型（E2E）
- [x] 拖拽胶囊仍可重排（落点线、一步撤销、保存保持）；键盘 ↑↓←→ / Enter / Esc / 外点与 390 窄屏可用，axe 0 serious/critical（E2E）
- [x] 选区浮条左端为类型图标 + 下箭头，样式下拉含 11 项（正文 / H1–H5 / 有序 / 无序 / 任务 / 代码块 / 引用）并勾选当前项；切列表 / 任务 / 引用生效（E2E）
- [x] 行内 B / S / I / `</>` 有激活态且可切换；Esc 只关菜单不退出编辑；点浮条外收起（E2E）
- [x] `pnpm verify` 全绿；相关 E2E 通过；截图留存（1440 浅 / 深、390）

## 验收证据（L 档必填）

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/blockKind.test.ts src/components/docs/editor/selectionBar.test.ts src/design/docsCopy.test.ts` → 3 文件 9 通过（类型推导 / 表格不可转 / 面板 11 项顺序、样式选项 11 项、块菜单文案键）。
- 质量门：`pnpm check` 通过（全包 typecheck + 单测 + oxlint 0 errors）；`pnpm verify` 全绿（守卫 / 测试 / 构建 / 预算 / 文档事实）。
- E2E：`e2e/docs-editor-block-handle.spec.ts` 9 用例全过（胶囊类型图标 T→H1、覆盖层高亮跟随与移出/滚动隐藏、块菜单 11 项单选 + 键盘 Enter/Esc/外点 + 保存 h2、类型互转链 正文→有序→无序→任务→引用→代码块→正文、在下方添加 + 键盘 End/Enter 下移 + 上移 + 复制剪贴板 + 剪切/删除与 ⌘Z、缩进增加/减少、拖拽重排/落点线/一步 ⌘Z/保存重载、Esc 取消拖拽、390 窄屏溢出 0 与 axe 0 serious、选区浮条样式下拉切无序/任务/引用 + B 激活态）。
- 回归：同批 `docs-editor` / `docs-editor-polish` / `docs-editor-refs` / `docs-editor-block-parity` / `docs-writing` 共 35 通过；`docs-edit-entry-chrome` / `docs-history` / `docs-assets` / `docs-import` / `docs-polish` / `docs-overview` / `docs-tree` / `menu-submenus` 共 27 通过。
- 截图（1440 浅 / 深、390）：`/tmp/m93-light-1440.png`（胶囊+高亮）、`/tmp/m93-menu-light-1440.png`（块菜单）、`/tmp/m93-sel-light-1440.png`、`/tmp/m93-style-menu-light-1440.png`（选区浮条+样式菜单）、`/tmp/m93-menu-dark-1440.png`、`/tmp/m93-style-menu-dark-1440.png`、`/tmp/m93-menu-light-390.png`、`/tmp/m93-submenu-light-390.png`。
- 实际改动与偏差：块高亮改为视口覆盖层 `.docs-block-active-bg` 绘制（不在 ProseMirror 顶层节点加 class——PM DOMObserver 会因 class 变更重建该节点，导致悬停抖动与操作错块）；选区命令执行后浮条定位延到微任务按最新 `view.state` 计算（修复切列表使文档变长时旧 state 解析越界导致浮条消失）；窄屏内联子菜单按主菜单剩余视口高度限高并内部滚动；浮条/块菜单不含下划线、高亮、行内公式与评论（见非目标）。

## 涉及文件（预期）
`apps/web/src/domain/docs/{blockKind.ts(+test),blockPalette.ts}`、`apps/web/src/design/docsCopy.ts(+test)`、`apps/web/src/components/docs/editor/{blockTurnInto.ts,blockSerialize.ts,blockTransactions.ts,BlockHandle.tsx,BlockMenu.tsx,blockHandleGeometry.tsx,BlockTypeGlyph.tsx,EditorOverlays.tsx,EditorIcons.tsx,WysiwygEditor.tsx,WysiwygOverlays.tsx,selectionBar.ts(+test)}`、`apps/web/src/components/ui/Menu.tsx`、`apps/web/src/styles/docs/editor-blocks.css`、`e2e/docs-editor{,-block-handle}.spec.ts`、`docs/design/knowledge-base-docs.md`、`CHANGELOG.md`

## 规模 / 风险
约 20 文件 / 900–1200 行（含测试与 E2E）。风险：列表与标题 / 引用 / 代码块互转依赖 Milkdown 列表命令（任务列表需先转无序再 toggle，当前类型同目标时 no-op 防误反解）；块序列化复制不破坏 `preserveSource`；`BlockHandle` 已 397 行须拆分新模块守住 400 行守卫；E2E 需整体迁移到新 DOM。

## 实际改动与偏差

编辑态块首改为「类型图标 + 六点拖拽柄」胶囊并高亮当前块；点胶囊打开完整块菜单（类型网格、缩进、剪切 / 复制 / 删除、在下方添加、上移 / 下移）。
选区浮条左端改为类型图标下拉，样式菜单扩为 11 项带图标与勾选，行内 B / S / I / </> 带激活态。
修复换列表后选区浮条消失与悬停块高亮导致节点重建的问题，保留拖拽重排与 390 窄屏可用。
