# M4-06 · 主页面参考 flomo 精修（卡片标签行 / 完整时间 / 标签页顶栏面包屑与紧凑输入台）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md`、体验不变量 E3/E5/E8/E9；依赖：M1-08、M4-03、M4-05。

## 目标

对照 flomo 参考图（标签页：顶栏面包屑 + 搜索框、输入台顶部当前标签、独立白卡带完整时间与标签胶囊）精修主页面：
卡片正文里的 `#标签` 剥离到卡片顶部胶囊行、时间显示为 `YYYY-MM-DD HH:mm`、卡片更松弛且长文渐隐；
标签页顶栏左侧改为「主页 / 父标签 / 当前标签」面包屑，页头收紧；输入台顶部显示将自动附加的标签，发送键改为方形箭头按钮。

## 非目标

- 不改色板不变量色值与对比度阈值、不改数据模型/同步/路由/标签解析语义。
- 不引入运行时依赖、不改 `scripts/verify/*`、不新增成功类 Toast。
- 不照搬 flomo 的蓝/绿配色，保留「纸 · 墨 · 金」令牌。

## 验收标准（可测）

- [x] `view.test.ts`：`formatCardTime` 输出 `YYYY-MM-DD HH:mm`；`splitCardTags` 剥离行首/句中/句末标签、纯标签卡片正文为空、重复标签去重、无标签原样返回、多行换行保留。
- [x] 卡片：顶部一行标签胶囊（可点击进入标签页），正文不再内联标签；正文只有标签时只显示胶囊；时间显示完整日期时间；折叠时底部渐隐 + 「展开」。
- [x] 卡片纸面更松弛：内边距 20/24、列表间距 16、默认 `--shadow-sm`，移动端收紧；深色同样成立。
- [x] 标签页：顶栏左侧为面包屑（主页图标 + 各级标签，前级可点），首页仍显示日期；页头去掉重复面包屑并收紧。
- [x] 输入台：标签页在输入区顶部显示 `#当前标签`（自动附加提示），发送按钮为 36px 方形墨色箭头（`aria-label="记下"`），空态安静。
- [x] `pnpm verify` 全绿（首屏 CSS 13.0KB ≤ 15KB、JS 194.0KB ≤ 200KB）；headless Chromium 截图核对浅/深/移动/标签页/多级面包屑/长卡片。

## 涉及文件（预期）

`apps/web/src/domain/notes/view.ts`、`view.test.ts`、`components/{MemoCard,Composer,TopBar,Icon}.tsx`、`views/TagView.tsx`、`App.tsx`、`copy.ts`、`styles.css`、`docs/design/visual-system.md`、`docs/tasks/README.md`、`CHANGELOG.md`、本卡。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：CSS 预算余量约 2KB gzip，新增类需精简；`App.tsx`/`MemoCard.tsx` 行数余量有限。

## 实际改动与偏差

- `view.ts`：新增 `formatCardTime`（`YYYY-MM-DD HH:mm`）与 `splitCardTags`（剥离正文标签到胶囊行、去重、纯标签正文为空、多行保留）+ 4 条单测。
- `MemoCard`/`Composer`/`TopBar`/`TagView`/`App`/`Icon`/`styles.css`：卡片标签行与完整时间、长文渐隐、内边距与阴影加松弛；标签页顶栏面包屑、页头收紧、输入台顶部当前标签与 36px 方形箭头发送键；`screenshot.mjs` 增加 `tag` 场景。
- 偏差：发送键由「记下 ↵」文字按钮改为纸飞机图标按钮（aria-label/title 仍为「记下」与快捷键提示）；`tagComposerHint` 改为「自动加上 #标签」作输入台标签行 title。
