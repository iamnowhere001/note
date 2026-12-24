# M71-02 · 知识库页面像素级视觉优化（参照语雀）：去卡盒刊头 / 单张目录纸页 / 去盒左栏

何时读我：改知识库首页、`/toc` 或知识库左栏的视觉与信息层级时。上游：[knowledge-base-optimization.md](../../design/knowledge-base-optimization.md)、[M71-01](M71-01-kb-p0-optimization.md)（功能已落地，本卡只做视觉层）。

## 目标

参考语雀知识库（总览 / 首页 / 编辑页截图）对 note 知识库首页与左栏做视觉重排，不改数据、路由、协议与交互契约：

1. **刊头去卡盒**：知识库首页头不再套白卡，直接落在纸底上——36px 大号图标（去掉色块底）、32px 衬线题字、12px 疏排统计、13px 描述；右侧操作改为 32px 圆形图标按钮。
2. **单张目录纸页**：最近编辑与整库目录合并为唯一一张 `.docs-kb-sheet` 纸页（surface + 发丝边 + 顶部微光 + shadow-sm），只用发丝线分区；两套行共用同一排节奏（13.5px 标题 …… 点线 …… 右对齐等宽时间），整行满宽 accent-wash 悬停。
3. **目录层级**：折叠箭头悬在文字左侧页边不占缩进位，行首与「最近编辑」对齐；一级目录 500 字重压住组标题，子文档靠 20px 缩进退后；行缩进改用 `--kb-indent` 变量传递。
4. **左栏去盒**：左栏去掉圆角卡片，改为透明底 + 右侧发丝分隔；搜索框 34px 低调填充，新建按钮收为 34px 方形图标按钮与搜索同行；导航换描边 SVG 图标，当前项用轻晕底 + 左侧 2px 金条。
5. **`/toc` 与响应式一致**：`/toc` 共用同一行组件与纸页；≤1023px 抽屉态保留 surface 底与圆角阴影；≤767px 缩题字、增行高与触控尺寸。

## 非目标

不做功能与结构改动（折叠、排序、删除确认、⌘J、置顶等均保持原契约）；不改总览 / 文档页 / 编辑器；不新增文案、依赖与协议字段。

## 验收标准（可测）

- [x] 知识库首页头无边框底色，图标 / 题字 / 统计 / 描述层级分明，操作按钮为圆形图标按钮。
- [x] 最近编辑与整库目录同在一张 `.docs-kb-sheet` 纸页内，行样式一致（点线 + 等宽时间 + 满宽悬停）。
- [x] 目录折叠箭头不占缩进位、与同级文字对齐；一级与子文档字重 / 缩进有区分；`/toc` 行首缩进与首页一致。
- [x] 左栏为透明底 + 右发丝线，搜索与新建同行，导航为 SVG 图标 + 金条当前态；抽屉态可读。
- [x] 样式只用 tokens CSS 变量（含 color-mix），无裸十六进制；E2E 选择器（`.docs-rail-new`、`.docs-rail-nav-item`、`.docs-kb-home-title`、`.docs-kb-recent-list li`、`.docs-kb-dir .docs-kb-toc-row`、`.docs-kb-dir-caret`、`.docs-rail-search-kbd` 等）全部保留。
- [x] `pnpm check`、文档系列 E2E（14 条）、`pnpm verify` 通过；浅 / 深 / 390px 截图人工复核无溢出。

## 涉及文件（预期）

`apps/web/src/styles/docs.css`、`apps/web/src/components/docs/{KbHome,KbDirList,DocsRail}.tsx`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

小。风险：行缩进由内联 `paddingLeft` 改为 CSS 变量，需确认 `--kb-indent` 在深色 / 移动端继承正常；折叠箭头绝对定位后需核对键盘焦点环与 24px 触控尺寸。

## 实际改动与偏差



改动：docs.css 重写知识库页框架（左栏去盒、搜索行、导航金条）、首页与目录段（刊头去卡、单纸页、共用行样式）；KbHome 加 `.docs-kb-sheet` 包层与最近编辑点线；KbDirList 行缩进改 `--kb-indent` 变量、加 `data-depth`；DocsRail 搜索与新建同行、新建改方形图标按钮、导航换 SVG 图标。
偏差：未新增文案；总览与文档页未动；未做真实 Safari 真机人工评审。
验证：pnpm check（0 warning / 0 error）、文档系列 E2E 14 条通过、pnpm verify 通过；截图复核浅色 / 深色 / 390px 无横向溢出。
改动：docs.css 重写知识库页框架与首页/目录样式（去卡盒刊头、单张目录纸页、去盒左栏+搜索行+金条导航）；KbHome 加 sheet 包层与点线、KbDirList 缩进改 --kb-indent 变量、DocsRail 搜索与新建同行并换 SVG 图标。偏差：未新增文案、总览与文档页未动、未做 Safari 真机目检。验证：pnpm check、文档 E2E 14 条、pnpm verify 均通过，浅/深/390px 截图无溢出。
