# note 视觉系统 · 「纸 · 墨 · 金」Editorial Paper

> 何时读我：改 `apps/web/src/styles/tokens.css` 令牌、`apps/web/src/styles/*.css` 组件观感或新增视图前。
> 上游：v3.0 §4.1（暖金琥珀色板）、体验不变量 E3/E5/E8/E9；落地卡：[M1-05](../tasks/M1-05-visual-system.md)。

## 1. 设计主张

**一间安静的纸本工作室：温润的纸、克制的墨、点睛的金。**

note 是卡片笔记，不是仪表盘。界面应该像一张好纸：安静、有呼吸、经得起细看。三个关键词：

| 关键词 | 含义 | 落地为 |
|---|---|---|
| 纸 | 温润、有层次、有触感 | 米白画布 + 更浅的侧栏衬底 + 纯白卡片，三级暖色纸面；顶部极淡琥珀光晕 |
| 墨 | 克制、清晰、有主次 | 主按钮用深墨而非金色；衬线体只给品牌、标题、日期与数字，正文保持无衬线 |
| 金 | 稀缺、点睛、有语义 | 琥珀金只用于：可点击的标签与链接、当前导航图标、置顶/高亮、焦点环、关键数字 |

**有抉择**：不做“处处都有颜色”的丰富，而是明确取舍——一屏只允许一个主行动（墨色按钮），金色永远是小面积点缀；装饰线用发丝级 `--line-hair`，功能边界才用 `--line-strong`（≥3:1）。

## 2. 改造前的六个问题（毛坯感来源）

1. **层级缺失**：侧栏、画布、卡片同色系直接堆叠，全靠 1px 描边分割；顶栏状态飘在视口最右侧，与正文列不对齐。
2. **排版平淡**：所有文字同一字体、相近字重；「今天」「置顶」与正文区分度低；时间戳 12px 硬邦邦地重复。
3. **控件粗糙**：Composer 聚焦时浏览器默认的 2px 方框直接套在 textarea 上；按钮有描边/实心/透明多种写法，圆角 8–14px 混用；移动端 `☰` `⌕` 用字符充当图标。
4. **细节失守**：设置页「保存」按钮被挤成竖排；月度趋势柱因百分比高度失效而不显示；侧栏底部「回收站/设置」被内容顶出首屏。
5. **动效缺失**：状态切换生硬，浮层直接出现；缺少统一的缓动与时长。
6. **氛围为零**：纯色背景 + 默认阴影，没有“值得截图”的瞬间。

## 3. 令牌体系（`apps/web/src/styles/tokens.css`）

### 3.1 色板：11 个不变量色值保持原样

`--bg / --surface / --ink / --ink-muted / --line / --line-strong / --accent / --accent-hover / --accent-soft / --highlight / --danger` 与 `tokens.ts` 一一对应，**不得改动**（`tokens.test.ts` 对比度守卫 + v3.0 §4.1）。

### 3.2 派生材质层（新增，仅做层次，不承担正文对比度）

| 令牌 | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `--panel` | `#f4f0e8` | `#191613` | 侧栏衬底、分段控件槽、预览块 |
| `--line-hair` | ink 6% | ink 6.5% | 发丝分隔线：卡片之间、区块之间、面板描边 |
| `--line-soft` / `--accent-wash` | accent 7.5% | accent 10% | 悬停态、标签胶囊底、轻量强调 |
| `--accent-ring` | accent 20% | accent 24% | 焦点环外晕（按钮/键帽） |
| `--accent-ring-soft` | accent 13% | accent 16% | Composer 聚焦柔光环（M9-02） |
| `--sheen` | 白 72% | ink 5% | 纸面顶部 1px 受光边：卡片/输入台/面板/统计卡（M9-02） |
| `--glow` | 高光 38% | accent 7% | 画布左上角极淡径向光晕 |
| `--scrim` | 暖黑 36% | 暖黑 60% | 弹层/抽屉遮罩（配合 `backdrop-filter: blur`） |

### 3.3 阴影四级（暖色投影，避免纯黑显脏）

- `--shadow-xs`：按钮/激活导航的贴纸感
- `--shadow-sm`：卡片、面板的默认浮起
- `--shadow-md`：Composer 聚焦
- `--shadow-overlay`：搜索面板、下拉、Toast、移动端抽屉
- 深色模式阴影加深并追加 `0 0 0 1px` 微亮描边，模拟暗室里的纸张边缘。

### 3.4 字体与圆角

- `--font-sans`：PingFang SC → HarmonyOS Sans SC → Noto Sans SC → 系统无衬线
- `--font-display`：Noto Serif SC → Source Han Serif SC → Songti SC → Georgia（衬线）
- `--font-mono`：SF Mono → JetBrains Mono → Menlo（快捷键键帽）
- 系统默认基础字号 14px（`body`）；卡片正文由 `--reading-size` 单独控制（默认 16px）
- 圆角阶梯：`8px`（键帽、小标签）→ `10px`（按钮、输入框、导航项）→ `14px`（下拉）→ `18px`（面板、Composer、搜索框）→ `999px`（胶囊、Toast）

### 3.5 动效

- `--ease: cubic-bezier(0.22, 1, 0.36, 1)`（缓出，快起慢停）
- 时长：`--dur-fast: 120ms`（悬停/颜色）→ `--dur-base: 180ms`（边框/面板）→ `260ms`（入场）
- 入场 `note-in`：透明度 + 上移 6px；浮层 `pop-in`：上移 8px + 缩放 0.985；Toast `toast-in`：居中对齐的下滑淡入
- 微反馈（M9-02）：`fresh-glow` 1500ms 暖金光环退去（刚记下的卡片「墨迹未干」）；`send-pop` 320ms 发送键回弹（1→0.88→1.06→1）
- 全量尊重 `prefers-reduced-motion: reduce`

## 4. 版式与节奏

### 4.1 三栏骨架

```
[ 侧栏 252px ] │ [ ── 内容列 max 760px（内边距 32px）── ]
  品牌 + 同步/设置 │ 顶栏：日期（衬线；标签页为「主页 / 各级标签」面包屑）…… 搜索触发器（⌘K）+ 同步状态（圆点 + 文字）
  统计三格        │ Composer（纸片）
  近 12 周热力    │ 置顶 / 日期分组（吸顶 + 发丝线）
  主导航（图标+字）│ 卡片流
  标签列表        │
  回收站          │
```

- 侧栏顶部参考 flomo：品牌行右侧只放「立即同步」（刷新图标，同步中转圈，未登录/离线/桌面本地模式禁用并提示原因）与「设置」（滑杆图标，当前页高亮）两个 36px 图标按钮，不再重复 ⌘K（搜索入口在顶栏）；搜索快捷键仍在顶栏触发器与 `⌘K` 全局快捷键。底部导航只留回收站。
- 品牌行下先给三格统计（衬线大数字 + 小标签，无竖分隔线），紧接 12 列自然周热力（周一起，今天在最后一列对应星期，格子随宽度自适应为圆角正方形，档位 0 为 `--line` 46% 淡底（M9-02 调淡）、1–4 为 `--accent` 混色，今天描 1.5px 金边；列下只标「X月」，列内含某月 1 日即标该月），区块之间只留白、不用发丝线；热力块整体 `role="img"` 带「近 12 周有 N 天记录了卡片」摘要。

- 侧栏桌面端 `sticky` 且 `h-screen`：底部导航始终锚定在视口底，不随正文滚走。
- 顶栏与正文共用 `max-w-[760px]` 容器：日期左对齐正文左缘、同步状态右对齐正文右缘。
- 移动端顶栏吸顶（半透明 + 模糊 + 发丝底边）；日期分组吸顶偏移 58px，不被顶栏压住。
- 顶部输入台装在 `.composer-dock` 中吸顶：桌面贴视口顶（`top: 0`），移动端贴顶栏下（`top: var(--topbar-h)`，由 `TopBar` 实测高度写入）；未吸顶时透明与纸面无缝，吸顶后（`.is-stuck`）呈 88% `--bg` 磨砂底（`blur(14px)`），盖住滚过的卡片。

### 4.2 排版比例

| 角色 | 字体 | 规格 |
|---|---|---|
| 品牌 `note.` | 衬线 600 | 23px，尾部琥珀金句点成为唯一 Logo |
| 页面标题 | 衬线 600 | 25px / 1.3 |
| 页面副标题 | 无衬线 | 12.5px，`--ink-muted` |
| 区块眉题 / 侧栏标签 | 无衬线 500 | 11–11.5px，字距 0.12–0.16em（中文疏排的编辑感） |
| 日期分组「今天」 | 衬线 600 | 13px，字距 0.1em，右侧接渐变发丝线 |
| 卡片正文 | 无衬线 | 16px / 1.85 / 字距 0.01em（长文可读） |
| 时间戳 / 元信息 | 无衬线 tabular | 11.5px，字距 0.05em |
| 统计数字 | 衬线 600 tabular | 30px（侧栏 26px，标签 11px） |

### 4.3 间距节奏

4 的倍数为主：控件内边距 12–16px；卡片纵向 20/22px；区块之间 16–20px；页面顶部 32px、底部 48px；面板内边距 22/24px。

## 5. 组件规范（全部在 `apps/web/src/styles/*.css` 的 `@layer components` 中）

| 组件类 | 说明 |
|---|---|
| `.btn` + `.btn-primary` / `.btn-line` / `.btn-text` / `.btn-danger` / `.btn-sm` | 统一 10px 圆角、38px 高度（sm 36px）、按下 `scale(.99)`；**主行动 = 墨色底**，金色不用于大按钮 |
| `.icon-btn` | 38×38 线性图标按钮（移动端菜单/搜索） |
| `.kbd` | 键帽：等宽 11px + 底部 1px 压边 |
| `.search-trigger` | 顶栏搜索触发器：200×36 胶囊描边 + 放大镜 + 「搜索卡片」+ ⌘K 键帽；桌面端可见，移动端用图标按钮 |
| `.field` | 输入框：40px 高、`--line-strong` 边界、聚焦 3px 琥珀光环；textarea 变体 1.8 行高 |
| `.composer` | 纸片输入台：白底 + 20px 圆角 + `--shadow-sm` + 顶部受光边；`:focus-within` 时 42% 琥珀描边 + 4px 柔光环（`--accent-ring-soft`）+ `--shadow-md`，并去掉 textarea 默认方框；底栏工具按「标签/图片 · 格式/列表 · 提及 · 胶囊」以发丝竖线分组 |
| `.composer-tool` | 输入台工具按钮（如「# 标签」）：36px 高（图标按钮 36px 宽）、图标 17px、组内间距 4px，点击在光标处插入 `#`，悬停水洗，`aria-pressed` 带内描边 |
| `.nav-item` / `.tag-item` | 侧栏导航：默认仅图标+灰字；激活 = 白色药丸 + 微阴影 + 图标变金；悬停 = 7.5% 琥珀水洗 |
| `.memo-list` / `.memo-item` | 独立纸卡流（参考 flomo）：`gap: 14px`；每张卡片白底 + 18px 圆角 + 发丝描边 + `--shadow-sm` + 顶部受光边，内边距 18/22/19，悬停上浮 1px 升 `--shadow-hover`；置顶卡左侧 3px 金色书签条；移动端 16px 圆角、内边距 15/16 |
| `.memo-meta` / `.memo-tags` / `.memo-body` / `.memo-act` | 卡片时间（完整 `YYYY-MM-DD HH:mm`，11px 疏排 `.08em`）与状态 chip、顶部标签胶囊行、正文 16px/1.85（`text-wrap: pretty`）、回收站文字按钮；置顶/冲突使用 `.chip` 胶囊 |
| `.memo-item.is-editing` / `.memo-edit` / `.memo-edit-bar` | 编辑态卡片：外框 58% 琥珀描边 + 4px 柔光环（`--accent-ring-soft`），隐藏时间与右上角操作；`.memo-edit` 正文区无内框、无 resize 手柄、随内容自动增高（上限 520px）；底部 `.memo-edit-bar` 与输入台同构：左侧无边框格式工具行（B/U/S/无序/有序，移动端换行），右侧依次为字数、取消（`.btn-text`）、方形墨色发送键（`.memo-edit-send`，`aria-label="保存"`），不显示快捷键提示（Esc / ⌘Enter 仍有效） |
| `.memo-more` / `.memo-menu` / `.memo-menu-item` / `.memo-menu-meta` | 卡片右上角「…」按钮（常显）与下拉菜单：置顶/编辑/复制正文/复制链接/删除 + 底部分隔的字数与写于/编辑于时间；`role="menu"`、↑↓ 移动、Esc 与点击外部关闭 |
| `.tag-inline` | 卡片顶部标签胶囊（正文里的 `#标签` 剥离至此）：`--accent-wash` 底 + 9% accent 内描边 + `--accent` 字，11.5px，可点击进入标签页 |
| `.panel` / `.panel-pad` | 18px 圆角白纸面板，用于统计、设置、重命名、随机卡片 |
| `.overlay` / `.overlay-panel` | 搜索弹层：遮罩 6px 模糊 + 18px 面板 + `--shadow-overlay` + `pop-in` |
| `.popover` / `.popover-option` | 标签补全下拉：14px 圆角、选项 36px 高、激活水洗 |
| `.search-mark` | 搜索命中：`--highlight` 底 + 3px 圆角 |
| `.toast` | 反色胶囊（墨底纸字），操作按钮下划线而非彩色 |
| `.seg` / `.seg-btn` | 主题切换分段控件：槽底 `--panel`、选中项白色药丸 |
| `.stat-card` / `.stat-value` / `.bar-track` / `.bar-fill` | 统计卡片、衬线数字、6px 细进度条 |
| `.empty-state` | 空态：居中衬线文案，上方一枚 62% 金点 + 两侧 17px 短线作为落款；首页空态追加 `.empty-state-hint` 一句引导 |
| `.day-head` / `.section-head` / `.eyebrow` | 吸顶日期线 / 区块标题 / 眉题 |
| `Icon.tsx` | 11 个 1.75px 描边线性图标（列表/书/随机/统计/回收/设置/搜索/菜单/置顶/关闭/星标 `IconSpark`），`currentColor`，零依赖 |

### 5.1 卡片流与标签页输入台（M1-08）

- 卡片是独立纸片而不是连续列表：发丝线只留给日期分组头，卡片之间靠间距与纸面区分。
- 一屏只留一个显眼主行动（记下）；卡片操作收进「…」菜单，避免悬停时四个文字按钮铺开。
- 标签页复用同一输入台（`Composer`）：提交时自动补 `#当前标签`（已有当前或子标签则不重复），草稿按标签隔离；提示文案在输入台右侧写明「自动加上 #标签」。
- 复制正文 / 复制链接只在菜单项内短暂显示「已复制」，不弹 Toast（E9）。

### 5.2 设置弹窗（M4-07，替代 M4-02 纸页式双栏）

- **弹窗骨架**：设置是覆盖在应用之上的居中模态（`.settings-overlay` 遮罩 `--scrim` + `blur(8px)`；`.settings-modal` 宽 `min(1000px, 100%)`、高 `min(760px, 100vh - 48px)`、圆角 22、`--shadow-overlay`）。左栏 216px 暖色衬底 + 右栏 `--bg` 画布衬底托出白卡；路由仍为 `#/settings`，`App.tsx` 记住打开前的视图与 hash，关闭后原样返回。
- **弹窗行为**：`role="dialog" aria-modal="true"`；右上角关闭按钮（`IconClose`）、Esc、点遮罩都可关闭；打开时背景侧栏与主列 `inert`、`body` 锁滚动、Tab 焦点圈定在弹窗内；关闭后焦点归还侧栏设置按钮；上层搜索弹层打开时暂停 Esc 关闭。桌面 ≥768px 双栏，<768px 全屏弹层 + 顶部横向分类胶囊。
- **左栏**：小号「设置」眉题；分类分四组（通用/快捷键 · 同步与设备/每日回顾 · 数据/账号与安全 · 更新日志/关于），组间发丝线，激活项 = `--raised` 药丸 + 发丝内描边 + 金色图标；底部状态卡说明当前存储形态（仅本机 / 云端同步已开启 / 桌面本地模式）。分类按环境与登录态由 `settingsNav.ts` 纯函数收敛，隐藏分类自动回退。
- **关于与更新日志**：关于页为居中品牌区（72px 应用图标 + 衬线 `note.` + 版本 + 一句定位）+ 「更多」行（更新日志 / 使用说明 / 项目主页）；「检查更新」只在桌面端与移动端显示（桌面端对比已连接服务器版本、移动端对比 `/version.json`），网页版以一行脚注说明刷新即最新。更新日志卡片按版本折叠（`.changelog-item` / `.changelog-head` / `.changelog-body`，`aria-expanded` 控制），内容来自构建时复制的 `/changelog.md` 并按 `parseChangelog` 解析，标题去掉任务编号，小节名 Added/Changed → 新增/变更，Pending 待办不展示。
- **右栏**：衬线分区标题 + 一句副标题 + 关闭按钮；分组 = 眉题（11.5px 疏排）+ 白卡（圆角 16、发丝描边、`--shadow-xs`），行最小高 58px、行间只留发丝线；行内左「标题 14px + 说明 12px muted」，右控件右对齐；宽控件行（`.is-stack`）折到标签下方。
- **通用 · 显示偏好**：外观 / 字体 / 正文字体大小 / 正文字体行高四行原生下拉 + 实时预览块（`.font-preview`）。字体偏好（`fontPrefs.ts` + `useFontPrefs.ts`，localStorage `note.font.prefs`）由 `applyFontPrefs` 写入根元素 `--reading-font` / `--reading-size` / `--reading-leading`，仅作用于卡片正文（`.memo-body` / `.memo-edit`）与预览；默认系统无衬线 / 16px / 1.85。
- **控件**：`.switch`（44×26，`role="switch"`，关 `--line-strong` / 开 `--accent`，滑块 `--switch-knob`）；`.field-select`（原生 select + 自绘箭头）；`.seg` 选中态用 `--raised` 保证深色可辨；危险操作行标题与按钮用 `--danger`。
- **信息行**：账号行 = 字母头像（`--accent-soft` 底）+ 邮箱 + 同步状态；设备行带显示器图标与撤销/已撤销胶囊；快捷键行用 `.kbd` 键帽，多组等价按键以 `/` 分隔。
- **设置页文案**：专属文案在 `apps/web/src/design/settingsCopy.ts` 并入 `COPY`（控制 `copy.ts` 体积），测试仍通过 `COPY` 统一校验 E4/E9。

### 5.3 视觉与交互精修（M4-03）

- **纸纹与光晕**：`body` 叠三层背景——SVG `feTurbulence` 纸纹 `--grain`（浅 0.05 / 深 0.03，data-URI 零请求）+ `--glow` 与派生 `--glow-2` 双层径向暖光；`--shadow-hover`（浅/深两套）、派生纸底 `--surface-2`、圆角 `--radius-sm: 10px`。只增材质，不动 11 个不变量色值。
- **排版节奏**：新增 `.page-head` / `.page-head-main` / `.page-head-actions` 统一标签/统计/回顾/随机/回收站页头（`.page-title` 26px，移动端 23px；`.page-sub` 8px 上距）；`h1–h3` `text-wrap: balance`；`.panel` 圆角 20、`.panel-pad` 24/26；`.eyebrow` 11px 疏排。
- **日期线与区块头**：`.day-head` 今日前置 4px 金点，`.day-head::after` / `.section-head::after` 改为左深右隐的发丝渐变线（不再一整条硬线）。
- **按钮与微反馈**：`.btn` 按下 `scale(.985)`、`.icon-btn` `.94`、`.tag-chip` 轻缩、`.composer-tool` 幽灵态 `.97`；`.btn-primary` 内高光；焦点环 `focus-visible` 统一；`.kbd` 键帽底色混色。
- **侧栏与输入台**：`.sidebar` 纸面 78% + `blur(14px)`；热力格 0 档退为 `--line` 62%，今天 `inset 1.5px` 金环；字数控件改用 `view.ts` 的 `sideCharStat`（不足 1 万显示「字」，≥1 万显示一位小数「万字」，不再出现 `0.0 万字`）。输入台圆角 20、聚焦 `focus-within` 柔光环，空态「记下」退为安静文字，提示行默认 0.6 聚焦 0.95，工具按钮改无边框幽灵态并换线性图片图标。
- **卡片流**：`.memo-list` gap 14、卡圆角 16、`card-in` 340ms 错峰入场（2–6 张 35ms 步进）；`(hover:hover)` 悬停上浮 1px + `--shadow-hover`；置顶卡 42% `--accent-soft` 极淡晕染；`…` 默认隐藏，悬停/聚焦/展开显现，`(hover:none)` 常显 0.65；`.is-menu-open` 提 z-index 防被下一卡遮住；正文 15.5px/1.85。
- **弹层**：搜索空态 `.search-hint` 键帽提示；`.popover` `max-width: calc(100% - 84px)` 给移动端发送按钮让位。
- **统计页**：年度热力按周分列，仅含 1 日的周标月（首列补起始月），9px 格、2px gap，今天内描金环；`.heat-scroll` 用 `direction: rtl` 让窄屏默认停在最近一周（内容仍 LTR）；月度柱空月显示 3px 淡条，窄屏标签 10px 不换行；`.stat-card` 16 圆角、数字 32px（移动端 26px）。
- **动效与克制**：`.view-in` 220ms 淡入上移随路由 key 重放；卡片/视图动效全部受 `prefers-reduced-motion` 收束；依旧零成功类 Toast。

### 5.4 主页面参考 flomo 精修（M4-06）

- **卡片**：正文里的 `#标签` 不再内联，而是由 `splitCardTags` 剥离到卡片顶部 `.memo-tags` 胶囊行（可点击进入标签页；纯标签卡片正文为空时只显示胶囊）；时间改为完整 `YYYY-MM-DD HH:mm`（`formatCardTime`），脱离日期分组头也能独立读出时间；内边距 20/24、列表 `gap: 16`、默认 `--shadow-sm` 让纸卡更松弛；超长卡片折叠时 `.memo-clamp` 底部渐隐 + 「展开」。
- **顶栏面包屑**：标签页左侧为 `.top-crumbs`（`IconHome` 主页图标 + 各级标签，前级可点、当前级加粗 `aria-current="page"`），首页与其他视图仍显示日期；移动端有面包屑时以面包屑替代品牌词并截断。
- **标签页页头**：面包屑移到顶栏后，页头去掉重复面包屑并收紧（`.tag-head`，标题 22px / 移动 20px，计数与标题同行），保留「编辑标签 / 返回时间线」与子标签区。
- **输入台**：标签页在输入区顶部显示 `.composer-tag`（将自动附加的 `#当前标签`，accent 色，`title` 提示「自动加上 #标签 · 点击修改」）；标签可点击就地编辑（Enter 提交、Esc 取消、清空则本次不附加标签，非法名用 `tagRenameInvalid` 提示），输入框与占位文字 14px；发送键改为 `.composer-send` 40px 方形墨色箭头按钮（`IconSend` 18px，沿用 `.btn-primary` 的深色反转与禁用安静态，`aria-label="记下"`）。

### 5.5 视觉与交互再打磨（M9-02）

- **纸面受光**：新增 `--sheen`（浅白 72% / 深 ink 5%）与 `--accent-ring-soft`，只做材质不承担对比度；卡片、Composer、面板、统计卡统一叠 `inset 0 1px 0 var(--sheen)` 受光边。
- **输入台**：聚焦从粗金双边改为「42% 琥珀描边 + 4px 柔光环 + shadow-md」；发送键 38px 圆角 12，空态退为安静纸片（`--panel` 74% 底），有内容亮起墨色，发送瞬间 `send-pop` 微弹；「已记下」不再插在工具组里挤动布局，而是占用右侧提示位 600ms（accent 色，`role="status"`，移动端隐藏）；桌面精细指针进入首页自动聚焦输入台（触屏不聚焦，避免弹键盘）。
- **卡片流**：「想起另一张」去掉虚线分隔，改为安静页脚（`IconSpark` 12px + 文案，悬停变金）；刚创建的卡片 1.5s 暖金光环（`is-fresh` + `fresh-glow`）；时间戳 11px/`.08em`；标签胶囊 23px 高、11.5px、7px 圆角 + 9% 内描边；正文 `text-wrap: pretty`。
- **侧栏与空态**：侧栏底衬 82%；热力 0 档 46%、圆角 3.5px；激活导航图标放大 1.06；统计数字 27px、标签 10.5px 疏排；空态落款改为金点 + 两侧短线，首页空态新增一句引导（`COPY.emptyFirstHint`）。
- **视图与全局**：周回顾空格 62% 线色 + 10px 圆角；统计热力 0 档降至 62%、空月条 66%；搜索 `result-item` 悬停右移 2px；标签补全 `.popover` 入场 `pop-in`；全局 `-webkit-tap-highlight-color: transparent` 与按钮 `touch-action: manipulation`；回顾空态不再显示无意义的「换一批」。
- **偏差**：修复 M9-01 遗留的 `verify:ux` 路径（`src/design/tokens.test.ts`、`src/design/copy.test.ts`）。

### 5.6 全应用体验一致性精修（M12-02）

- **导航与滚动**：视图切换回到顶部（`#/note/:id` 仍由 `useFocusNote` 居中定位），打开/关闭设置保留原视图滚动位置；移动端侧栏抽屉锁背景滚动、Esc 关闭，品牌行新增关闭按钮。
- **页头操作统一**：每日回顾的「范围设置 / 换一批」移到页头右侧（不再压在卡片列表底部）；时间胶囊、那年今日的返回入口改为页头右侧 `.btn-text.btn-sm`，与冲突处理、话题页一致；随机漫步范围下拉包进 `.page-head-actions`。
- **卡片减噪**：「想起另一张」从每张卡片重复的文字页脚收进卡片头部星标图标（`.memo-spark`，与「…」同悬停揭示、触屏常显），展开后联想列表以细线分隔；`aria-label` 仍为「想起另一张」。
- **输入台与搜索**：空态不显示 `0` 字数；移动端输入台内边距收紧，发送键带「记下」文字胶囊；搜索占位改为「搜索卡片、#标签或条件…」避免 390px 截断，空态提示词条 flex 换行并平衡换行，结果支持 ↑↓ 选择 / Enter 打开 / 悬停高亮，Esc 触屏 44px。
- **移动端设置**：滚动时标题与关闭按钮吸顶（半透明模糊底），分类条隐藏滚动条并在切换时把当前分类滚入视野，分类与关闭按钮 ≥44px。
- **全局修复**：`.select-wrap/.field-select/.select-chevron` 移入 `foundation.css`（随机漫步不再依赖设置弹窗注入样式）；统计标签分布改 `.tag-stat-*` 响应式布局（390px 进度条可用宽度显著增加）；触屏侧栏导航/标签行/更多按钮与 `.btn-text` 提升到 44px；空态长句 `text-wrap: pretty`。

## 6. 深色模式

- 画布 `#141210`、面板 `#191613`、卡片 `#1d1a16`：靠“暖黑的三档明度”而非描边分层。
- 主要行动在深色下自动反转为**纸色按钮 + 深字**（`.btn-primary` 用 `--ink`/`--bg` 对调），保持同一语义。
- 阴影加深 + 浮层追加 6% 微亮内描边，避免暗部糊成一片。
- 两套主题必须同时通过 `tokens.test.ts` 对比度守卫，任何新颜色都要在浅/深各验证一次。

## 7. 约束与红线（改样式前必读）

- **颜色**：组件/视图 `.tsx` 里禁止裸十六进制（`guards.mjs` 的 `RAW_COLOR`）；只用 `var(--*)` 或 Tailwind 的 `[var(--x)]/透明度`。新增色值只写进 `styles/tokens.css` 的派生材质层；11 个不变量色值不改。
- **文案**：新增界面文字写进 `copy.ts`（本卡新增 `statsSub`、`sideHeatTitle`、`sideHeatRange`）。
- **可达性**：正文对比度 ≥7、次要/强调/危险 ≥4.5、控件边界 ≥3；焦点环统一 `2px solid var(--accent)`；点击高度 ≥36px（图标按钮 38px）；`prefers-reduced-motion` 生效。
- **体积**：首屏 CSS gzip ≤ 15KB。当前 13.4KB / JS 188.8KB（2026-12-20 实测，预算 200KB），新增组件类前先复用已有类。
- **行数**：TS/TSX 单文件 ≤ 600 行（测试文件豁免）；样式按界面区域分模块（`styles/*.css`），新样式写进对应区域文件，不往 `styles.css` 入口里堆规则。
- **不打扰（E9）**：不使用成功类 Toast；视觉再精致也不加多余动效或弹窗。

## 8. 样式文件地图（2026-12-20 拆分，ADR-0017）

`apps/web/src/styles.css` 只是入口：先 `@import 'tailwindcss'`，再按「令牌 → 基础 → 组件（按界面区域）→ 工具类 → 桌面壳」顺序 `@import './styles/*.css'`。每个组件模块各自持有 `@layer components { … }` 块；同一层内按文件导入顺序层叠，**与拆分前的单文件逐字节等价**（拆分后构建产物 CSS 哈希不变）。

| 文件 | 内容 | 何时改 |
|---|---|---|
| `styles/tokens.css` | 色板（11 个不变量 + 派生材质 `--panel/--line-hair/…`）、字体、圆角、动效、阴影、深色覆盖 | 改令牌时（同步 `design/tokens.ts`） |
| `styles/base.css` | `@layer base`：reset、`html/body` 纸面与光晕、滚动条、选区、焦点 | 全局基础样式 |
| `styles/foundation.css` | 字体与标题、统一页面头部、表面与分隔、按钮、表单控件 | 通用组件类 |
| `styles/sidebar.css` | 侧栏、12 周热力、标签树、顶栏面包屑、主题分组、计数/更多同位互换 | 侧栏与导航 |
| `styles/composer.css` | 输入台、空态、标签页输入台顶部、发送键 | `Composer` |
| `styles/rich.css` | 轻标记富文本排版（`strong`/`u`/`s`/列表）、`@memo` 胶囊、格式工具条、`#`/`@` 补全弹层 | `components/rich/*`（ADR-0018） |
| `styles/conflicts.css` | 冲突副本处理台 | `ConflictView` |
| `styles/cards.css` | 卡片列表、卡片菜单、标签胶囊、卡片联想 | `MemoCard` / `MemoList` |
| `styles/touch.css` | 触屏/窄屏（≤767px 或粗指针）：可点区域 ≥44px、输入台工具行与格式条换行 | 新增触控目标时（保持首屏 CSS 预算） |
| `styles/overlays.css` | 搜索弹层、下拉/补全、Toast | `SearchOverlay` / `TagMenu` / `Toast` |
| `styles/views.css` | 分段控件、每周回顾、统计（热力/月度柱）、随机漫步 | `WeeklyView` / `StatsView` / `RandomView` |
| `styles/settings.css` | 设置弹窗（左分类导航 · 右分组行）全部样式；不进 `styles.css`，由 `SettingsView` 打开时以 `?inline` 注入、关闭即移除（只占设置打开后的成本，不占首屏 CSS 预算） | `SettingsView` 及设置面板 |
| `styles/utilities.css` | 文本/滚动工具类、`prefers-reduced-motion`、`@keyframes` | 工具类与动效关键帧 |
| `styles/desktop.css` | macOS Overlay 标题栏留白与拖动区、快捷记录小窗、镜像文本、PWA 安全区 | 桌面壳与 PWA |

## 9. 验收清单

- [x] 浅/深主题 `tokens.test.ts`、文案 `copy.test.ts` 全绿；`guards.mjs` 无裸色值/超行数。
- [x] `pnpm verify` 全绿；首屏 CSS gzip ≤ 15KB。
- [x] 桌面 1440×900：侧栏底部导航可见、顶栏与正文列对齐、置顶与日期吸顶层次清晰（浅/深）。
- [x] 搜索弹层：模糊遮罩、命中高亮、条件胶囊、Esc 键帽。
- [x] 统计页：月度柱状图正常渲染、三张统计卡与三块面板统一。
- [x] 设置弹窗（M4-07）：居中模态 + 遮罩模糊、左分类导航 + 右分组行、外观/字体/字号/行高下拉与实时预览、Esc/遮罩/关闭按钮与焦点归还；浅/深/桌面/移动截图与无头交互核对；首屏 CSS 12.7KB / JS 195.2KB。
- [x] 设置页：「保存」不再换行；主题切换为分段控件；危险操作使用 `.btn-danger`。
- [x] 移动端 390×844：吸顶顶栏、日期头不被遮挡、卡片操作常显可点。
- [x] 空的、加载中、错误、离线等状态保持原有文案与语义（E6）。
- [x] 卡片流（M1-08）：独立纸卡间距 12px、右上角「…」菜单键盘可达、标签胶囊、顶栏搜索触发器、标签页输入台自动补标签（浅/深/移动截图核对）。
- [x] 视觉与交互精修（M4-03）：纸纹光晕、`.page-head` 统一页头、悬停揭示 `…`、置顶晕染、`card-in`/`view-in` 动效、统计热力月标与窄屏默认最近一周、搜索空态提示、`sideCharStat` 字数单位；`pnpm verify` 全绿（CSS 12.2KB / JS 192.9KB），1440×900 浅/深与 390×844 截图核对。
- [x] 主页面参考 flomo 精修（M4-06）：卡片顶部标签胶囊行（正文剥离标签）、完整日期时间、长卡片渐隐、顶栏标签页面包屑、标签页页头收紧、输入台顶部当前标签与方形箭头发送键；`pnpm verify` 全绿（CSS 13.0KB / JS 194.0KB），浅/深/移动/标签页/多级面包屑/长卡片截图核对。
- [x] 视觉与交互再打磨（M9-02）：纸面受光边、输入台柔光环/纸片发送键/已记下占位、卡片去虚线页脚+星标+书签条+fresh-glow、侧栏与热力降噪、金点空态与首页引导、全局触控反馈；`pnpm verify` 全绿（CSS 14.4KB / JS 172.5KB），1440×900 浅/深与 390×844 截图核对。
- [x] 体验一致性精修（M12-02）：视图切换滚动复位、子页面页头操作统一、卡片联想收进头部星标、输入台移动端「记下」胶囊与空态隐藏字数、搜索占位与键盘选结果、设置移动端吸顶标题/分类条滚动、随机漫步下拉样式全局化、统计标签分布响应式、触屏侧栏 44px；`pnpm verify` 全绿（CSS 13.4KB / JS 188.8KB），浅/深/移动截图核对。
