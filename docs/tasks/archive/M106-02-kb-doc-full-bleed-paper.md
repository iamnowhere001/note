# M106-02 · 知识库文档页整页一纸到底

档位：M
何时读我：改知识库工作区（`.docs-kb-page`）纸面 / 白底 / 左栏分隔线 / `.docs-shell` 外壳样式时。上游：`docs/design/knowledge-base-docs.md` §3.3、`visual-system.md`。

## 目标

- 知识库工作区（左栏 + 知识库首页 / 目录 / 文档正文 / 大纲）是一张铺满窗口的白纸：从窗口顶边铺到底边、左右铺满；不再有独立的白色圆角卡片、描边与投影。
- 左栏与正文之间只留一条贯穿整页高度的发丝分隔线；滚动时顶栏保持白底，不出现暖色渐隐条。
- 正文列 760px + 大纲 224px 的阅读排布、标题与正文位置、编辑态 / 专注模式行为保持不变。

## 非目标

不改知识库总览（`#/docs`）的卡片布局；不改正文排版、标题字号、编辑交互与数据。

## 视觉目标（参考图 + 3 个具体点）

参考图：用户提供的语雀文档页截图（整页白底、无卡片边界、左栏细线分隔）。
1. 整页一纸：窗口四边到文档正文之间不再出现暖色桌面露边，也无圆角 / 描边 / 阴影。
2. 左栏一体化：左栏同在白纸面上，右缘分隔线从窗口顶边连续贯穿到页面底部。
3. 阅读节奏不变：正文列宽与大纲位置、顶栏一行布局、底部留白节奏与改造前一致。

## 验收标准（可测）

- [x] `.docs-shell` 计算样式：背景透明、无边框、圆角 0、无阴影；`.docs-kb-sheet` 与 `.docs-kb-toc-list` 无卡片描边 / 圆角 / 阴影（E2E `docs-polish` 新用例实测）
- [x] 知识库工作区视口四角（含顶边、底边）背景为 `--surface` 白纸色，左栏与正文同底；短文档不出现多余垂直滚动（`scrollH = innerH = 816`）
- [x] 左栏分隔线贯穿整页高度（顶到窗口顶边、底到页面底部），正文列宽仍为 760px、大纲仍为 224px（E2E 实测 left 232px / top −24px / bottom 0）
- [x] 1440 / 1412 / 390 宽截图复核：无横向溢出、无暖底露边、无残留卡片边；编辑态与专注模式仍正常
- [x] `pnpm check` 与相关 E2E（`docs-polish` / `docs-edit-entry-chrome` / `docs-tree` / `docs-editor`）通过

## 涉及文件（预期）

`apps/web/src/styles/docs/doc-page.css`、`kb.css`、`kb-home.css`、`page-chrome.css`、`apps/web/src/app/AppViewport.tsx`、`e2e/docs-polish.spec.ts`、`docs/design/knowledge-base-docs.md`、`docs/design/visual-system.md`

## 实际改动与偏差



- `styles/docs/kb.css`：知识库路由内用 `body:has(.docs-kb-page)::before` 把首屏固定纸面底纹换成 `--surface` 纯色（离开路由自动恢复暖纸底纹），顶栏滚动遮罩同步跟白纸；`.docs-kb-page` 相对定位 + `min-height: calc(100vh - var(--topbar-h) - 0)`（含 `padding-top: 12px`）撑满视口，`::before` 画 1px 发丝线（`top: -topbar-h` 到 `bottom: 0`、`left: 232px`）；`.docs-rail` 去掉自结束的 `border-right`，整页线由页面承担。
- `styles/docs/doc-page.css`：`.docs-shell` 去掉背景 / 描边 / 圆角 / 阴影（保留 1120px 居中 + 44px / 28px 内边距），移动端仅去圆角保留 18px 内边距。
- `styles/docs/kb-home.css`：`.docs-kb-sheet` 与 `.docs-kb-toc-list` 去纸卡外壳；`.docs-kb-toc` 加左右内边距（`calc(--space-10 + --space-1)` = 44px）与首页 / 正文左缘对齐。
- `styles/docs/page-chrome.css`：窄屏隐藏整页分隔线（抽屉自带右描边），目录页窄屏内边距 14px。
- `apps/web/src/app/AppViewport.tsx`：知识库路由（`kbChrome`）主列 `pb-28` → `pb-0`，纸面直接贴视口底部且短文档不多出滚动。
- 偏差：知识库总览（`#/docs`）不在本卡范围，仍是暖纸桌面 + 卡片；思维工具深读页共用 `docs.css`，但新规则只匹配 `.docs-kb-page`，不受影响。

## 截图证据（`.screenshots/kb-final/`）

- `desktop-doc-top.png`（1412×816 浅）：白底铺满窗口含顶边，无卡片边 / 圆角 / 阴影；正文列 x=324–1084（760px），大纲 x=1128–1352（224px），左栏发丝线 x=248 从 y=0 直达视口底。
- `desktop-doc-scrolled.png` / `desktop-doc-bottom.png`：滚动后顶栏遮罩为白色渐隐、无暖色条；文末留白即为白纸到底，无暖底露边。
- `desktop-home.png` / `desktop-toc.png`：知识库首页与目录无纸卡描边，标题都对齐正文列左缘 x=324。
- `desktop-dark-doc.png`（1440×900 深）：整页 `--surface`（#1d1a16）到底，发丝线 `rgba(238,233,223,.067)`，无浅色残留。
- `mid-doc-top.png`（1080×800）：两栏白纸满宽、无横向溢出（scrollW=1080=innerW）。
- `mobile-doc-top.png` / `mobile-home.png`（390×844）：白底到底、内容 x=34 起、无横向溢出（scrollW=390）。
- `desktop-editor.png`：编辑态同在白纸上，标题 / 工具栏 / 大纲位置不变；`desktop-short-doc.png`：短文档 scrollH=816=innerH，无多余滚动；`desktop-overview.png`：离开知识库后恢复暖纸桌面 + 卡片 + 侧栏。
- E2E 固化：`e2e/docs-polish.spec.ts` 新增 M106-02 用例校验 `body::before` 为 `--surface`、`.docs-shell` 透明 / 0 描边 / 0 圆角 / 无阴影、列宽 760 / 224、分隔线位置与 `.docs-kb-sheet` 透明。
- 验证命令：`pnpm check`、`pnpm verify`、`pnpm test:e2e docs-polish.spec.ts docs-edit-entry-chrome.spec.ts docs-tree.spec.ts docs-editor.spec.ts`（27 passed）、`pnpm test:e2e docs-writing.spec.ts docs-overview.spec.ts docs-ai-polish.spec.ts`（7 passed）。
知识库工作区整页一纸：去 .docs-shell / .docs-kb-sheet / .docs-kb-toc-list 纸卡外壳，路由内 --surface 白纸铺满窗口；左栏发丝线贯穿顶到底；正文列 760 / 大纲 224 不变。
