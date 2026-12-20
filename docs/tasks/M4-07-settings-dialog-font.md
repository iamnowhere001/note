# M4-07 · 设置改为弹窗 + 字体设置（参考 flomo 设置弹层）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md` §5.2、体验不变量 E3/E4/E5/E8/E9；依赖：M4-02、M4-06。

## 目标

把设置从独立路由页改为覆盖在应用之上的居中弹窗（遮罩模糊、左分类导航、右侧分组行、右上角关闭、Esc / 点遮罩关闭、焦点圈定与归还），路由仍为 `#/settings`，关闭后回到打开前的视图。
「通用」分区改为行式「显示偏好」：外观下拉、字体、正文字体大小、正文字体行高与实时预览；字体偏好存 localStorage 并即时作用于卡片正文（`--reading-font/size/leading`）。

## 非目标

不改色板不变量色值与对比度阈值；不改同步/鉴权/回顾/导入导出行为与数据模型；不新增运行时依赖；不改路由表；不新增成功类 Toast。

## 验收标准（可测）

- [x] `fontPrefs.test.ts`：默认偏好（默认 / 16px / 默认行高）、非法值回退、读写往返、存储异常容错、`applyFontPrefs` 写入三个 CSS 变量。
- [x] `settingsNav.test.ts` / `copy.test.ts` 保持全绿，新增设置文案键全部来自 `COPY`（`settingsCopy.ts` 并入）。
- [x] 设置弹窗：`role="dialog" aria-modal="true"`、遮罩点击关闭、Esc 关闭（搜索弹层打开时不误关）、Tab 焦点圈定在弹窗内、打开时背景 `inert`、关闭后焦点归还触发按钮。
- [x] 通用分区：外观 / 字体 / 正文字体大小 / 正文字体行高四行下拉 + 字体预览块；切换后卡片正文立即变化并持久化，刷新后保持。
- [x] 桌面 ≥768px 双栏弹窗（左 216px 导航 + 右内容区），<768px 全屏弹层 + 顶部横向分类胶囊；390×844 无横向溢出；浅/深两套对比度与焦点环正常。
- [x] `pnpm verify` 全绿（首屏 CSS ≤ 15KB、JS ≤ 200KB）；headless Chromium 核对浅/深/移动与设置弹窗截图。

## 涉及文件（预期）

`apps/web/src/domain/prefs/fontPrefs.ts`（+测试）、`useFontPrefs.ts`、`views/SettingsView.tsx`、`components/Settings{Rail,Appearance}.tsx`、`Sidebar.tsx`、`App.tsx`、`MemoCard.tsx`、`settingsCopy.ts`、`copy.test.ts`、`styles.css`、`docs/design/visual-system.md`、`apps/web/AGENTS.md`、`docs/tasks/README.md`、`CHANGELOG.md`、本卡。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：CSS 预算余量约 2KB，需删除旧主题预览卡样式抵消；弹窗焦点管理与快捷键/搜索弹层叠加。

## 实际改动与偏差

- `SettingsView` 改为居中模态弹窗：遮罩模糊、左分类导航 + 右分组行、关闭按钮/Esc/遮罩关闭、焦点圈定与归还、背景 `inert` 与滚动锁定；`App.tsx` 记住打开前视图，关闭后回到原处；路由仍为 `#/settings`。
- 新增 `fontPrefs.ts` + `useFontPrefs.ts`（+5 条单测）：字体（默认/衬线/楷体）、正文字号 14–18px、行高三档，写入根元素 `--reading-font/size/leading`，仅作用于卡片正文与设置预览；通用分区改为四行下拉 + 实时预览，移除旧主题预览卡样式。
- 偏差：`settingsCopy.ts` 移除未再使用的 `settingsTagline`，`themeLabel` 文案由「主题」改为「外观」；移动端正文默认由 15px 调整为 16px（与桌面一致）；首屏 CSS 12.7KB、JS 195.2KB。
