# ADR-0056 · 「探索利用」改版为「思维工具」：静态思维武器库 9 板块 99 讲，九讲降为学习教育子类目

状态：采纳（2026-12-25）

## 背景

原「探索利用」入口只承载《学习 · 九讲》（ADR-0030）一套讲义。用户希望把它升级为贯穿整个笔记应用的「思维武器库」：内置《现代思维工具 100 讲》知识体系（9 个板块 × 99 讲 + 发刊词/尾声/延伸阅读），帮不会做笔记的人把思维方法落到自己的卡片上；原有九讲不丢，改为「学习教育」板块下的子类目。

## 决策

1. **入口与路由**：侧栏一级入口改名「思维工具」，固定在「记录统计」之后、「知识库」之前；沿用 `#/learn` 路由（旧链接与进度不失效）——`#/learn` 为思维工具首页，`#/learn/jiujiang` 为九讲子类目地图，`#/learn/check` 为九讲学习体检，`#/learn/<九讲 id>` 为九讲讲义，`#/learn/diji` 为「基本世界观 · 地基」页（`#/learn/diji/<001–006>` 定位并展开某块基石），`#/learn/deep/<板块>` 与 `#/learn/deep/<板块>/<讲次>` 为 02–09 板块深读页（第 9 条），`#/learn/<3 位编号或 r-/bookend>` 为工具阅读页。
2. **内容资产随版本静态发布**：`apps/web/public/tools/` 下存放 `catalog.json`（板块/讲次/关键词/画像/摘要/预计分钟/卷首尾声/相关映射）、`sections/section-*.json`（各板块全文 Markdown）、`related.json`（22 篇延伸阅读）；数据来自飞书 wiki《03_思维工具》及子文档（导入脚本 `scripts/import-tools-wiki.py`，只在更新内容时手工运行）。9 个板块 = 01 基本世界观(6)、02 成长战略(15)、03 决策判断(16)、04 学习教育(10)、05 赚钱逻辑(10)、06 参与者(14)、07 领导者(10)、08 演化者(8)、09 高观点(10)，共 99 讲，编号 001–099 与发刊词课程表顺序一致；另有卷首/尾声、3 篇板块附件与 22 篇延伸阅读。
3. **不新增同步实体**：阅读进度复用 `note.learn.progress`（`read` 数组同时存九讲 id 与工具 3 位编号），折叠集合存 `note.tools.collapsed.v1`，均只存本机 `localStorage`，不改协议、表结构与 Worker。
4. **首页参考知识库首页**：一页纸刊头（图标、标题、9 个板块 · 99 个工具 · 已读、收录口径 ⓘ 弹层、描述、「继续读 · 叙事 / 随机一个」）加可折叠的目录分组（卷首、9 个板块、尾声；板块内列讲次/分钟/已读）；「学习教育」板块内嵌「学习 · 九讲」子类目（三卷九讲 + 进入九讲地图）；「01 基本世界观」板块内嵌可折叠的「基本世界观 · 地基」子类目（六块基石按「一条第一性原理 / 四块世界设定 / 一个行动者」三组列出 + 进入地基图）。
5. **阅读页**：复用文档 Markdown 渲染管线（`Markdown`、`DocImage`）与 `docs.css`；下方复用九讲卡片桥接算法（`pickBridgeNotes`）并可当场写一张带 `#思维工具/<板块名>` 的卡片（卷首/尾声为 `#思维工具`），草稿按篇暂存；延伸阅读页带返回父讲。
6. **加载与缓存边界**：目录按需 `fetch`，板块内容随阅读页懒加载 chunk；`public/tools`（约 30MB）不进 PWA 预缓存清单，由 Service Worker 运行时缓存；不进入首屏 JS/CSS 预算。
7. **基本世界观 · 地基（2026-12-25 增补）**：把 001–006 当成「思维工具的地基」做一页创意深读（`domain/tools/foundation.ts` 纯数据与路由解析 + `components/tools/FoundationAtlas.tsx` + `styles/worldview.css`）：封面与主张、地基剖面（上层建筑 93 个工具 → 六块基石 → 地基三分层）、六块基石折叠卡（三段深度解读 + 推翻的默认 / 容易读偏 / 怎么用 + 自检一问 + 托举的 02–09 板块 + 去读原文）、「六块地基，托起八个板块」反向映射、地基自检六问；`#/learn/diji/<001–006>` 深链直接展开对应基石。文案进 `learnCopy.ts`，不改协议 / 存储 / Worker。
8. **基本世界观正文精简（2026-12-25 增补）**：001–006 的 Markdown 只保留课程正文——去掉导语摘要头（外链 / 日期 / 要点）、正文配图（含删掉 18 张无引用 webp）与「问答与留言」及其后的全部解读尾注；`scripts/import-tools-wiki.py` 内置同一裁剪规则与人工校准关键词，`chars / minutes / keywords / profile` 在 `catalog.json` 与 `section-worldview.json` 同步重算；`data.test.ts` 守卫「无图、无问答与留言/核心洞见/金句提炼、正文 4000–5200 字、目录元数据一致」。深度解读集中在第 7 条的地基页，不再散落在各讲尾部。
9. **板块深读 02–09（2026-12-25 增补）**：沿用「学习 · 九讲」与「基本世界观 · 地基」的内嵌折叠模式，02–09 每个板块内嵌可折叠的「<板块名> · 深读」子类目（默认收起，行内列该板块讲次的短名与职能 +「打开深读」），并各有一页独立深读（`#/learn/deep/<板块 id>`，`#/learn/deep/<板块 id>/<讲次>` 定位展开）：板块标题与主张、板块骨架（四层分组，每讲一格）、按层折叠读法（两段解读 + 容易读偏 / 怎么用 + 自检一问 + 去读原文）、踩在哪些地基上（`#/learn/diji/<001–006>`）、和别的板块怎么接（另一板块深读）、板块自检 4–6 问；数据拆在 `domain/tools/atlas/<板块>.ts`，由 `sectionAtlas.ts` 索引，通用页 `SectionAtlas.tsx` 与 `section-atlas.css` 复用 `fd-*` 视觉语言。深度解读是编者基于各讲原文的再创作，集中在此页，不改协议 / 存储 / Worker，深读路由先于 `#/learn/:tool` 匹配。
10. **02–09 正文只留正文（2026-12-25 增补）**：把第 8 条的裁剪规则推广到 02–09 的 93 讲——删导语摘要头、正文配图（清掉无引用 webp，只保留被卷首/尾声/附录/延伸阅读引用的 48 张）与「问答与留言 / 读者留言 / 回答与留言」及其后的全部解读尾注；`scripts/import-tools-wiki.py` 的 `trim_worldview_body` 泛化为 `trim_lecture_body`（问答标题或其后首个水平分隔线谁早取谁）并对所有编号讲次生效，073/076/095 关键词人工校准，`chars / minutes / keywords / profile` 在 9 个 section JSON 与 `catalog.json` 同步重算；`data.test.ts` 守卫 02–09 无图、无尾注、正文 4000–8500 字、目录一致、img 目录无孤儿 webp。
11. **移除附录《思考的框架》（2026-12-25 增补）**：把附录整块移出思维工具——`catalog.json` 删去 `appendix`，删除 `sections/section-appendix.json` 与仅被附录引用的 6 张 webp（配图余 42 张），首页目录组 12→11、分组头 10→9；`ToolRef.kind` / `ToolLocation` / `toolTotals` / `toolTag` / `toolKicker` 去掉 `appendix`，旧 `#/learn/a-*` 链接落到阅读页既有「没有找到这一篇」态；`scripts/import-tools-wiki.py` 不再导入附录，`data.test.ts` 守卫 `catalog` 无 `appendix`、`section-appendix.json` 不存在且 img 无孤儿 webp；不改协议 / 存储 / Worker，9 板块、卷首尾声、延伸阅读与子类目不变。
12. **移除「基本世界观模块答疑直播笔记」加餐与全部配图（2026-12-25 增补）**：`worldview` 板块的「延伸 · 基本世界观模块答疑直播笔记」从 `catalog.json` 与 `section-worldview.json` 删除（`extras` 清空，其余附加文档只剩成长战略的 2 篇）；`related.json` 22 篇延伸阅读去掉全部配图 Markdown，删除 `public/tools/img/` 剩余 42 张 webp；`classifyImage` 回收 `tools/img` 本地放行、`DocImage` 去掉 `LocalImage`；`scripts/import-tools-wiki.py` 跳过图片节点与直播笔记（`SKIP_TITLES`）、不再下载压缩配图；`vite.config.ts` 仍跳过 `/tools` 预缓存；`data.test.ts` 守卫全部正文无 `![`、无 `img` 目录、extras 只剩 2 篇；不改协议 / 存储 / Worker。
13. **首页改版为知识库总览风格（2026-12-25 增补）**：`#/learn` 不再用一页纸 + 长目录，改为与知识库总览同款版式：画布上的衬线标题与统计 ⓘ、唯一墨色主按钮「随机一个」、书签式「继续阅读」通栏（左缘金线 + 下一讲 + 所属板块）、卷首/尾声紧凑条、「全部板块 9」+ 网格/列表切换、三列彩色图标板块卡片（简介 / 下一讲 / 已读 x / n）。折叠偏好沿用 `note.tools.collapsed.v1`（未设置时默认全部收起，已设置沿用），新增本机视图偏好 `note.tools.view.v1`；网格模式点卡片在网格下方展开整行面板（窄屏单列改为卡片下方原地展开），列表模式为单张白纸行内展开；`learn` 路由主容器放宽到 1360px（九讲地图以 `.learn-home` 维持 696px 内宽），阅读页 / 地基页 / 深读页不变；新增 `sectionProgress` 统计板块已读与下一讲，不改协议 / 存储实体 / Worker。
14. **移除成长战略 2 篇「延伸」与 extras 机制（2026-12-25 增补）**：把 02 成长战略下的「万维钢：5个思维工具，加速自我成长」与「工程化设计手册」两篇附加文档从思维工具删除——`catalog.json` 与 9 个 section JSON 去掉 `extras` 字段，`sections/section-growth.json` 不再含两篇正文；`ToolExtra` / `ToolSection.extras` / `SectionContent.extras` / `ToolRef.kind` 的 `extra`、`ToolLocation`、`sectionToolRefs`、`loadToolDoc`、`ToolsHome` 的附加行与 `ToolRow` 的 `muted`、`COPY.toolsExtraTag`、`toolKicker` 的「延伸阅读」分支一并删除，旧 `#/learn/e-*` 链接落到阅读页「没有找到这一篇」态；`scripts/import-tools-wiki.py` 把两篇标题并入 `SKIP_TITLES` 且不再产出 extras，重导不会带回；`data.test.ts` 守卫目录与板块 JSON 无 `extras` 且不含两篇标题，不改协议 / 存储 / Worker，9 板块 99 讲、卷首尾声、22 篇延伸阅读与子类目不变。

## 边界

内容随版本发布、不联网拉取、不做站内编辑与全文搜索、不做课程平台/账号/社区/付费；导入内容仅作个人学习笔记用途；素材更新走导入脚本并在发布说明中注明。