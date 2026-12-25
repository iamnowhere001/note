# M85-01 · 快捷键速查重构：文档笔记快捷键补全、场景化检索与「按一下试试」

档位：L

何时读我：改快捷键速查、快捷键目录（`domain/shortcuts/`）或文档内快捷键入口时。上游：`docs/design/knowledge-base-docs.md` §8.3、ADR-0052；依赖：M68-02 / M68-04 / M71-01。

## 背景与痛点
- 速查表只有 6 行（全局 3 + 编辑与输入 3）；知识库文档已有 15+ 个键（`E`、`⌘Enter`、`⌘B/I/E`、`⌘K`、`⌘F`、`⌘⌥F`、`⌘⇧F`、`⌃⌘T`、`⌘.`、`⌘J`、`Esc`），加上目录树、搜索弹层、每日回顾、桌面端快捷记录，全部不在速查里。
- 速查是 `SettingsShortcuts.tsx` 里的手写数组，与 `useShortcuts.ts` / `domain/docs/keys.ts` / `RichEditor` / `ReviewView` 各自硬编码，必然漂移；没有「文档新增键 → 速查漏项」的防线。
- 「全局 / 编辑与输入」二分过粗：文档键按页面与模式生效，用户的问题是「我在文档里能用哪些键」；Windows 的专注 / 打字机 / 段落聚焦键位（`Ctrl+Shift+Enter` / `Alt+Shift+T` / `Ctrl+Shift+F`）与 macOS 不同，速查完全不体现。
- 设计文档承诺的「文档『更多』给一个跳转项」未落地；桌面端换键是原生下拉，与纸 · 墨 · 金视觉不统一。
- 顺带发现：`DocsTree` 只认 `e.key === 'Delete'`，macOS 主删除键发的是 `Backspace`（要按 Fn+Delete 才触发）——速查若写 `Delete`，在 Mac 上不成立。

## 目标
1. 单一事实来源 `domain/shortcuts/catalog.ts`：按场景分组 + 平台键位（mac / win）+ 别名；导出格式化、筛选与「按键 → 行」匹配纯函数；单测断言目录覆盖 `domain/docs/keys.ts` 全部文档意图且键位能被 `resolveDocsKey` 回解为同一意图。
2. 设置 › 快捷键重做为场景化速查：粘性筛选栏（关键词搜索 + 场景 chips +「按一下试试」按键捕获）、场景分组（全局 / 记录与卡片 / 搜索 / 每日回顾 / 知识库 · 目录 / 知识库 · 文档 / 知识库 · 文档编辑 / 桌面端）、平台键帽与等价键「或」语法、语义化键帽与读屏标签、匹配计数与空态、桌面端换键预设键帽单选面板。
3. 入口：文档「更多」菜单加「快捷键速查」直达 `#/settings/shortcuts`，专注模式 / 打字机项右侧显示当前平台键帽；目录树删除键兼容 macOS 主删除键（Backspace，重命名输入框内不误触）。
4. 文档同步：`docs/design/knowledge-base-docs.md` §8.3 补速查入口与平台键位说明；CHANGELOG 记用户可感知条目。

## 非目标
不新增全局快捷键（保持 ADR-0052：`⌘/` 仍是新建笔记，不做速查浮层）；不改 `useShortcuts.ts` / `domain/docs/keys.ts` 的触发语义（只做展示与目录层）；不做全键自定义改键（桌面端快捷记录仍只用 `CAPTURE_SHORTCUT_PRESETS` 四个预设，不改 Tauri 壳）；不引新依赖；不改非快捷键设置的样式与文案。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 快捷键目录单一事实来源与平台适配：分组 / 行 / 别名 / 平台键位、格式化、筛选、按键事件匹配 | 新增 `domain/shortcuts/catalog.ts` + `catalog.test.ts` | 单测：覆盖全部 `DocsKeyIntent` 且 `resolveDocsKey` 回解一致；mac 键帽（`⌘` `⌃` `⌥` `⇧`）与 win 键帽（专注 `Ctrl+Shift+Enter`、打字机 `Alt+Shift+T`、段落聚焦 `Ctrl+Shift+F`）；搜索 `查找` / `⌘F` / `cmd+f` / `ctrl+f` 命中，不误伤 | — |
| 2 | 设置 › 快捷键页重构（不含桌面端换键）：粘性筛选栏、场景 chips、场景卡片、键帽组件、计数 / 空态 / 清除；文案入 `settingsCopy.ts`；样式入 `settings.css` | 重写 `components/SettingsShortcuts.tsx`（超行则拆 `components/shortcuts/`）、`design/settingsCopy.ts`、`design/copy.test.ts`、`styles/settings.css` | 单测（筛选与文案键）；E2E：文档键与分组可见、关键词搜索、空态、chips 过滤 | 1 |
| 3 | 「按一下试试」按键捕获：监听态、事件归一化、命中高亮并滚入视野、未命中提示、Esc 退出（不关设置弹窗）、reduced-motion | `SettingsShortcuts*.tsx` / `components/shortcuts/`、`settings.css`、`catalog.ts` | 单测：事件归一化（`⌘⇧X`、单键 `E`、纯修饰键忽略、IME）；E2E：点按后按 `⌘F` 命中「查找」、未收录键出提示、Esc 退出且弹窗仍开 | 2 |
| 4 | 桌面端分组：快捷记录 4 个预设改键帽单选（保留冲突提示与失败保留原值）、语音便签开关保持；网页版不渲染桌面端分组且保留 `PLATFORM_COPY.scWebGlobalHint` | `SettingsShortcuts*.tsx`、`settingsCopy.ts`、`settings.css` | E2E（mock Tauri）：预设可选并调用 `set_capture_shortcut`、失败提示；网页版无桌面分组且原提示语仍在 | 2 |
| 5 | 文档入口与菜单键帽：文档「更多」加「快捷键速查」(`#/settings/shortcuts`)；专注 / 打字机项右侧显示当前平台键帽；目录树删除兼容 `Backspace`（输入态 stopPropagation 不误触） | `components/docs/DocPage.tsx`、`DocToolbar.tsx`、`DocsMenu.tsx`、`DocsTree.tsx`、`design/docsCopy.ts`、`styles/docs.css`（如需） | E2E：文档更多 → 快捷键落到快捷键分区，关闭设置回到原文档；菜单项显示键帽；目录树 `Backspace` 弹内联确认、重命名输入 `Backspace` 正常删字 | 1 |
| 6 | 收尾：文档 §8.3 更新、CHANGELOG、截图证据（浅 / 深、桌面宽 / 窄屏、reduced-motion）、`pnpm verify:full` | `docs/design/knowledge-base-docs.md`、`CHANGELOG.md`、`e2e/shortcuts.spec.ts` | 相关 E2E 实跑 + `pnpm verify` + `pnpm verify:full` 全绿；axe 0 serious/critical | 1–5 |

## 验收标准（可测，每条须能指向证据）
- [x] `catalog.test.ts`：目录覆盖全部 `DocsKeyIntent` 且 `resolveDocsKey` 回解一致；mac / win 键帽、搜索、事件匹配纯函数用例全绿
- [x] 设置 › 快捷键按场景展示全局 / 记录与卡片 / 搜索 / 每日回顾 / 知识库 · 目录 / 知识库 · 文档 / 知识库 · 文档编辑（+ 桌面端）全部快捷键；网页版不出现桌面端分组且保留网页版提示
- [x] 搜索（功能名 / 键帽 / `cmd+f`）与场景 chips 实时过滤，无结果有空态与清除入口
- [x] 「按一下试试」：命中高亮并滚入视野、未命中提示、Esc / 再点退出、纯修饰键与 IME 不影响
- [x] 桌面端 4 个快捷记录预设键帽单选可用，调用 `set_capture_shortcut` 失败时保留原值并提示；语音开关保留
- [x] 文档「更多」→「快捷键速查」进入设置快捷键分区，关闭后回到原文档；菜单内专注 / 打字机项显示当前平台键帽；目录树 `Backspace` 删除确认且重命名输入不误触
- [x] 截图证据：浅色 / 深色、桌面宽 / 窄屏、reduced-motion（命中高亮不做动效）、空态；axe 0 serious/critical
- [x] 相关 E2E（`shortcuts.spec.ts`、`settings-platform.spec.ts`、`docs-tree.spec.ts`、`docs-writing.spec.ts`）全绿；`pnpm verify` 与 `pnpm verify:full` 全绿

## 验收证据
- 单测：`pnpm --filter @note/web exec vitest run src/domain/shortcuts/catalog.test.ts src/domain/prefs/shortcutPrefs.test.ts src/design/copy.test.ts src/design/copyBoundary.test.ts` → 4 文件 40 用例通过；`catalog.test.ts` 18 例含「domain/docs/keys.ts 的每个意图都出现在目录里」（类型级穷举）与「目录里每条文档键位在 mac 与 Windows 上都被 resolveDocsKey 解析回同一意图」、平台键帽 / 多词 AND / 单字母只按实键 / IME 与纯修饰键忽略 / 事件签名匹配。
- E2E（`pnpm exec playwright test --config e2e/playwright.config.ts <spec>`）：`e2e/shortcuts.spec.ts` 6 passed（网页版分组 + 搜索「共 1 项」+ chips + 空态清除；「按一下试试」⌘F 高亮「查找」、未收录组合提示、Esc 退出；桌面 mock 4 个键帽单选 + `set_capture_shortcut` 调用 + 失败保留原值提示；axe 默认/空态/捕获态 0 serious/critical；文档「更多」→ 快捷键速查 → 关闭回原文档、专注/打字机显示当前平台键帽、目录树 Backspace 弹确认、重命名输入 Backspace 只删字）；`e2e/settings-platform.spec.ts` 2 passed（网页版提示语仍在、桌面端无下载引导）；`e2e/a11y.spec.ts` 2 passed（设置 pane 扫描已含「快捷键」）；`e2e/docs-tree.spec.ts` 8 passed；`e2e/docs-writing.spec.ts` 3 passed。
- 截图（`.screenshots/m85-01/`，1440×900 与 390×844）：`shortcuts-desktop-light.png` / `shortcuts-desktop-dark.png`（场景分组、平台键帽、底部说明）；`shortcuts-mobile-light.png`（窄屏键帽与带说明行折行）；`shortcuts-empty-desktop-light.png` / `shortcuts-empty-desktop-dark.png` / `shortcuts-empty-mobile-light.png`（空态与清除）；`shortcuts-probe-hit-desktop-light.png` / `shortcuts-probe-hit-desktop-dark.png` / `shortcuts-probe-hit-reduced-motion.png`（命中行淡金高亮 + 左缘竖条，吸顶筛选栏实色无透字，reduced-motion 下无动画）；`docs-more-menu.png`（更多菜单「快捷键速查」与专注 `⌘.` / 打字机 `⌃⌘T` 键帽）。
- 命令结果：`pnpm check` → 12 tasks successful、oxlint 0 warnings / 0 errors；`pnpm verify` → `VERIFY_OK`（guards / check / test:sync / test:contract / build / test:coverage / verify:budget 全绿）；`pnpm verify:full` → `VERIFY_FULL_OK`（165 passed / 2 skipped，含 `shortcuts.spec.ts`、`a11y.spec.ts`、`docs-tree.spec.ts`、`docs-writing.spec.ts`、`visual.spec.ts`）。
- 备注：`pnpm verify:full` 第一次运行时撞上同一工作区并行进行的 M86-01 菜单子菜单改动（`menu-submenus.spec.ts` 窄屏用例暂态失败）与 `docs-polish.spec.ts` 一次并行波动；对方修好后复跑 `VERIFY_FULL_OK`，本卡未改这些文件。

## 涉及文件（预期）
- 新增 `apps/web/src/domain/shortcuts/catalog.ts`、`catalog.test.ts`、`apps/web/src/components/shortcuts/*`（按需）、`e2e/shortcuts.spec.ts`
- 修改 `apps/web/src/components/SettingsShortcuts.tsx`、`design/settingsCopy.ts`、`design/copy.test.ts`、`styles/settings.css`
- 修改 `apps/web/src/components/docs/DocPage.tsx`、`DocToolbar.tsx`、`DocsMenu.tsx`、`DocsTree.tsx`、`design/docsCopy.ts`、`styles/docs.css`（如需）
- 文档 `docs/design/knowledge-base-docs.md`、`docs/tasks/README.md`、`CHANGELOG.md`

## 实际改动与偏差


- 新增 `apps/web/src/domain/shortcuts/catalog.ts` 及其 `catalogData.ts`（8 组目录、平台键位覆盖、场景清单）/ `catalogFormat.ts`（键帽与读屏文案）/ `catalogMatch.ts`（筛选与事件签名匹配）与 `catalog.test.ts`；对外统一从 `catalog.ts` 再导出。
- 新增 `apps/web/src/components/shortcuts/ShortcutKeycaps.tsx`（键帽 + 等价键「或」）、`useShortcutProbe.ts`（捕获阶段监听、Esc 退出、忽略纯修饰键与 IME）、`ShortcutPresetPicker.tsx`（原生 radio + 键帽，默认项带「默认」标）。
- 重写 `apps/web/src/components/SettingsShortcuts.tsx`：粘性筛选栏（搜索 + 清除、按一下试试、场景 chips、状态条）、场景卡片、命中高亮与滚入视野（reduced-motion 用 auto）、桌面端快捷记录预设单选与冲突失败提示、语音便签组保持；`SettingsPrimitives.tsx` 的 `SettingsRow` 增 `rowId`（`data-shortcut-row`）；`design/settingsCopy.ts` 增删 `sc*` 文案与 `scResultCount` / `scProbeHit` / `scProbeMiss`；`domain/prefs/shortcutPrefs.ts` 增 `acceleratorTokens`（旧导出保留）。
- `apps/web/src/styles/settings.css`：旧 `.settings-keys` 块替换为 `.sc-*` 样式。筛选栏吸顶用实色 `var(--bg)` + 纸纹（半透明 + 模糊会透出滚动到栏后的行文字重影），`top: -20px` 与负 margin 抵消，背景从 scrollport 顶边盖起；带说明的行加 `is-mobile-stack`，窄屏折成上下两段。
- 文档入口：`design/docsCopy.ts` 增 `docsShortcuts`；`DocPage.tsx` 的「更多」菜单加「快捷键速查」项（`IconKeyboard`，`#/settings/shortcuts`，关闭设置回原文档），专注 / 打字机项 `meta` 取 `shortcutRowText(findShortcutRow(...), platform)`；`DocsTree.tsx` 行键处理接受 `Backspace`（仅 `e.target === e.currentTarget`，重命名输入框已 stopPropagation）。
- 文档与测试：`docs/design/knowledge-base-docs.md` §8.3 更新；新增 `e2e/shortcuts.spec.ts`；`e2e/a11y.spec.ts` 设置 pane 扫描加入「快捷键」；`CHANGELOG.md` Unreleased 增用户可感知条目。
- 偏差：步骤 5 预期改 `DocToolbar.tsx` / `DocsMenu.tsx` 实际无需改（`DocsMenu` 已有 `meta` 与 `icon` 支持）；`useShortcuts.ts` / `domain/docs/keys.ts` 未改；未改 Tauri 壳与预设集合；未新增依赖。

## 规模 / 风险
预计 11–14 文件 / 550–750 行（L）。风险：设置弹窗焦点圈定与捕获态键盘冲突（捕获态 capture 阶段拦截 + Esc 只退捕获不关弹窗）；窄屏键帽换行与 sticky 筛选栏；深色高亮对比度；文档菜单与目录树键盘回归。
快捷键目录拆为数据/格式/匹配三层并补防漂移单测；设置 › 快捷键重做为场景化速查（搜索、场景筛选、「按一下试试」、平台键帽、桌面端预设单选）；文档「更多」加「快捷键速查」与当前平台键帽，目录树删除兼容 Backspace。
