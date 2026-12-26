# M109-01 · 文档选区浮条提示优化：平台键帽与 Markdown 语法

档位：M
何时读我：改文档选区浮条按钮（`EditorOverlays` / `ToolbarTip`）、提示文案（`docsCopy`）或 `domain/docs/toolbarHints.ts` 时。上游：用户反馈截图（选区浮条仅原生 `title`「下划线」）与参考图（深色气泡：动作名 + 键帽 + Markdown 语法）。

## 目标
选区浮条按钮改用自绘提示气泡：第一行动作名 + 当前平台键帽（macOS ⌘ / ⌥，Windows·Linux Ctrl / Alt），第二行 Markdown 语法示例；悬停与键盘 focus-visible 显示，触屏无 hover 时隐藏键帽；不改变按钮可访问名称、点击与菜单行为。

## 非目标
不改任何格式命令 / 编辑器命令 / 快捷键绑定与快捷键速查目录；不改 AI 入口（问 AI / AI 改写）与顶栏按钮；不新增依赖、协议或存储改动。

## 视觉目标（UI / 样式卡必填）
- 参考图：用户提供的第二张截图（AppFlowy 风格深色气泡：`下划线 [⌘] [U]` + `Markdown: ~文本~ 空格`）。
- 要点：① 墨色底 + 纸色字的紧凑气泡，底部小箭头指向按钮，悬停淡入上移；② 首行动作名与分键帽（等宽小方键），次行弱化字色 + 等宽语法示例；③ 浅/深主题自动反转（`--ink` / `--bg`），首尾按钮气泡贴边对齐不溢出，`prefers-reduced-motion` 关闭过渡。

## 验收标准（可测）
- [x] 选区浮条 8 个格式按钮与段落样式按钮悬停时出现提示气泡：显示动作名，有快捷键的显示当前平台键帽（mac `⌘`/`⌥`、Windows·Linux `Ctrl`/`Alt`），无快捷键不显示键帽
- [x] Markdown 行按真实语法显示（加粗 `**文本**`、删除线 `~~文本~~`、斜体 `*文本*`、下划线 `<u>文本</u>`、链接 `[文本](网址)`、行内代码 `` `文本` ``），无 Markdown 的按钮不显示该行
- [x] 平台区分：`MacIntel` 与 `Win32` 下提示键帽不同（单测 + E2E 双平台）；触屏 / 无 hover 设备隐藏键帽；按钮可访问名称与点击 / 菜单行为不变（现有 E2E 通过）
- [x] 键盘 focus-visible 可见提示；提示 `pointer-events: none` 不挡点击；浅 / 深主题与 1440 / 390 宽截图自评通过，无横向溢出
- [x] `pnpm check`、相关 E2E 与 `pnpm verify` 全绿

## 涉及文件（预期）
`domain/docs/toolbarHints.ts`（新）+ `toolbarHints.test.ts`（新）、`design/docsCopy.ts`、`components/docs/editor/ToolbarTip.tsx`（新）、`EditorOverlays.tsx`、`styles/docs/editor-tooltips.css`（新）、`styles/docs.css`、`e2e/docs-editor-inline-format.spec.ts`、`docs/design/visual-system.md`、本卡与索引、`CHANGELOG.md`。

## 规模 / 风险
约 9 文件 / 约 260 行。风险：新 CSS 不得出现零散 px；tooltip 不能引起窄屏横向滚动；删掉原生 `title` 后依赖可访问名称的 E2E 仍须通过。

## 验收证据
- 单测：`apps/web/src/domain/docs/toolbarHints.test.ts` 2 例（mac `⌘`/`⌥` vs Windows `Ctrl`/`Alt` 键帽；六项 Markdown 语法与无快捷键 / 无 Markdown 空值）。
- E2E：`e2e/docs-editor-inline-format.spec.ts` 新增「选区浮条按钮提示（M109-01）」通过（mac 下划线 `⌘ U` + `<u>文本</u>`、删除线 `⌘ ⌥ X`、清除格式无键帽无 Markdown、`pointer-events: none`、`focus-visible` 可见；Windows 下加粗 `Ctrl B` 与 390 宽清除格式气泡不溢出、`scrollWidth ≤ 390`；触屏 `hover: none` 隐藏键帽保留 Markdown）；同文件 4 例与 `docs-editor-block-handle.spec.ts` 9 例串行全过。
- 截图（`.screenshots/m109-01/`）：`desktop-light-underline` / `desktop-dark-strike` / `desktop-light-win-bold` / `mobile-light-clear`。自评：深色气泡 + 箭头贴按钮上方居中；动作名与分键帽一行、Markdown 行弱化；深色主题反转为纸色气泡仍清晰；390 宽末尾按钮气泡贴右不溢出且工具栏换行不裁切。
- 质量门：`pnpm check` 全绿；`pnpm verify:guards` OK；`pnpm verify` VERIFY_OK（9.9s）。

## 实际改动与偏差


选区浮条样式 / 颜色 / 清除格式 / 行内格式统一由 `ToolbarTip` 包裹并移除原生 `title`（`aria-label` 不变），新增 `toolbarHints` 纯函数按 `platformFromNavigator` 渲染键帽；新增 `editor-tooltips.css`（零散 px 0）。下划线 Markdown 沿用本应用真实存储语法 `<u>文本</u>`，不照搬参考图的 `~文本~`。
选区浮条格式按钮改为自绘提示气泡：显示动作名 + 按平台区分键帽（macOS ⌘/⌥，Windows·Linux Ctrl/Alt）+ 真实 Markdown 语法；悬停与 focus-visible 显示，触屏隐藏键帽，390 宽不溢出。
