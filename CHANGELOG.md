# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵循 SemVer（`0.x` 阶段次版本表里程碑，`protocol` 整数独立递增）。

> 写作规则（2026-12-23 起）：`## [Unreleased]` 只写用户可感知的变化，每条一句话、≤ 2 行，不写文件路径 / 测试 / 验证 / 偏差（`pnpm close-card --changelog` 会校验）；工程细节记在任务卡「实际改动与偏差」与提交里。0.1.0–0.1.5 条目保留了当时的工程记录，不再改写。

## [Unreleased]

### Added

- **文档选区浮条提示优化：平台键帽与 Markdown 语法**：文档编辑器选区浮条的按钮提示改用气泡显示当前平台的快捷键与 Markdown 写法，并区分 macOS 与 Windows / Linux 键帽。
- **思维工具体验打磨：板块原地展开、99 讲目录检索与阅读进度**：思维工具首页点板块卡片会在原地展开讲次、不再把刚点的卡片滚走，并新增 99 讲目录搜索；阅读页有顶部进度线与文末标记已读，从地基 / 板块脉络读完还能带着已读印记回到原处。
- **回看五页视觉一致性精炼（每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计）**：每日回顾、每周回顾、随机漫步、认知地图与记录统计的纸面、控件和空态风格统一，并修掉了统计目录遮挡、地图页头溢出和漫步小结裁切等细节问题。
- **知识库文档页整页一纸到底**：知识库文档页去掉独立白卡片，白底直接铺到窗口顶部和底部，左栏一条细线分隔，整页更一体。
- **文档页标题图标与标题同行**：有图标时图标显示在标题左侧同一行，不再独占一行把标题推下去。
- **全应用 AI 文案统一 + 文档 AI 交互样式打磨**：界面里的「大模型」统一改称「AI」，并优化了文档中问 AI、AI 改写与旁注面板的样式。
- **wrangler 部署模板与真实免费账号 CPU 实测**：自己部署的同步服务器单次批量上限收紧为推送 2 条、拉取 30 条，长时间同步更稳，其他设备会自动适配。
- **设置：通用去掉桌面客户端下载、并入每日回顾**：**设置 › 通用瘦身：去掉桌面客户端下载，每日回顾并入通用**：通用页不再放桌面客户端下载（仍可在关于页下载）；每日回顾不再是单独分类，并入通用页内分章，提醒与挑选范围在同一页调整。
- **回顾・本周一页 + 地图解读 2.0**：每周回顾可以把这一周收成一页，看完再决定要不要存成一张卡片；认知地图的解读多了两条可以接着写的建议，点一下就能复制。
- **联想・相关挑选 + 标签建议**：相关笔记里可让大模型挑出最相关的三条并各给一句理由；卡片菜单也能建议已有标签，点一下才加上。
- **文档 AI 起草：选区润色 / 改写 + 要点插入**：文档里选中一段可用大模型润色、精简、扩写或改写，先看差异再决定是否替换；文档要点也能一键插入到文末。
- **文档 AI 只读②：文档要点 + 文档问答**：在文档里，可以用大模型提炼要点，也可以在文末就这篇文档提问，答案会标出引用的小节。
- **文档 AI 只读①：选区问 AI**：在文档里选中一段，可以让它解释、反问，或找回想起的卡片
- **批注视角 + 周记批注 v2**：卡片批注可以换个视角再看一句，每周回顾多了三个关键词与一句拉扯
- **设置 › 智能 · 功能开关 + 配置摘要态 + 缓存与用量**：设置 › 智能新增功能开关与缓存用量：开启大模型后配置自动收成一行摘要，可逐项关闭批注 / 对读 / 周记 / 地图入口（缓存保留），按类型清除本机缓存，并查看只存本机的本月调用次数与 tokens
- **设置 › 智能 ·「大模型试一试」校样台**：设置 › 智能新增「大模型试一试」校样台：可选任务与示例、我的笔记或自己写的内容，左边看会发出去的提示词，右边看模型回复、耗时与 tokens，可再跑、复制并调本次参数，不写正式缓存也不动笔记。
- **编辑态选区浮条对齐飞书：下划线、字体颜色、背景颜色与清除格式**：文档编辑器支持下划线、字体颜色与背景颜色：选中文字可加下划线（⌘U）、设置字体色与背景色，配色面板支持自定义取色、复用我的配色和恢复默认，也能一键清除格式。
- **Windows 桌面端构建与发布链路（GitHub Actions + latest.json 合并）**：Windows 桌面端构建与更新清单接入 GitHub Actions，安装包将由 CI 打包并随版本发布。
- **文档与知识库 Markdown 导出（单篇 + 批量选择）**：文档页「…」菜单新增「导出」可直接导出当前文档为 Markdown；知识库首页「…」菜单新增「导出知识库」，可勾选文档批量导出，每篇文档对应一个 Markdown 文件（ZIP 打包）
- **启动与切换手感收尾：LCP、启动占位、设置冷开、滚动复位与离线壳预缓存**：打开应用首屏更快呈现，设置首次打开与切换页面更跟手；启动等待页换成居中的 note 字标与呼吸点，移动端侧栏遮罩带淡入
- **导入 / 清空本地库保留 schema 版本，重开不再退回空库**：导入备份或清空本地数据后重新打开应用不再变成空库，原有笔记与搜索索引恢复如常

- **文档中文标点后的加粗 / 斜体恢复识别**：文档里紧贴中文标点的 `**加粗**`、`*斜体*`（如「**……。**后面」）现在能正常显示为格式，不再露出原始星号。

## [0.2.0] - 2026-12-25

### Added

- **思维工具：板块「深读」改称「板块脉络」并重排首页入口行**：**思维工具：板块「深读」改称「板块脉络」并重排入口行**：每个板块下的深读入口改叫「板块脉络」，去掉重复标签与板块名，行右侧常驻「看脉络 →」一步进图；页面眉标、板块互接标签与引文署名同步改称。
- **文档大纲对标语雀重排：四级标题入大纲、清晰层级缩进与左轨**：文档大纲现在能显示四级标题，层级缩进更清晰，新增左侧竖轨、折叠三角与「全部折叠 / 展开」按钮。
- **思维工具：移除成长战略的两篇「延伸」**：成长战略板块不再显示「万维钢：5 个思维工具」与「工程化设计手册」两篇附加文档，只保留 15 讲正文。
- **思维工具首页按知识库总览风格重做（三列板块卡片 + 书签续读）**：思维工具首页改用知识库总览风格：三列板块卡片、书签式续读与网格/列表切换，点开板块即可原地看全部讲次。
- **07 领导者 / 08 演化者 / 09 高观点：板块深读页与收尾**：领导者、演化者、高观点三个板块也补上了深读页：每个板块一张骨架图把各讲接起来，可跳回原文。
- **04 学习教育 / 05 赚钱逻辑 / 06 参与者：板块深读页**：学习教育、赚钱逻辑、参与者三个板块也补上了深读页：一张骨架图看懂各讲关系，可回原文细读。
- **02–09 只留正文 + 通用板块深读系统 + 02 成长战略 / 03 决策判断深读**：02–09 八个板块也有深读页了：每个板块一张骨架图把各讲接起来，可跳回原文；99 讲原文只留正文，不再夹带配图与解读。
- **基本世界观：地基深读页 + 01 板块内嵌可折叠子类目 + 六讲只留正文**：思维工具「基本世界观」板块多了「地基」深读：六条世界观怎样托起后面的八个板块；六讲原文只留正文，不再夹带配图与解读。
- **「探索利用」改版为「思维工具」：9 板块 99 讲静态武器库 + 九讲子类目 + 知识库式首页**：探索利用改版为「思维工具」：内置 9 大板块 99 篇思维工具，学习九讲收进学习教育子类目，首页换成知识库式目录纸页，读完可直接桥接到自己的笔记。
- **切换手感收尾：入场动画缩到 120ms 纯淡入 + bench 知识库分层回归 + 消除入知识库占位闪屏**：页面切换更跟手：入场动画缩短为 120ms 纯淡入，知识库打开不再闪载入占位
- **知识库拆包与分层加载：docs.css 资产化 + 总览/知识库页/文档页/编辑器分级懒加载与空闲预热**：知识库打开更快：总览 / 知识库 / 文档 / 编辑器分层按需加载，停留时自动预热下一层，切换与进入编辑不再等加载
- **统计页拆包与延后渲染：ECharts 动态加载 + 首屏外章节延迟挂载**：打开记录统计页更快：图表改为滚到附近才加载，下方章节延后补齐，首屏不再等 ECharts 和整页 DOM
- **视图派生计算缓存与分钟时钟按天降噪**：再次进入认知地图、统计、每周回顾等页面不再整页重算，停留时每分钟也不卡一下
- **页面切换去 Suspense 揭示节流：过渡更新 + 可预取视图 + 意图/空闲预取**：切换到回顾、统计、知识库等页面不再闪「正在载入…」并卡约 300ms，悬停或空闲时提前备好页面，首开即呈现
- **编辑态语雀式块首胶囊、块菜单与选区浮条样式菜单**：文档编辑页的块操作更顺手：悬停块左侧胶囊可一键打开块菜单切换标题与列表、缩进、复制剪切删除或插入新块，选中文字也能用样式下拉直接换块类型。
- **知识库总览体验重构：书签式续读、内容线索卡片与紧凑分组收口**：知识库总览焕新：继续阅读改为书签式入口，卡片显示最近一篇文档与更新时间，网格与列表切换更清爽。
- **文档选区浮条：正文样式下拉可点击并按飞书文档风格重绘**：文档编辑时选中文字的浮动工具条已改版：段落样式下拉可以正常点开并切换正文或各级标题，外观更清爽。
- **设置「智能」极致打磨与本机智能能力升级**：设置 › 智能重排为清爽平铺分组，试一试支持示例、写一句与我的笔记；本机卡片联想升级并给出共同线索，相关笔记能看懂为什么想起它。
- **文档页编辑入口降摩擦与头部共享：点击正文进编辑、实时大纲与元信息**：阅读文档时单击正文就能直接进入编辑并定位到点击处；阅读与编辑共用同一文档头部，编辑中大纲实时更新、顶栏操作统一，退出编辑保持在原阅读位置。
- **编辑态块级对齐：提示块、代码块与表格**：文档编辑时提示块、代码块和表格与阅读页保持同一观感：提示块不再被迫切到源码，代码块可直接复制纯代码，窄屏表格可横向滚动。
- **编辑态引用与内链：卡片引用 / 嵌入、文档内链与斜杠插入**：文档编辑时可直接看到卡片引用胶囊、卡片摘要与文档内链；在斜杠菜单或块首「+」里搜索卡片与文档即可插入引用、嵌入和链接。
- **编辑态块首「+」手柄、块插入菜单与块级重排**：文档编辑时悬停或聚焦段落，左侧会出现「+」与拖拽手柄：可在上方插入任意块、拖动或用上移下移删除重排块。
- **编辑态上下文工具：撤掉置顶常驻工具栏，选区浮条与顶栏承接命令**：文档编辑时正文顶部不再吸常驻格式工具条：选中文字浮出样式与行内格式，完成编辑、源码切换、查找与更多收进顶栏。
- **文档编辑器极致打磨：缺陷修复与写作手感提升**：长文滚动后打开查找或插入链接不再跳回顶部，斜杠菜单按关键词过滤并在底部自动上翻，复制带格式内容同时保留 Markdown 与富文本，工具条收成单行、手机窄屏也能直接完成编辑；同时修复查找替换错位、按 Esc 连编辑一起退出、代码块粘贴被转成富文本和自动保存失败不提示等问题。
- **知识库文档阅读页参照语雀重排**：文档顶栏收成一行，标题独占整行不再被按钮挤成窄条；正文列表与小节间距更紧凑，右侧大纲改为可折叠的层级目录，复制来的长文档读起来更清爽。
- **菜单子菜单共享内核：三个标签/页题菜单复用键盘与定位**：修复标签页与「全部笔记」页题菜单宽度被压缩、窄屏内联子菜单重叠的问题；桌面端子菜单在右侧展开，空间不足自动翻到左侧。
- **快捷键速查焕新**：设置 › 快捷键补全知识库文档、搜索、回顾与桌面端快捷键，支持搜索、场景筛选和「按一下试试」；文档「更多」菜单新增「快捷键速查」入口与键帽提示。
- **大模型批注体验保持一致**：单卡批注与周记批注共用本机缓存与请求逻辑，首次预览、再问一句、清除与切换内容都表现一致。
- **桌面端 dmg 整包 ad-hoc 签名与发布校验**：macOS 安装包改为整包临时签名：别人下载首次打开走「系统设置 → 仍要打开」的正规放行，不再误报「已损坏」。
- **输入台与编辑态正文同字 + 富文本粘贴保留列表**：**输入台与编辑态正文同字、粘贴保留列表**：顶部输入框现在跟随你的阅读字体与字号偏好，与下方笔记编辑态长得一样；从下方复制带列表（无序 / 有序）或加粗、下划线的内容粘贴到输入框，会保留原有格式。
- **输入台与编辑态主行动键统一（主题色长条「记下」/ 图标方键「保存」）与共享输入壳**：顶部输入台的「记下」改为主题色长条按钮，笔记编辑态的「保存」改为同款纸飞机图标键。
- **同步设置页布局重排（更紧凑 / 逻辑更顺）**：同步设置页排版更紧凑：按 云同步 → 账号 → 设备 → 云端备份 → 服务器状态 的顺序排列，「添加新设备」收进设备分组头、恢复文件提示并入备份卡，服务器状态直接展示无需展开。
- **知识库文档页头部语雀化与彩色图标系统**：**知识库文档页头部与图标换新**：文档页顶栏改为语雀式两行布局（知识库面包屑 + 大图标标题行），知识库、文档与标签的 48 个预设图标统一显示为彩色圆角方块矢量图形，原有数据与同步保持兼容。
- **发版流程提速：E2E 并行 + 质量门去重 + 桌面与 E2E 并发**：发版流程更省时：桌面端构建与全量回归同时进行，校验不打折，下载与网页更新更快到位。
- **任务执行流程分档：快线 / 标准 / 复杂拆解与验收证据**：开发流程按任务档位执行：小改走快线不办仪式，复杂任务先拆解、每项验收都有证据可查。
- **知识库阅读体验视觉升维（对标语雀的现代纸页质感）**：知识库阅读页焕新：暖纸桌面上的白纸页、更清晰的无衬线标题与克制的金色点睛，长文阅读和编辑更安静耐看。
- **知识库细节打磨（对标语雀）：大纲序号与回顶、继续阅读与位置恢复、版式微调**：**知识库大纲与继续阅读**：文档大纲给一级标题编号，向下读超过一屏后可直接回到顶部；知识库总览新增「继续阅读」入口，回到上次读到的位置，内容有更新时回到开头。
- **知识库左栏目录行改为「目录 / 全部文档」菜单，定位按钮按需出现**：知识库左栏点击目录整行可切换「目录树 / 全部文档」平铺列表，「定位当前文档」只在打开文档时出现。
- **编辑器支持四级、五级标题**：格式工具条与斜杠菜单新增四级标题、五级标题，可设置和识别更深层级的标题。
- **文档树上下拖动排序（触摸长按）**：知识库文档树支持上下拖动排序：手机上长按文档即可拖动换位。
- **知识库批量导入 Markdown（+ 菜单入口）**：知识库左栏的「+」可以批量导入 Markdown 文档：一个文件生成一篇文档，非 Markdown、编码不符或超长文件会跳过并提示。
- **文档域数据库优化（索引 / 清理 / 本地历史热路径）**：知识库与文档数据更稳更快：注销账号会彻底清除知识库与文档，存储用量统计与本地历史保存也更准确高效。
- **知识库文档页整屏化、语雀式版式重排与编辑面板完善**：进入知识库后主界面左栏自动收起，文档阅读与编辑改为清爽的长文版式并展示大纲；编辑工具条补齐撤销重做、删除线、任务清单、缩进与表格，列表符号和换行显示恢复正常。
- **知识库页面像素级视觉优化（参照语雀）：去卡盒刊头 / 单张目录纸页 / 去盒左栏**：**知识库页面视觉重排（参照语雀）**：知识库首页改为无卡片的刊头加一张目录纸页，最近编辑与整库目录共用一套点线行样式，左栏收去卡片并把新建收为图标按钮，整体更清爽紧凑。
- **知识库体验优化 P0（参照语雀）：总览常用紧凑区 / 首页目录 / 操作收口 / ⌘J / 顶栏历史与常驻工具条**：知识库总览的常用区改为可收起的紧凑入口，卡片编辑与删除收进「…」菜单；知识库首页以整库目录为主，分组可折叠并记住，统计口径点 ⓘ 可看；文档顶栏直接打开历史版本，编辑时格式工具条常驻并显示当前样式，⌘J / Ctrl+J 可快速聚焦库内搜索。
- **文档本机版本历史：抽屉 + 就地 diff + 恢复**：**文档本机历史版本：抽屉回看、就地差异对比、命名与一键恢复**：文档「更多」里可打开本机历史版本，回看每次保存的差异、给版本命名，并一键恢复或复制某个旧版本。
- **文档写作模式：专注 / 打字机 / 段落聚焦**：文档写作支持专注模式、打字机居中与段落聚焦，三个开关独立可叠加，专注不记忆、其余全局记住。
- **文档图片：粘贴/拖拽/选文件插入、上传失败重试、附件归属与 GC 扩展**：知识库文档支持粘贴、拖拽和选图插入图片，自动压缩并随文档保存，失败可重试。
- **文档编辑器：Milkdown 所见即所得 + CodeMirror 源码模式 + 查找替换 + 自动保存与保真降级**：文档支持进入编辑：所见即所得与源码双模式自动保存，支持斜杠命令、选区格式工具条与查找替换。
- **知识库总览与知识库页：路由入口、首页/目录/文档树（拖拽悬停展开/结构撤销/排序偏好）与回收站文档分组**：新增知识库总览与知识库文档树，支持拖拽整理、键盘操作与撤销，回收站可恢复或彻底删除知识库与文档。
- **Web 文档数据层：store/docs store、hooks、outbox 接入、离线可写、本机历史与偏好**：知识库与文档的本地数据底座已就绪，离线也能保存知识库和文档，联网后自动同步。
- **知识库文档同步：Worker 新实体、能力协商与 SyncEngine 接入**：知识库与文档可在多设备间同步，支持冲突副本与离线草稿恢复
- **知识库文档地基：服务端 0008 迁移、本地 v7 与共享 schema/限额**：知识库文档的数据底座已就绪，后续版本将开放知识库与 Markdown 文档功能。

### Fixed

- **文档编辑器的误伤内容与保存提示问题**：修复查找后继续输入再替换会改错位置、斜杠菜单或链接浮层按 Esc 连编辑一起退出、代码块和纯文本粘贴被转成富文本、编辑态标题字号与阅读态不一致，以及自动保存失败被当成已保存、正文接近或超过 10 万字时不提示的问题。
- **文档编辑时标题框粘贴带格式文字**：把从网页或其他应用复制的文字粘贴到文档标题框时，内容会正确写入标题，不再跑进正文或粘贴无反应。
- **两个标签页同时打开时的等待提示**：同时打开两个标签页时，后打开的标签页会立即提示另一个标签页正在使用数据并等待自动接管，不再停在「正在打开本地数据」。

### Removed

- **设置里的平台标签「网页版 / 桌面客户端」**：设置左栏状态卡与「关于」版本号旁不再重复标注运行平台，界面更清爽。
- **知识库目录栏移除「文档树」标题与排序菜单**：目录栏更清爽：目录行右侧改为「定位当前文档」与「全部折叠 / 全部展开」，文档顺序改用手动拖拽或前移/后移调整。
- **更新日志去掉「查看完整变更」**：每个版本只保留提炼后的亮点，更新日志页更清爽。

## [0.1.6] - 2026-12-24

### Added

- **同步反馈与大批量积压加速**：同步中断时不再显示成「刚刚同步」，会说明原因；大批量同步能看到已推与剩余条数，首次同步更快。
- **问句台账（R8）**：回顾某张笔记时，会提示上次在这里问过的问题；写一句回应后，这个问题就不再打扰你。
- **地图荒高地标记与设为今天的回顾范围（R7 收尾）**：认知地图会标出近 30 天没有新笔记的荒高地，还能把一片标签高地一键设为今天的回顾范围。
- **收步写卡与单卡批注并入边线索（R6 收尾二）**：漫步收步后可以把这一程写成一张笔记，或把沿途一问带回回顾；同一张笔记从不同线索走到时批注不再串页。
- **统计页「回看」分区（R9）**：统计页新增「回看」：本周和本月看了多少、回应了多少、走了多少步，只记在本机。
- **漫步旧程回看与续走（R6 收尾一）**：漫步收步后能看到最近几程，点一下就能回到那一程接着走。
- **回看回路第 3 波：漫步留痕与认知地图时间窗（R6–R7 起步）**：漫步收步会留下最近十程的足迹；认知地图可以切到全部、近 90 天或今年来看。
- **回看回路第 2 波：每周重读覆盖优先、探索利用桥接语义召回与讲次标签（R4–R5）**：每周重读会避开最近看过的笔记；探索利用能按主题找到你写过的相关内容，练习卡按讲次归档。
- **回看回路第 1 波：口径对齐、回看事件账本与每日回顾反馈（R1–R3）**：每日回顾可以跳过、写一句回应；看过的笔记与连续记录只做温和呈现。
- **同步设置去技术化：note 账号主路径与折叠式账号安全**：「同步」设置更简单：打开云同步即可登录 note 账号，账号与安全里的修改密码、删除账号等按需展开。

### Removed

- **下架连接令牌**：设置里不再提供面向脚本与快捷指令的连接令牌，云同步与日常记录不受影响。
- **下线通行密钥（免密登录）**：设置里的通行密钥添加/移除与「用通行密钥登录」入口已移除，登录继续使用邮箱与密码。

### Changed

- **设置左栏分组更清楚**：左侧分类按「偏好 / 同步与隐私 / 数据 / 更多」分组排列，每日回顾归入偏好、网络与隐私紧跟在同步之后，底部状态卡的版本号单独成行。
- **界面文案更统一**：统计、账号、同步与学习图示里的提示文字收敛为同一套说法，数字单位与星期写法一致；界面统一称「笔记」，「张」只用于图片。

### Fixed

- **关闭本地数据库时的挂起请求**：关闭或异常时不再留下等待中的请求，界面不会卡在加载状态。
- **关于页版本亮点**：补齐 0.1.5 的更新摘要，设置 → 关于里能看到完整的版本亮点。

## [0.1.5] - 2026-12-23

### Added

- **M60-03 附件就绪合流：服务端 `missing` 回执（P2）**：完成：PushStatus 增 missing（PushResult.missing 列缺失附件 id），planNotePut 缺附件返回 missing 不写 mutation_results；apply 保留同 mutationId 不屏蔽，engine 增 onMissingAttachments（同次补传重推最多 2 次，失败则暂停出站+needsRetry），outbox 去掉 isAttachmentReady 前置过滤；useSync 改注入 onMissingAttachments（flushAttachments + 登记表复核）；flomo 测试传输改 sync/snapshot。；验证：packages/sync 37 例、worker 84 例（含 missing→PUT 附件→同 mutationId 重推 applied、双设备集成）、web syncTransport/dedupeActions/flomo 16 例、pnpm check 全绿。；偏差：旧 Worker 的 invalid 在新客户端仍按原语义屏蔽并提示；新 Worker 的 missing 旧客户端落入 default retry（保留待发）。
- **M60-02 同步实现收敛（P1）：统一出站批次与裁决 handler 表**：完成：新增 packages/sync/src/outbox.ts（OutboxItem / selectOutbox / hasOutgoing 单一筛选口径，顺序 delete 待发→dirty 卡片→setting，setting 占 1 槽），engine 去掉平行 pendings 数组与 setting.put 分支；Worker 拆出 push-plan-ops.ts（PLANNERS 处理器表：planNotePut/planNoteDelete/planSettingPut），planBatch 只做幂等与分发。；验证：packages/sync 37 例、worker 84 例通过；新增混合批次（delete+note.put+setting.put）客户端与 Worker 用例各一。；偏差：wire 形状不变；sync.test.ts「请求级非原子」的 invalid 样例由缺附件改为非法 noteId（缺附件在 M60-03 改回 missing）。
- **M60-01 同步单往返：`POST /api/v1/sync`（P0）**：完成：新增 POST /api/v1/sync（handleSync 先 handlePush 后 handlePull 合并响应；旧 /sync/push、/sync/pull 保留兼容）、core SyncRequest/SyncResponse、客户端 SyncTransport 收敛为 sync+snapshot（404 回退旧 push+pull）、SyncEngine 重写为单循环（MAX_SYNC_ROUNDS=400，先回执后拉取，reset 重走快照）。；验证：packages/sync 单测、worker 全部测试、web syncTransport 2 例与 dedupeActions 3 例通过。；偏差：协议仍 v3 纯加法；httpTransport legacySync 补显式返回类型。
- **M59-01 认知地图体验深度优化：命名干净、地形可探索、面板可达、地形可保存**：命名清洗与去重（原始 ID/链接不成名、≤12 字素、线索词优先复现词）；总高地硬上限 12 且裁剪最小内容簇并入零星随记不丢卡片；修复最强牵引不涉及最大高地时的解读误报，总览补「牵引最紧」与近 30 天 +N。画布抽出 mapView 支持触屏单指平移/双指缩放、缩放反向补偿与标签限宽省略、选中自动回到视野；面板切换恢复滚动并归还焦点；新增「保存地形图」经 mapExport 导出独立 SVG（颜色读 --map-*，不联网）。验证：pnpm verify 全绿；map 域单测 39 例、e2e/map.spec.ts 4 例、浅/深/移动截图目检通过；偏差：新增 mapNames/mapView/mapExport 模块与单测。
- **M58-01 设置区分网页版与桌面客户端（含网页版下载客户端引导）**：完成：设置新增平台判定与标识（左栏状态卡与关于版本行显示网页版 / macOS 客户端 / 桌面客户端）；网页版在通用与关于展示下载 macOS 客户端引导（指向 Releases 最新页，移动端改为仅 macOS 提示），桌面端不显示下载与安装到主屏；快捷键、代理、缓存占用文案按环境区分。；验证：pnpm verify 全绿；新增 platformCopy 单测 3 例与 settings-platform E2E 2 例，a11y / settings-smart / settings-network / desktop-update / visual 快照通过。；偏差：新文案独立放懒加载 platformCopy.ts（不进首屏 COPY）；移除未使用的旧 proxyDesc。
- **M56-02 周记批注（L2）**：实现每周回顾页周记批注（L2）：独立两句「看见 + 一问」契约、周快照缓存与按需入口，测试与文档回写完成
- **M57-01 设置导入导出：预览校验、图片恢复、合并导入与 flomo 选择体验**：完成：新增 backupImport（JSON/ZIP(deflate) 预览校验、manifest 哈希/计数核对、覆盖/合并计划与导入、ZIP 图片恢复原图/缩略图，动态加载）；设置导入导出界面增加内容概要/样例/完整性、覆盖/合并单选、确认前先导出、导出大小与上次文件信息、拖拽导入；flomo 支持逐条勾选/全选/展开/进度/内联结果；snapshot 保留 unlockAt；download 拆出小模块降低首屏体积。；验证：pnpm verify 全绿（JS 198.6/200KB、CSS 14.8/15KB）；新增 backupImport/exportStamp/transferCopy 单测 16 例；settings-data（3 例）、a11y、visual（5 例）E2E 通过，浅/深/390px 与预览阶段截图目检。；偏差：合并导入仅新增备份中未删除且本机不存在的卡片（跳过回收站与重复）；恢复图片只写本机 Blob 不改附件登记，避免干扰同步上传状态；未改导出格式与服务端协议。
- **M56-01 相关笔记双栏「对读批注」（P2）**：内核新增只读类对读提示词（懒加载模块）、双卡各 ≤800 截断、对读预览摘要与独立缓存命名空间 note.annot.v2.pair.*（与单卡互不覆盖、删卡双向清理）；相关笔记弹窗右栏每张相关卡工具栏「对读批注」、左栏本笔记下方引子+页边朱批，编辑/切换/关开关/窄屏复位，autoAsk 每次挂载只邀请一次；pnpm verify 全绿（JS 199.8/200 KB、CSS 14.9/15 KB），新增单测 5 例与 e2e 4 例，浅/深/390px 目检。
- **M55-02 每日回顾与每周回顾的按需批注入口**：新增 AnnotationEntry 共享入口（收起一行小字「请它批注/查看批注」，点开懒加载 AnnotationNote autoAsk，可收起、换卡复位、拦截触摸防横滑）；ReviewStage 卡片下方/翻页上方接入并按 .review-annot 留白，ReviewView 翻卡键盘忽略 .annot；WeeklyView 重读三张/全部卡片以 inline 入口接入，与时间线卡片菜单共享同一批注缓存；e2e 覆盖每周共享缓存与每日回顾流程，浅/深/390px 目检。
- **M55-01 时间线卡片「…」菜单批注入口**：时间线卡片「…」菜单懒加载批注项（请它批注/查看批注）；卡片内按需展开 AnnotationNote（autoAsk 首次预览、可收起）；MemoCard/MemoMenu 默认菜单入口，MemoList 的「那年今日」与相关笔记旁路；删卡时动态加载清批注；首屏预算 JS 199.7/200 KB、CSS 14.9/15 KB 达标；e2e 覆盖关总开关无入口与菜单预览/缓存复用/删卡清理，浅深与 390px 目检。
- **M54-02 页边朱批：批注组件、关于批注浮层与首次发送预览**：页边朱批：新增 AnnotationNote 组件与 styles/annotation.css（左金线 + 衬线正文 + 署名签、关于批注浮层、首次发送预览、沉默/错误态、看本机提示/回到批注、关总开关不读不显示缓存）；WalkStage 接入并移除旧虚线框；SettingsLlm 加哲学小字与 #/settings/smart 深链；e2e/llm-annotation.spec.ts 新增，settings-llm/walk 回归通过，浅深与 390px 截图目检。
- **M54-01 「大模型批注」内核：提示词 v2、沉默与缓存 v2**：批注内核：新增 domain/ai/annotation.ts（prompt v2 四类问法、沉默哨兵、问句契约与 60 字限长、1200/240/线索 3+3 截断、缓存 v2 100 条淘汰/同卡旧哈希清理/清单条清卡、首次预览标记）与 design/annotationCopy.ts；api/llm requestAnnotation 取代 requestGuideAnnotation；walk/guide 只留本机提示；llmCache 前缀加 note.annot. 并保留旧前缀可清；单测 51 例覆盖。
- **M53-01 接入大语言模型 API：入口与基础能力（ADR-0032）**：新增设置 › 智能 › 大模型增强（可选）入口与 OpenAI 兼容客户端：配置校验/请求响应纯函数/错误分类/本机缓存清理 + 单测；漫步批注与地图解读按需触发并可清缓存；adr-0032 + e2e/settings-llm.spec.ts，verify 全绿。
- **M53-01 后续 · 设置「智能」与大模型增强体验优化**：左栏分类「本地智能」更名「智能」，概览与副标题改为「本机打底、大模型按需增强」；服务商预设按 2026-12 官方文档更新（DeepSeek 地址 `https://api.deepseek.com`、主推 `deepseek-flash` / `deepseek-v4-pro`，并更新 GLM / Kimi / 方舟 / OpenAI 预填模型）；模型提供常用模型一键切换；API 地址下方实时显示实际请求端点；字段级即时校验（未触碰不报红）与开关禁用原因说明；DeepSeek 官方密钥获取入口；切换服务商自动清空旧密钥避免误发；测试连接显示耗时；DeepSeek 探针与一句话批注显式关闭思考模式以更快返回（其它服务商不发送该参数）；卡片改为三段式表单布局（头部状态 / 双列表单 / 底部连接检查），窄屏单列，测试通过未开启时就地「立即启用」，回车可触发测试。
- **M52-01 设置板块视觉细节优化（对齐主页面设计语言）**：弹窗/左栏/右栏对齐主页面设计语言：弹窗复用纸纹 + 暖光底与受光边，左栏衬线标题 + 金色句点、激活项改为淡金水洗 + 金色图标，右栏标题上方加小金签、标题区与 680px 内容列同宽居中，分组头改为衬线小标题 + 渐隐发丝线，分组卡/更新日志卡改为纸面渐变 + shadow-sm + sheen，关闭按钮改 10px 圆角。；面板内 .field/.field-select 改柔发丝描边 + 纸面渐变 + 暖金柔光焦点环；SettingsPrimitives 分组头去掉空占位节点，不影响行为。；验证：verify:guards、web typecheck、copy/tokens 单测、settings-* / cohesion / a11y 16 例通过；视觉快照仅更新 settings-desktop-light 与 sync-settings-desktop-dark，首页快照不变。
- **相关笔记双栏弹窗打磨（卡片星标「想起另一张」）**：卡片星标不再展开内联列表，改为打开「相关笔记」双栏弹窗——左侧本笔记、右侧至多 8 条相关卡片（「相关度 N%」进度条 + 共同标签高亮 + 按相近程度排序）；两栏直接复用主页面卡片，编辑/置顶/历史版本/复制正文/复制链接/删除/标签/图片/菜单操作与时间线完全一致；右栏星标可切换当前笔记并支持「返回上一张」栈，左栏提供「在时间线中查看」；删除当前笔记自动回退或关闭，相关卡片实时重算；移动端 <768px 收为单栏 + 「本笔记 / 相关笔记 N」分段页签；菜单在滚动容器内自动滚入可视区，弹窗高度自适应且内容独立滚动；弹窗组件与样式懒加载不占首屏。文案独立 `design/relatedCopy.ts`、事件总线 `domain/notes/relatedOpen.ts`、弹窗 `views/RelatedDialog.tsx` + `components/RelatedDialogHost.tsx`；`DialogShell` 支持 `overlayClassName` / `paused`（历史版本/搜索叠层时让出 Esc/Tab 接管）。验证：related/copy 单测 23 例、`e2e/related-dialog.spec.ts` 10 例（含 390px 页签、Esc、菜单裁切、长文滚动、删除撤销、标签跳转）、cohesion/settings-smart/a11y/critical-path E2E 通过，`pnpm verify` 全绿（首屏 JS 193.6/200KB、CSS 14.9/15KB），浅/深/移动截图目检。
- **全部笔记顶栏页题与吸顶顶栏**：首页（无筛选）桌面端顶栏左侧显示衬线页题「全部笔记」（`.top-title`，对齐搜索触发器，参考 flomo）+ 下拉菜单「∨」（排序方式 / 多选笔记 / 导出，排序偏好本地记忆），标签/日期/分类仍为面包屑；顶栏全断点吸顶但不铺底色（滚动后 `::before` 纸底色渐变遮罩羽化盖住页题与搜索框下压过的卡片，不再出现硬底色带与透字），滚动笔记时页题/面包屑、搜索框与输入台（`.composer-dock`，`top: var(--topbar-h)`）一起固定，日期分组头吸顶偏移同步改到顶栏下。
- **M50-01 主页面核心体验细节打磨（写得更顺手、反馈看得见、信息更安静）**：主输入台支持粘贴与拖入图片（含卡片编辑态），RichEditor 补 onPasteImages 并拆出 RichCompletionList.tsx；Composer 加拖入遮罩、平台化键帽与「N 字」，copy.ts 拆出 composerCopy.ts 以守住 600 行。；窄屏/粗指针输入台改为「正文+发送同排 / 工具行独立」两行网格（390px 214→128px、320px ≤180px，≤374px 收窄内边距），窄屏隐藏键帽与字数防抖动；新增 useFreshNote（发送后列表回顶 + is-fresh）、scroll.ts/BackTop（>720px 出现，含 reduced-motion）、当前导航再点回顶、侧栏零计数 .is-zero 弱化。；验证：copy.test 新断言、e2e/home-polish.spec.ts 7 例与 visual（快照仅 mobile 更新）通过；experience/cohesion/rich-editor/category-filter/a11y 36 passed；pnpm verify 全绿（JS 193.5/200KB、CSS 14.9/15KB）。偏差：窄屏不显示桌面键帽与实时字数；未整仓提交（工作树含其它会话改动）。
- **M51-01 设置「网络与隐私」：联网开关、隐私边界与按需加载图片**：设置新增「网络与隐私」：自动加载网络图片与自动检查更新开关（设备本地、默认开启，图片关闭后占位点击加载，更新关闭后桌面/移动自动检查全跳过），使用统计/崩溃报告/数据去向与网络代理只读说明
- **M49-01 工程配置与依赖治理深度优化（package.json / pnpm catalog / Turbo / CI）**：依赖版本收敛到 pnpm catalog（@types/node 26.6.12 / typescript 7.1.2 / vitest 5.1.2 / zod 4.6.7）；core/db/sync/local-db/web/worker 显式声明 typescript/vitest/@types/node，根只留根级工具（不再提供可继承 bin），纯库包补 sideEffects:false、根 engines 补 pnpm>=12。；Turbo：globalDependencies 覆盖 tsconfig.base.json/pnpm-workspace.yaml，build.inputs 补 CHANGELOG.md 与 packages/*/src（dry-run 验证哈希会随上游源码/CHANGELOG 变化）；CI 缓存 .turbo 并关闭遥测。；删除入库的 apps/web/tsconfig.tsbuildinfo 并忽略 *.tsbuildinfo；验证：pnpm install --frozen-lockfile 离线通过、pnpm check 冷跑 12/12、pnpm verify 全绿（首屏预算不回归）。
- **M48-01 数据库设计深度优化（索引 / GC / 写入热路径）**：服务端迁移 0007：移除冗余/未命中索引（changes_entity/changes_created/notes_pinned），重建 notes 时间线(created_at,id) 与附件 GC 复合表达式索引，补齐 revision/mutation/session/pair/challenge 维护索引；维护任务孤儿引用改为单次 json_each 扫描并新增过期/撤销会话清理（MaintenanceResult 增加 sessions）。；本地迁移 v6（TS/Rust 同步）：idx_notes_timeline、匹配排序的 idx_notes_dirty、pending_mutations(note_id) 唯一索引；TS/Rust putNote 在正文未变时跳过 FTS 与标签重建。；验证：pnpm verify 全绿（新增 Worker 迁移/维护/会话与 local-db 迁移/写入 spy/Rust 契约测试），deploy/ 已重新生成。
- **M47-01 设置「笔记去重」：清理重复导入留下的重复卡片**：完成：设置 › 数据新增「笔记去重」分类，按「创建时间 + 归整正文（忽略换行风格与首尾空白）」扫描普通卡片并预览最多 5 组；确认后每组保留一张（优先已同步/置顶/附件多/最近更新），合并置顶与附件（≤9），其余移入回收站并支持行内撤销；无重复按钮禁用，文案独立在 dedupeCopy.ts。实现：domain/notes/dedupe.ts 与 app/dedupeActions.ts 承载纯逻辑、扫描/清理/撤销写操作，SettingsCallbacks 增加 scan/dedupe/undo 并在清理/撤销后刷新与后台同步；设置导航数据分组插入 dedupe，E2E 与截图脚本同步。验证：web 单测（dedupe 6 例 + dedupeActions 3 例 + dedupeCopy 2 例）、settings-dedupe/a11y/settings-smart/settings-data E2E、pnpm verify 全绿与浅/深/移动截图目检；偏差：补齐基线缺失的 0.1.4 更新日志摘要以使 verify 全绿。

### Fixed

- **M53-01 可选大模型：推理模型与兼容响应导致「内容无法解析」**：移除各任务请求里的 `temperature` / `max_tokens`（推理模型思考占满额度时 `content` 为空），响应解析兼容 SSE 分片、夹带说明的 JSON 与内联 `<think>` 思考块；错误细分为 `bad_response` / `truncated` / `empty_reply` / `invalid_output` 并给出对应提示，超时调整为探针 30s / 批注 60s / 地图 90s；单测与 settings-llm e2e 回归通过。
- **自部署健康检查支持代理**：`scripts/selfhost.mjs` 的 `fetchHealth` 在设置 `HTTPS_PROXY` / `HTTP_PROXY` 时改用 curl 走代理（Node fetch 不读取代理环境变量），修复国内网络直连 `*.workers.dev` 超时导致 `selfhost:upgrade` 健康检查与 `selfhost:doctor` 误报失败。

## [0.1.4] - 2026-12-22

### Added

- **M45-01 账号与安全交互精修**：修改密码实时提示还差位数/两次不一致/两次一致并支持明文切换与大写锁定提示，提交中「正在修改…」；Passkey 添加「等待验证…」、取消改为中性提示、成功带名称反馈，列表补图标徽标、相对最近使用与加载骨架；个人 API Token 新值全宽高亮并自动聚焦全选，复制失败自动选中并提示手动复制，「我已保存」收起并回焦；Passkey 移除、Token 撤销、删除账号统一改为页内二次确认（Esc 只退出确认并回焦，删除账号默认焦点在「取消」、淡红确认块、密码错误回焦重试）；`fetchPasskeys/fetchApiTokens` 非 200 走失败重试而非伪装空态；新增 `accountSecurity` 纯校验与 `e2e/account-security.spec.ts` 6 例（含 axe）。
- **置顶标签分组可折叠**：侧栏「置顶标签」小标题恢复为可点击折叠/展开（`aria-expanded`、箭头旋转），折叠状态存 `note.tagTree.pinnedOpen.v1`，与「全部标签」独立记忆，默认展开；没有置顶标签时整块仍不显示；两个分组小标题统一为置顶标签的小号灰字 + 全部标签的细箭头（`IconChevron`，收起指右、展开指下）。
- **侧栏标签栏与顶部统计再排布**：「全部标签」改为可展开/收起的折叠栏（`TagAllBar`，状态存 `note.tagTree.allOpen.v1`，默认展开，触屏 44px），搜索与排序入口从原「标签 N」标题栏移到这一行右侧，折叠时点搜索自动展开；置顶块小标题同样可折叠并各自记忆状态；标签总数上移到侧栏顶部统计，顶部「卡片」改为「笔记」，统计改为 2×2 四格（27px 衬线数字，长数字单行省略），视觉系统 §4.1/§5.18 同步。
- **侧栏置顶标签独立分组**：置顶标签从全量标签树中抽出，在侧栏标签区顶部单独成块「置顶标签」（扁平列表、完整路径、可折叠并记住状态），下方加「全部标签」小标题进入完整标签树；没有置顶标签时整块不显示；置顶不再参与树内排序与排序弹窗的移动边界（`buildTagTree` / `defaultSortTree` / `moveTagBy` / `canDropTag`），新增 `pinnedTagList` 与 `TagPinned` 组件；ADR-0020 与视觉系统 §5.17/§5.18 同步。
- **标签排序弹窗：参考标签树设计并优化排序体验**：排序弹窗直接复用标签树的行高、悬停、子级缩进与引导线、`#`/箭头同位、置顶图钉与卡片计数（父标签为含子级去重数）；新增「展开全部 / 收起全部」、置顶与普通标签分隔线、常显的上移/下移按钮（触屏隐藏拖拽把手、44px 目标）、「恢复默认」默认顺序提示与移动后的读屏播报；`SortNode` 补 `totalCount` 与 `findSortNode` / `parentKeys`。验证：web 单测（tagSort 新增 1 例）、`e2e/tag-sort.spec.ts` 通过、`pnpm verify` 全绿（首屏 JS 186.6/200KB、CSS 14.9/15KB），浅/深/移动与置顶/展开全部/焦点/拖放截图目检。
- **M44-01 回收站：清空、单卡彻底删除与删除时间**：完成：回收站卡片与时间胶囊显示「删除于 YYYY-MM-DD HH:mm:ss」+到期倒计时（≤1 天标红），右上角收敛为常显「…」菜单（恢复/彻底删除），单卡彻底删除走内联确认（焦点默认取消、Esc 取消并回焦），页头「清空回收站」展开带数量的不可恢复确认条（Esc 取消、变空自动收起），空态补去向说明；文案拆至 trashCopy.ts 守 600 行红线。；协议与同步：新增 note.delete（加法，不升协议版本）：Worker 物理删除 notes/note_revisions、解绑附件并写 changes op=delete，远端已恢复且更新时返回 conflict；pull 下发无快照删除变更；旧服务端 invalid 时卡片放回回收站并提示。本地库迁移 v5（pending_mutations.kind）TS/Rust 同步，engine.purgeNote + 拉取删除应用 + 待发不复活。；验证：core/sync/worker/local-db（含 Rust 契约）/web 单测与 pnpm verify 全绿（首屏 JS 186.4/200KB、CSS 14.9/15KB）；e2e/trash.spec.ts 3 例（含 axe）通过，浅/深/移动截图目检。偏差：无。
- **M43-02 认知地图导航层级：与每日回顾平级的一级入口**：认知地图从「随机漫步」子项提升为侧栏一级入口（与每日回顾等平级），SideNav 收敛为 NAV_ITEMS 单一数据驱动并移除特判与子项样式；规范路由 #/map，旧 #/random/map 保留兼容；页头去掉「随机漫步 ·」前缀，router/e2e/截图脚本与 ADR/visual-system 同步。
- **M43-01 认知地图：等高线地形、金色高地、本机解读与大模型命名/解读接缝**：在「随机漫步」下新增认知地图（#/random/map）：domain/map 建图/布局/牵引边/等高线/本机解读与大模型命名解读缓存接缝、mapCopy 文案、SideNav 侧栏子项与随机漫步页头入口、墨色等高线 SVG 舞台 + HTML 节点（缩放/平移/复位/Esc）、总览与高地详情面板（线索词/相连高地/代表卡片/看标签/从这里开始漫步）、懒加载 map.css 与 --map-* 固定暗色令牌。偏差：仅 map 视图放宽 <main> 到 1180px；本版本零网络请求。验证：map 单测 18 例 + e2e 3 例（axe 0 serious/critical）+ 浅/深/移动截图目检；pnpm verify 全绿（JS 185.2/200KB、CSS 14.9/15KB）。
- **M41-01 随机漫步升级：循迹 / 随缘双步法、可解释线索与大模型向导接缝**：随机漫步升级为循迹/随缘双步法：domain/walk（线索、候选相关度、足迹/边去重、会话持久化、本机沿途一问与可选大模型批注接缝）、walkCopy 文案、设置「漫步向导」开关、WalkCover/Trail/Stage/Summary 与懒加载 walk.css；e2e/walk.spec.ts 3 例通过、axe 无 serious/critical；pnpm verify 全绿（首屏 JS 183.3KB / CSS 14.7KB）。
- **M42-01 每周回顾「一页周记」体验改版**：完成：每周回顾收拢为一张周报纸——周签日历撕页 + `weeklyStory` 人话首句 + 温和留白提示 + 「常写」金印章、四格数字并入页脚批注、七日柱状节律（等比柱高 + 错峰入场 + 峰值/今天强调）、活跃标签首个轻强调、「重读三张」补确定性说明、选周改为锚定浮层并带张数进度条、空周虚线纸页；新增 `weekSlip/weeklyDayBar/weeklyElapsedDays` 纯函数与 `weeklyStory/weeklyRestNote/weeklySlipMonth/weeklySlipEnd` 文案模板及单测。；偏差：统计口径/确定性抽卡算法/协议与路由未变，原 E2E 语义全部保留未改断言；`≤639px` 重排保持 44px 触控目标。；验证：weekly/copy 单测、`e2e/weekly.spec.ts` 2 例与 axe 每周回顾 0 违规、`pnpm verify` 全绿（JS 181.6/200KB、CSS 14.7/15KB），浅/深/移动与 54 张满周、选周浮层、空周截图目检通过。
- **M40-01 学习模块「学习 · 九讲」**：完成：侧栏随机漫步下新增「学习」模块（#/learn）：三卷九讲内容（表征/图式/心智模型、默会知识、可取的困难、综合调研、自主支持、拥抱与桥接、认知负荷、ICAP、刻意练习）、三问罗盘卷首与九讲地图、讲义阅读（图示/金句/带走三件事/工具的反身/试一试）、关键词桥接用户卡片并可当场写带 #学习 标签的卡片、九题学习体检（三问画像+推荐三讲）、本机已读/已练与体检结果。；偏差：内容按卷拆三文件、样式在懒加载 styles/learn.css，视图分块约 25KB gzip 不进首屏（预算 JS 180.9/200KB、CSS 14.7/15KB）；进度与体检仅 localStorage 不同步；截图脚本新增 learn/learn-lesson 场景，e2e/learn.spec.ts 3 例通过。；验证：web 单测 66 文件 371 例全过（新增 learn 4 文件 21 例 + router/copy 断言），pnpm verify 全绿，1440×900 浅/深与 390×844 截图目检、axe 无 serious/critical。
- **M40-01 学习模块二次打磨**：桥接头部显示总相关数、长片段按首个命中词开窗并提示「共 N 张相关，先看最相关的 M 张」；写卡片草稿按讲暂存（刷新不丢、记下清除）并支持 ⌘/Ctrl+Enter 提交；学习体检记录带时间戳（兼容旧格式）、结果页新增画像一句话/测于时间/推荐来源题号与题干/「先读 · 讲名」主按钮，再测一次保留旧结果，说明页补三问胶囊；地图主按钮按进度三分支、体检面板显示「上次画像」，已读/已练状态点区分空心金环与实心金点；讲义九点进度条补 aria-label、末讲翻页显示「九讲读完了」。验证：单测、e2e 3 例、axe、pnpm verify 全绿。
- **M39-01 认证简化（服务端 PBKDF2，先做 CPU spike）**：完成：服务端 PBKDF2-SHA256 100k（16 字节盐、pbkdf2-sha256$100000$salt$hash）；/auth/setup|login 只收邮箱+密码、/auth/params 只返 needsSetup/email、改密 {newPassword}、删号 {confirm:'DELETE',password}；Web 移除 hash-wasm/authParams，直传密码并更新 lockfile。偏差：CPU spike 仅本地 workerd 20 次中位 6ms（5–7ms），真实 Cloudflare 账号 wrangler tail 因出网受限未采集（已删除临时 probe Worker），需升级时复核；旧协议 2 账号需 recovery:owner+重设 /setup。验证：platform/setup/api 等 worker 72 例与 web 单测通过；pnpm verify 全绿。
- **M38-01 维护 Cron 化**：完成：Worker 导出 runScheduled 与 scheduled 处理器（ensureSchema+handleMaintenance），wrangler.toml/wrangler.selfhost.toml/selfhost-bundle 加入 */10 Cron；MaintenanceResult 增加 changes/pairTokens，新增 changes 裁剪（30 天且 seq<=maxSeq-2000，单步 500）与过期配对链接清理；/maintenance/run 保留手动/测试共用同一函数。偏差：selfhost-lib 测试正则同步 /pair；deploy/ 重新生成。验证：worker platform.test.ts 覆盖 scheduled；pnpm verify 全绿。
- **M37-01 同步协议 v3（快照、changes 索引化与裁剪、批量裁决）**：完成：协议 v3：PROTOCOL_VERSION=3、push 默认 20 上限 50、SnapshotResponse/PullResponse.reset、移除 lastMaintenanceAt 与客户端维护循环；迁移 0006 重建 changes（去 payload、索引化）、新增 pair_tokens；snapshot 接口 keyset 分页；pull 页内去重 JOIN 当前行并返回 reset；push-plan 预览+单 db.batch 整批原子、约束冲突整批回滚重裁 ≤2；changes 裁剪 30 天且保留 2000 条。偏差：v2 不兼容（426）；备份生成/恢复脚本不再写 changes.payload；backup-restore 测试与 flomo 桩已更新。验证：sync/worker 全部测试通过；pnpm verify 全绿。
- **M36-01 服务端单页初始化 + 部署/Agent 文档**：完成：单页 /setup（邮箱+密码≥12+可选初始化口令；无 SETUP_TOKEN 开放首个访问者、有条件写防并发；有则常量时间校验），删除 /api/v1/setup/status|claim 与 60 分钟窗口；新增 scripts/recovery-owner.mjs 与 recovery:owner；selfhost 文案与 deploy/ 重建（0001–0006、*/10 Cron）；重写 deploy.md 并新增 AGENT-INSTALL/AGENT-UPGRADE。偏差：旧 /#setup= 链接不兼容，旧部署需 recovery:owner 后重设。验证：worker setup/platform 测试、selfhost-lib 6 例通过；pnpm verify 全绿。
- **M35-01 一次性配对链接**：完成：一次性配对链接：/api/v1/pair/start（每设备 60s 1 次、作废旧链接、默认 10 分钟、仅存 SHA-256）与 /pair/claim（IP 20 次/分、原子消费、Web Cookie/桌面 token、统一失效提示）；Worker /pair 页与 run_worker_first；Web parsePairLink+测试、设置页生成/复制/有效期与粘贴认领并刷新会话。偏差：TTL 可经 PAIR_TTL_SECONDS 5–60 分钟配置；设备认领 upsert；recovery/deleteAllCloudData 同步清 pair_tokens。验证：worker pair.test.ts 与 web 单测通过；pnpm verify 全绿。
- **M34-01 同步设置页产品化（云同步开关默认关、BYOC-only 布局）**：完成：同步设置页 BYOC-only 产品化：云同步开关（Beta、localStorage 默认关，关闭时零网络请求）、关闭态「数据只保存在这台设备」；未连接页 Deploy 主推/配对链接/地址测试+登录或初始化；已连接页服务器卡片（Worker · D1 · 区域、状态 pill、重新检测、复制地址/存文件）、空间用量条、添加设备一次性链接、同步内容、登录设备数、导出/修改密码/断开。偏差：api.ts 拆出 http.ts/accountApi.ts、settingsCopy 拆出 settingsSyncCopy.ts/formatBytes.ts 守 600 行；移除 hash-wasm/authParams/setupApi/setupLink 旧流程与 60 分钟 setup 文案键；首屏 JS 179.6/200KB、CSS 14.6/15KB。验证：web 单测 348 例 + typecheck 通过；pnpm verify 全绿；真机截图目检待补。
- **M33-01 桌面端更新提示改为顶栏按钮 + 弹层**：完成：桌面端更新提示由正文长条改为顶栏右侧状态按钮（有新版本 / 下载中 xx% / 正在安装… / 重启更新 / 更新失败 / 已更新到 vX），点击展开锚定弹层：更新内容滚动列表、进度条与大小/速度/剩余、分类错误与主次操作；关闭弹层不打断下载（按钮保留百分比与底边进度线），仅稍后/下次启动生效收起按钮，已更新确认在弹层点知道了清除。；偏差：弹层与按钮样式全部内联并复用 .btn/.pop-in，首屏 CSS 未增长（14.6/15KB）；移除被替换的 updateBackground/updateNotesPrefix/updateNotesShow/updateNotesHide/updateFailedDesc 文案键，顶部更新按钮挂在 TopBar.updateEntry 槽位；不改状态机/IPC/设置关于页。；验证：e2e/desktop-update.spec.ts 7 例通过（含后台下载、取消/重试、失败分类、已更新确认），浅色截图目检通过；pnpm verify 全绿（JS 179.2/200KB、CSS 14.6/15KB）。

### Changed

- **发布流程加固**：`preflight` 用只读 `git ls-remote` 检查本地分支不落后/分叉于远端，gh 凭据按「环境变量 → `gh auth status` → macOS 钥匙串」解析（新增 `scripts/gh-auth.mjs`，钥匙串 service `GitHub - https://api.github.com` / `gh:github.com`），已配置自部署时提前校验 wrangler 登录；`publish` 上传后回查 Release 5 个产物齐全且为 Latest；`deploy` 升级后自动运行 `selfhost:doctor` 自检；CHANGELOG 归档日期改用本地时区。新增 `resolveGhAuth` / `missingReleaseAssets` / `localDateStamp` 单测（14 例）。

### Fixed

- **macOS 桌面端（`tauri dev`）连不上同步服务器**：`pnpm desktop:dev` 时 WebView 加载 Vite dev server（Origin 为 `http://localhost:5173` / `http://127.0.0.1:5173`），Worker 允许来源原先只放行打包后的 `tauri://localhost`，预检返回 204 无 ACAO，WebView 拦截请求后界面误报「无法连接服务器，请检查地址与网络」。Worker 允许来源补上两个 dev 来源并加测试；`normalizeOrigin` 对漏写协议的地址自动补全（本机地址补 `http://`，域名补 `https://`）。

## [0.1.3] - 2026-12-21

### Added

- **M32-01 设置「本地智能」独立分类与体验优化**：设置「本地智能」从通用独立成左栏分类（通用→本地智能→快捷键），新增 SettingsSmart：纸感概览卡+三枚事实胶囊、能力行状态胶囊+开关、试试示例（读书/产品/生活三句走真实 findRelated 本机引擎，相似度进度条）、「它是怎么工作的」三行说明与后续可选大模型 API 脚注；关闭开关即时变已关闭态且不做计算。
- **设置 · 字体与字号优化**：字体下拉新增仿宋、圆体、黑体、文楷四种选项（基于系统字体与本机已安装的免费字体，缺少时自动回退，不联网、不打包字体资源），并补一行字体说明；正文字体默认由 16px 调整为 14px，字号范围扩为 13–18px（最小 13px）；同步更新 `fontPrefs` 单测与视觉系统文档。

- **M31-01 标签页输入台标签内联 + 卡片整卡双击编辑**：标签页输入台不再单独放带框标签控件，当前标签像下面笔记一样以 `#当前标签` 写在正文首行（同 `parseTags` 解析、实时着色、`#` 补全，可直接编辑/删除；仅标签视为空态不可发送，发送后恢复当前标签）；笔记卡片双击编辑从正文热区扩展到整张卡片任意非按钮区域（按钮/标签/菜单/输入控件、只读与多选模式除外）。更新 visual-system 文档与 e2e（整卡双击、标签页内联标签发送），`pnpm verify` 全绿。
- **M30-01 侧栏展开/收起整行可点（「全部笔记」分类与标签树）**：「全部笔记」行合并为单个按钮：点整行切换分类子项展开/收起（aria-expanded / aria-controls 同步）并回到全部笔记；标签树父标签去掉独立箭头按钮、箭头并入行内装饰，点整行切换展开/收起（aria-expanded 落在 .tag-item），叶子标签与搜索过滤中仍进入标签页；后续调整：父标签整行点击同时选中该标签进入标签页；分类子项改缩进 + 引导线 + 淡色小字并与主导航留分隔线；主导航激活态去白底描边改金色浅底。e2e 更新分类整行收起/展开、父标签选中与标签树整行点击用例；pnpm verify 与 a11y e2e 全绿。
- **M29-01 「全部笔记」改名与分类筛选（参考图一）**：侧栏与导航「全部卡片」改为「全部笔记」，新增可收起/展开的「无标签 / 有图片 / 有链接」分类筛选子项、#/category/<key> 路由、分类筛选条、面包屑与空态；分类由正文标签、attachmentIds 与 URL 文本派生，因应用无视频/语音附件不设假入口。新增 categoryFilter 纯函数与单测、categoryCopy 文案（守住 copy.ts 600 行红线）并把首页块抽到 HomeView（App.tsx 579 行）；首屏 CSS 14.7KB / JS 174.7KB 在预算内，pnpm verify 全绿，e2e 分类筛选与 axe 无障碍通过。
- **M28-01 多选笔记体验优化（顶部计数头 / 左勾选卡片 / 添加标签·复制·删除）**：多选模式改为参考图一交互：吸顶「已选择了 N 条笔记」+ 全选/完成头，圆形勾选移到时间左侧并支持整卡点击，选中卡片用金色晕染与描边；底部浮动工具条改为「添加标签 / 复制 / 删除」，去掉「导出所选」及相关导出代码。新增批量添加标签对话框与 onAddTagMany（支持输入/点选已有标签、跳过已带标签、整批撤销）、批量复制到剪贴板。首屏 CSS 14.7KB / JS 173.8KB 在预算内；pnpm verify 全绿。
- **M27-01 标签页菜单：排序 / 笔记来源 / 多选 / 导出 / 删除（参考图一）**：标签页面包屑尾部新增「∨」菜单：置顶 / 编辑标签/图标 / 排序方式（创建·编辑 四个方向，按对应时间分组）/ 笔记来源（全部 / 仅本标签 / 子标签）/ 多选笔记 / 导出 / 删除；排序与来源偏好按标签存入本地并即时生效。多选模式在卡片右上显示勾选圆点，底部操作栏支持全选、导出所选、删除所选（一次移入回收站并可整批撤销）与完成。新增 domain/tags/tagView.ts 与 tagExport.renderNotesMarkdown 及单测；逻辑抽到 useTagPage 保持 App.tsx ≤ 600 行；桌面端导出走保存对话框，Web 端直接下载；首屏 CSS 14.5KB / JS 173.0KB 在预算内，pnpm verify 全绿。
- **M26-01 视觉升维：「日帖」手账版式与纸感细节（极致设计优化）**：视觉升维「日帖」：日历撕页日签、顶栏日期报头、14px 纸片卡与纸面渐变、输入台金签与衬线占位、侧栏发丝线与 30px 统计、页头金色眉标；首屏 CSS 14.1KB / JS 169.4KB
- **M25-01 macOS 应用内更新逻辑与产品体验极致优化**：完成：更新后端加入会话缓存/互斥/可取消/超时与下载-安装分阶段（进度节流）、错误分类 {code,detail}，重启前 flush 窗口几何；前端重做状态机（installing/cancelling、速度/ETA、发布说明分组）与 hook（启动延迟检查、回前台/每 4h 节流、重启后确认），重写更新横幅与设置›关于（进度/取消/后台/分类建议/更新内容）；发版脚本 latest.json.notes 改取 CHANGELOG 版本段。；；偏差：取消仅下载阶段（安装阶段可能弹系统授权框）；新增 update_cancel 命令、进度事件 stage 字段与错误结构（ADR-0019 已增补）；取消竞速用 tauri::async_runtime::channel + poll_fn，不新增依赖；共享文件与并发设置重构合流。；；验证：cargo test --lib 全过（update 9 例）；web 单测 59 文件 326 例；新增 e2e/desktop-update.spec.ts 7 例全过；pnpm verify 全绿（JS 169.1/200KB、CSS 13.8/15KB）；9 张浅色截图目检通过。
- **M23-01 设置「数据」拆分为「导入导出」「缓存」与体验深度优化**：完成：设置「数据」拆为「导入导出」「缓存」两个页签并深度优化——导入导出补齐导出忙碌态/包预览与上次导出时间、选文件后行内确认（自动聚焦/Esc/焦点归还/行内结果）、flomo 解析/写入分阶段；缓存补齐存储占用概览（进度条/计数 chip）、持久存储保护申请、图片缓存统计与清理、本地数据行内二次确认（本机模式可先导出备份）；新增 storage-facts/exportStamp/useStorageFacts、attachmentCacheStats 与 dataSummaryOf。；；偏差：破坏性确认统一改行内替代 window.confirm；清空/导入/导出不再弹成功 Toast，改行内反馈（flomo 仍保留 toast）；App.tsx 为守 600 行把数据概况统计抽到 view.ts，并在设置回调压缩行数；新增 e2e/settings-data.spec.ts 与 transfer/storage 截图场景。；；验证：web 单测 59 文件 323 例全过（view/settingsNav/settingsCopy/copy 新增用例）；settings-data/critical-path/a11y/visual e2e 通过；build + verify:budget 通过（JS 169.0/200KB、CSS 13.8/15KB）；verify:guards 全绿；全量 web typecheck 受工作区并行桌面自动更新改动影响有 9 个既有错误，本任务文件无错误。
- **M22-01 每周回顾体验深度优化（跨周回看）**：每周回顾支持跨周回看：页头前后翻周/回到本周、选择周面板（有记录的周+本周，带张数与相对周，↑↓/Esc/焦点管理）、#/weekly/<日期> 深链归一化到周一；4 张统计卡（卡片/字数/活跃天数/活跃标签）补上下文提示并修复活跃标签计数上限为去重总数；热力日格改为可点按按钮跳当天时间线（今天金环、未来虚线禁用）；超过 3 张时提供重读三张/全部 N 张切换；空周区分本周与过去周并给出最近有记录周跳转。新增 weekly/router/copy 单测与 e2e/weekly.spec.ts、每周回顾 axe 扫描，screenshot 增加 weekly 场景。新增文案键与模板、样式落 views.css（懒加载），同步更新视觉系统 §5.9 与架构总览。
- **M21-01 统计模块体验完善（新增记录统计维度）**：新增 domain/notes/stats.ts 统计维度（概览/连续记录/单日峰值/月详情/年度与近12月序列/时段/星期/字数分桶）及单测；重构 StatsView（6 概览卡、按年+条数/字数趋势、月度记录 5 指标+日柱、可点选热力与汇总、记录节律、字数分布、标签占比修正）与 StatsHeatmap，样式落懒加载 stats.css，文案与模板补齐并接入日期筛选。；偏差：热力改本地 53 列固定 9px 宽并把月份刻度绝对定位（修复早期月份被列宽/滚动截断）；新增 e2e/stats.spec.ts 2 条用例；同步更新架构总览与视觉系统文档。
- **M20-01 代码深度优化（性能热路径 / 冗余清理）**：完成：useSync 空闲轮询不再克隆全量卡片、零变更不刷新且成功路径只刷新一次（引擎摘要补 reset 标记）；InMemory/Mirror/localStorage 改用 cloneNote/clonePending 浅拷贝并把 hasNotes 降为 O(1)；splitCardTags 去重不再二次解析并缓存，兜底/拼音/local-db 搜索预编译正则且正文只归一化一次，拼音按卡片对象缓存并可失效。；清理：Worker authenticate 3 次串行 D1 查询合并为单条 JOIN；合并 3 处 sha256Hex 与 2 处 startOfLocalDay；删除无引用的 revokeAttachmentUrl / snapshotOfState / applyLocalEdit / settingSnapshotOf，收紧 5 个仅文件内使用的辅助函数导出。；验证：pnpm verify 全绿（guards/check/test:sync/test:contract/build/budget）；新增镜像附件数组隔离与拼音缓存失效回归断言；微基准 1 万卡片克隆 14.1ms→0.4ms（Node）。
- **M19-01 同步与设备深度优化（操作体验 / UI 效果 / 性能体验）**：完成：连接信息图标复制反馈+打开链接、服务器状态点/协议/延迟与 60s 缓存复核、账号局部时钟与待同步徽标、设备当前置顶/最近活跃/行内二次确认撤销/Esc 取消/骨架与失败重试、备份历史日期与总数、备份提醒卡重做、轻请求 8s 超时与设备列表失败不再静默吞空；新增 deviceOrder 纯函数与 settingsCopy 文案辅助单测。；偏差：服务器健康检测在 60s 缓存有效期内直接用缓存不再重复请求；api.ts 守住 600 行改用 AbortSignal.timeout 单行超时；设置样式为懒加载内联不占首屏 CSS 预算，首屏 JS 161.9/200KB。；验证：pnpm verify 全绿；headless mock 截图核对浅/深/移动端、确认态、Esc 保留设置、加载骨架与设备/健康失败态通过。

### Fixed

- **编辑器多行标签着色修复**：编辑器内 #标签 实时着色按文本节点直接拼接，换行（`<br>` / 块元素 / 列表项）没有补换行符，导致下一行行首的标签被上一行末尾文字吞掉而漏着色（如 `#清晰思考/概率` 换行后的 `#666` 不显示标签色）；现按块边界与 `<br>` 补 `\n` 再交给 `parseTags`（`domain/rich/editorTagSpans.ts` 纯函数 + 单测），输入台与卡片编辑态回填一致，补 e2e 回归用例。
- **原图预览修复与参考样式重做（多图切换 / 缩放 / 旋转）**：修复卡片 hover 的 `transform` 让 `position: fixed` 查看器被限制在卡片盒子内并受卡片层级遮挡（改为 `createPortal` 挂到 `document.body`）；修复深色主题下用 `--ink` 做遮罩导致背景发白（新增固定暗色画布令牌 `--viewer-*`）；修复多选模式下点缩略图同时勾选并弹出预览。查看器按参考样式重做：暗色画布 + 右上角圆形关闭、左右切换箭头（多图计数与 ←/→ 键、触屏滑动）、底部毛玻璃胶囊工具条（缩小 / 百分比 / 放大 / 旋转 / 还原，支持双击缩放与放大后拖动），样式 `styles/lightbox.css` 打开时注入不占首屏 CSS 预算；新增文案 `viewerCopy.ts`、`imageCounterLabel` 及单测，并补 e2e 回归。

## [0.1.2] - 2026-12-21

### Added

- **M17-01 编辑器体验完善（标签实时着色、`---` 分割线、卡片编辑态统一工具与图片）**：完成：对照 flomo 参考图补齐编辑器体验——编辑器（输入台与卡片编辑态）内 #标签 用 CSS Custom Highlight 实时着色；--- 独占行解析为 divider 并在正文渲染分隔线（编辑态保留字面与空行往返）；卡片编辑态底部工具栏与输入台同构（# 标签 / 图片 / Aa 格式 / 无序列表 / 有序列表 / @ 提及，Aa 展开含分割线的格式栏），支持标签补全、@ 提及补全（排除当前卡片）与已有/新增图片增删（合计 ≤ 9、保存写回 attachmentIds、取消不改库）；非首屏视图 React.lazy + Suspense 按需加载腾出首屏预算。；偏差：TagView 保持同步导入；删除已废弃的 RichEditor.showFormatBar 与 .rich-inline-format-bar 样式；同步更新 cohesion/experience 旧断言并修正 44px 亚像素取整断言；与并发 M18-01 共享的 App.tsx/lazyViews/vite 配置已合流。；验证：pnpm verify 全绿（首屏 JS 161.5/200KB、CSS 13.7/15KB）；web 单测 56 文件 276 例全过；pnpm test:e2e 34 通过 2 跳过（rich-editor 10 例含新增 4 例）；390/1440px 编辑态截图核对无横向溢出。
- **M18-01 工程质量与开发效率优化（首屏预算余量、按需加载、分层守卫与对比度）**：完成：首屏预算改按 Vite manifest 入口静态闭包统计（JS 161.3/200.0KB、CSS 13.8/15.0KB，阈值未变；懒加载参考 JS 45.5KB）并新增 test:verify 单测；非首页视图 React.lazy + Suspense、hash-wasm 动态导入、views.css 按需加载；domain 跨层依赖归位（attachments→store、snapshot→domain/transfer、pushReviewStatus→app）并新增 WEB_LAYER/ORPHAN_DOC/NO_CONSOLE/NO_DEBUGGER 守卫；新增 --ink-muted-strong 派生文字色修复侧栏 panel 对比度（axe 0 违规）。；偏差：与并发会话 M17-01（编辑器改造）共享的 App.tsx/lazyViews/vite 配置已合流；完整 test:e2e 受并发编辑器改动影响未全绿，本卡相关 a11y/visual/critical-path/cross-browser 通过；工作区含并发改动未提交。；验证：pnpm verify 全绿（含 test:verify、build+cache 恢复后 verify:budget）。
- **M16-01 设置板块功能梳理与深度优化**：完成：梳理设置 8 个分类与共用基元——弹窗 IME Esc 保护、分类切换右栏滚动复位、左栏方向键/Home/End 与 aria/h2 层级；快捷键按平台显示修饰键；回顾通知权限回窗刷新、缺失范围标签保留、清空时间不关闭提醒；数据导出导入忙碌态/失败提示、本地模式「清空本地数据」强确认与统一导入提示；同步相对时间自动刷新、设备加载/当前设备/撤销失败与 Enter 推进；修复同源 Web 下 Passkey/API Token 列表不加载并共用 useSettingsList 处理加载/失败重试；更新日志失败可重试。；偏差：SettingsSync.tsx 拆出 SettingsSyncConnected.tsx 守住 600 行；refreshDevices/revokeDevice 回调改为返回 Promise；为守 200KB 首屏预算复用现有文案并精简新增文案（JS 200.0/200.0KB、CSS 14.9/15.0KB）；设备最近活跃展示未保留。；验证：pnpm verify 全绿；新增 settingsNav/shortcutPrefs/settingsCopy 单测；headless 13 项设置交互核对与浅/深/移动截图通过。
- **M15-01 热力日期筛选与交互打磨**：完成：侧栏热力格改为可点日期入口——悬浮/键盘聚焦显示定格日期与张数提示（顶部两行翻到下方）、悬停微放大/按下回弹/选中金环/其余格降透明、方向键 ←→±7 天与 ↑↓±1 天、roving tabindex；点按进入 #/date/YYYY-MM-DD 按本地创建日期筛选（再点或清除/主页返回），顶栏「主页 / 日期」面包屑、主列日期筛选条与空态，过去日期隐藏输入台、今天保留。；偏差：为守住首屏 CSS 预算（改动前余量仅 65B），conflicts.css 改为 ConflictView 打开时以 ?inline 注入并把 .nav-count 移入 sidebar.css；新增 notesOnDate / isDateKey / 日期文案与单测（router/view/copy），刷新 5 张视觉基线。；验证：pnpm verify 全绿（JS 198.6KB / CSS 14.9KB）；e2e critical-path/cohesion 8 例与 visual 3 例通过；headless 浅/深/390px 的点击、悬浮、键盘、空态与清除筛选核对全过。
- **M14-01 每日回顾体验升级：一次一张的回顾舞台**：每日回顾升级为一次一张的回顾舞台：写于 N 天前/日期/字数/标签/全文、进度与可点进度点、上一张/下一张/看完了、←→ 键盘与触屏左右滑动、完成页汇总与标签计数、空态等待天数引导、逐张记录已回顾；新增 reviewSession 纯函数与 5 例单测，文案进 copy.ts/copyTemplates.ts。；偏差：复用 .panel/.btn-text 与已有原子类守住首屏 CSS 预算（14.9KB / 15.0KB，JS 196.9KB / 200KB）；未改选卡算法/偏好结构/提醒逻辑；e2e critical-path/visual 4 例通过，a11y 首页侧栏对比度失败为既有问题，headless 核对浅/深色、390px、完成页、空态、滑动与 axe 0 违规。
- **M13-02 多级标签展开/收起修复与交互优化**：修复多级标签展开/收起：新增 tagTreeState 纯逻辑（手动折叠优先于激活/置顶自动展开、激活链只展开祖先不含自身、localStorage 记忆、损坏降级）与 5 例单测；TagTree 重写为箭头顶替 #（悬停/聚焦显示、移开恢复，触屏常显）、计数与「…」同位互换、连续引导线、激活/置顶可收起且深层链接仍自动定位；同步 Sidebar 主题行与文档索引。验证：pnpm verify 全绿（web 单测 54 文件 261 例，首屏 JS 194.9KB / CSS 14.4KB）；headless 实测桌面浅/深色、390px 触屏、键盘方向键与搜索过滤。
- **M13-01 标签栏体验升级（搜索、自定义排序、键盘导航与标签页操作菜单）**：侧栏标签栏升级：标签搜索（按段名/路径过滤、保留祖先链、命中高亮、回车直达、空态）、自定义排序弹窗（同级拖拽/上下移动/展开子级/恢复默认，写入 tagMeta.order 并跨刷新持久化，ADR-0020）、标签树方向键导航与仅截断时显示的自定义完整路径提示、侧栏中部滚动且回收站常驻底部、标签页页头「…」操作菜单。；偏差：不做跨父级拖拽（移动仍走「移动到…」）与拼音标签搜索；保存排序会为现有全部标签写入同级 order（新标签默认排在已排序兄弟之后）；未改协议与服务端。；验证：web 单测 52 文件 251 例全过（新增 tagSort/tagFilter 及 tagMeta/tagTree/copy 用例），pnpm verify 全绿（JS 194.5KB / CSS 14.6KB），e2e a11y/cohesion/critical-path/visual 12 例通过，headless 实测浅/深色与 390px 的搜索、排序、拖拽、键盘、置顶边界与刷新持久化。
- **部署路线 A/B：不绑信用卡、零必填机密的一键部署**：完成：Worker 新增 D1 分块对象存储（无 R2 绑定也能存图片/备份）、首次请求自动迁移、`/setup` 页面 60 分钟窗口内一键生成连接链接（`/#setup=<token>` 自动填入设置）；`deploy/` 重新生成，`wrangler.toml` 只声明 D1（无 database_id、无 R2）、`package.json` 无必填机密表单；桌面端设置新增「用 Cloudflare 令牌一键部署」（仅建 D1 + Worker，不建 R2，自动开通 workers.dev 并回填连接信息），构建时内嵌 `deploy/` 产物；`docs/deploy.md`、README、自部署脚本同步更新。；偏差：Cloudflare API 不允许浏览器跨源，路线 B 仅桌面端可用；复用 lock 中已有 reqwest/rustls/ring 与 sha2，未引入新的 crate 包；真实 Cloudflare 账号下的按钮部署与令牌部署尚未端到端实测（仅 wrangler dry-run、单测与桌面端 Rust 单测覆盖）。；验证：`pnpm verify` 全绿；桌面端 `cargo test --lib` 17 例全过（含 deploy 7 例）；`pnpm selfhost:bundle` 重新生成 deploy/ 40 个条目。

### Changed

- **macOS 桌面端细节打磨与卡顿优化**：派生计算按正文缓存（`noteCharCount`/`parseTags`，`computeStats`/`tagCounts`/`buildTagTree`/`filterByTag` 共享），3040 张卡片下统计从 ~40ms 降到 <1ms；标签树在标签计数/元数据未变时复用引用（`useStableTagTree` + `TagTree` memo + 稳定回调），编辑正文不再重建侧栏标签树；草稿写 localStorage 防抖（输入台 320ms / 快捷小窗 220ms，离开时补写）；去除滚动路径上的磨砂模糊与 `background-attachment: fixed`（固定纸面底纹层、日期条/吸顶输入台/侧栏/移动端顶栏改近乎不透明底色），卡片入场动画收敛到首组前 6 张；快捷小窗标签跨 IPC 同步按内容去重；Rust 本地库 WAL 下 `synchronous=NORMAL` + 内存临时表/8MB 页缓存；桌面壳 `acceptFirstMouse`、窗口几何读取移出主线程、release 单 codegen unit + thin LTO + strip。验证：`pnpm verify` 全绿，`pnpm test:contract` 18 例、桌面壳 `cargo test` 17 例通过；Playwright Chromium/WebKit 滚动基准 60fps、0 长帧。
- **输入台细节精修**：标签页输入台顶部标签可就地编辑（点击进入输入，Enter 提交 / Esc 取消，清空后本次不附加标签并可重新添加，非法标签名给出提示）；输入框与占位文字 14px、底栏工具按钮 36px 且图标 17px、组间距收紧至 4px、发送键 40px；全局系统默认字号 14px（卡片正文仍由阅读字号偏好控制）。验证：web 单测、`pnpm verify` 全绿与标签页浅/深/移动截图核对。

## [0.1.1] - 2026-12-20

### Added

- **M12-03 发版流程极速化：一条命令发布与并行质量门**：完成：新增 scripts/release-lib.mjs（纯函数 + 10 例单测）与 scripts/release-flow.mjs（preflight → bump → verify → [e2e] → bundle → commit → desktop → publish → deploy，支持 --dry-run / --from 续跑 / --skip 跳阶段）；版本号五处 + Cargo.lock 自动同步、CHANGELOG 归档、README 下载段更新；release.mjs 支持 --publish 幂等上传 GitHub Release；selfhost:bundle 与 selfhost:upgrade 支持 --reuse-dist 复用 dist（校验 dist/version.json）；verify 改为并行质量门。；偏差：turbo build 输入补根 package.json（否则版本变化仍命中旧缓存，实测发现并修复）；e2e 默认不纳入发版（main 当前 experience.spec 390/320px 有 2 例既有失败），需 --e2e 显式开启；未新增 CI 自动发版（签名私钥与账号归属待定）。；验证：本地阶段实跑 pnpm release 0.2.0（bump → verify → bundle → commit + tag，随后回退）；desktop/publish/deploy 通过 --dry-run 验证（本机 gh 未登录、未配置自部署实例），pnpm verify 全绿。
- **顶部输入台吸顶与编辑输入态精修**：顶部 Composer 装入 `ComposerDock`（桌面贴视口顶，移动端贴顶栏由 `TopBar` 实测高度写入 `--topbar-h`）；未吸顶透明与页面无缝，吸顶后 88% `--bg` + 14px 模糊盖住滚过卡片。卡片编辑态底栏对齐输入台：左侧无边框格式工具行（B/U/S/无序/有序），右侧字数、取消与方形墨色发送键（`aria-label="保存"`）；输入台工具行补分组竖线。新增 `e2e/cohesion.spec.ts` 3 例（桌面吸顶与回顶、编辑底栏、390 贴顶栏）；`pnpm verify` 全绿（JS 189.2KB / CSS 13.6KB），端到端 30 通过、2 skipped，视觉基线已刷新。
- **M12-02 全应用体验一致性精修**：视图切换滚动复位、子页头操作统一、卡片联想收进头部星标、输入台/搜索/设置移动端与触屏目标精修；随机漫步下拉样式全局化、统计标签分布响应式。；偏差：App.tsx 为守住 600 行红线抽出 useAppChrome/useNoteHistory 两个 hook；卡片联想按钮用 .memo-spark 类名避免与 .memo-more 测试选择器冲突；设置文案同步改为「在每张卡片上」。；验证：pnpm verify 全绿（CSS 13.4KB / JS 188.8KB）；e2e 27 passed（新增 cohesion.spec.ts 4 例），视觉基线已更新。
- **M12-01 记录与复查体验打磨**：记录与复查体验对照 flomo 补齐：富文本选区/列表切换与格式回填、卡片编辑/菜单定位保持与焦点归还、定位高亮与未找到提示、仅本机纯文本复制且不渲染复制链接、新安装默认浅色且首帧不跳变、空态真实统计与回收站入口、图片替代文本与统一限额文案、触屏 44px 与移动换行、原图查看器固定关闭键与 Esc 归还焦点；新增 e2e/experience.spec.ts（10 用例）。；偏差：移除卡片 content-visibility:auto 与编辑栏快捷键提示（按视觉规范）；copy.ts 超出 600 行，纯模板函数拆至 copyTemplates.ts 再导出；触屏规则合并至 styles/touch.css，设置样式改为打开时注入以守住 15KB CSS 预算；移动端视觉基线 home-mobile-light 已更新。；验证：pnpm verify 通过（CSS 13.2KB / JS 188.3KB）；端到端 23 通过、2 个 @bench 跳过；真实 flomo 登录态、Safari/Firefox 与真机触屏未验证。
- **M11-01 Web 与 macOS 桌面端性能体验优化（快照复用、渐进时间线、桌面批量写入）**：完成：本地镜像只读快照复用于未改卡片；App 以按日/胶囊时钟稳定派生并去掉全量克隆与重复排序；MemoCard/MemoList 按需解析、memo 化、全局智能开关订阅与 60 张渐进追加（保留 data-note-id 与深链 focusId 首帧渲染）；桌面端合并同事件循环写入为 db_exec_batch + Rust apply_ops 单次外层提交，孤儿标签只清理本次改动候选。基准：1 万卡 reload→ready 5496→912ms、滚动 60.1fps/0 长帧，2 万卡搜索 P95 18.7ms（<100ms 门限）；首屏 JS 184.0/200KB、CSS 15.0/15.0KB，pnpm verify、E2E 15 项（2 skipped）与 cargo check 全过。
- **macOS 应用内更新（启动检查 → 应用内下载 → 重启即更新）**：桌面壳接入 `tauri-plugin-updater`（ADR-0019），新增 `update_check` / `update_download` / `update_restart` 命令与 `note://update-progress` 进度事件；更新源为 GitHub Releases `releases/latest/download/latest.json`，更新包用 minisign 公钥校验后原地替换 `.app`（本地库不动）。前端新增 `domain/about/update.ts` 纯状态机、`hooks/useDesktopUpdate.ts`、启动横幅 `UpdateBanner` 与设置 → 关于的手动检查/下载/重试/重启；发布脚本生成 `Note.app.tar.gz(.sig)` 与 `latest.json`。测试：更新状态机与进度 5 例，`pnpm verify` 全绿；`docs/release.md` 与桌面 `AGENTS.md` 同步更新。偏差：按用户明确需求新增 Rust 依赖 `tauri-plugin-updater`；未引入前端 updater 包；Apple 签名/公证仍待拍板。
- **M10-01 富文本轻标记与 @memo 提及（加粗/下划线/删除线/列表与卡片跳转）**：完成：新增 domain/rich（轻标记解析、纯文本换算、@memo 候选过滤）与 components/rich（contentEditable RichEditor、选区浮条与 Aa 格式面板、RichContent 渲染），输入台/卡片编辑/搜索高亮/历史版本接入，底部工具栏改为 #/图片/Aa/列表/@/时间胶囊；@ 提及插入不可编辑胶囊并在卡片内点击跳转 #/note/<id>，原有 # 标签补全、草稿、图片、快捷键与同步存储兼容；文案进 copy.ts，ADR-0018。验证：web 单测 47 文件 223 例、pnpm verify 全绿（JS 181.4KB / CSS 15.0KB），e2e rich-editor 6 条 + critical-path/a11y/visual 通过并刷新 5 张视觉快照。偏差：v3.0 原「不做富文本」范围按用户要求调整；未引入编辑器依赖；CaptureApp/冲突视图仍为纯文本。

## [0.1.0] - 2026-12-20

### Added

- **设置新增「关于」与「更新日志」**：设置左栏新增信息分组（更新日志 / 关于，所有环境可见）。更新日志解析仓库根 `CHANGELOG.md`（Keep a Changelog 格式，兼容未发布与 `[x.y.z] - 日期`），按版本折叠展示并在对应版本标「当前版本」；构建时由 Vite 插件复制为 `dist/changelog.md`，打开本页才读取，不占首屏 JS 预算。关于页展示图标、版本与项目链接；「检查更新」只在桌面端与移动端显示——桌面端对比已连接服务器的版本，移动端（PWA）对比部署地址的 `version.json`，网页版不显示并注明刷新即最新。测试：changelog 解析 5 例、检查更新比较 2 例、设置导航 7 例；`pnpm verify` 全绿。
- **M9-02 视觉与交互再打磨（纸感受光、输入台与卡片手感、安静的空态与微动效）**：完成：新增派生材质令牌 --sheen / --accent-ring-soft（浅深两套，不动 11 个不变量）；卡片/Composer/面板/统计卡加顶部受光边，卡片圆角 18、内边距 18/22/19、gap 14，去掉「想起另一张」虚线改为星标页脚，置顶卡加 3px 金色书签条，新建卡片 1.5s fresh-glow；输入台聚焦改柔光环、发送键 38px 纸片空态 + send-pop、「已记下」改占右侧提示位、桌面精细指针自动聚焦；侧栏热力 0 档 46%、空格淡化为 62% 线色，空态金点落款 + 首页引导句（COPY.emptyFirstHint），全局触控反馈。验证：pnpm verify 全绿（首屏 JS 172.5KB / CSS 14.4KB / 200·15），axe 首页与设置 0 serious/critical，5 张视觉快照重生成并核对 1440×900 浅/深与 390×844。偏差：修复 M9-01 遗留的 verify:ux 路径（src/design/*）；本机 Playwright 默认 headless shell 截图挂起，用临时 channel:'chromium' 配置跑 axe 与快照（未改 e2e 配置）。
- **M9-01 工程架构整理：Web 分层目录、样式模块化、文档信息架构与守卫**：完成：apps/web/src 113 个文件按层重组（app/api/store/domain/*/design/hooks/styles），248 处导入自动改写；styles.css 拆为 12 个模块且构建产物 CSS 哈希不变（9cd80c），首屏 JS 172.2KB、CSS 14.0KB。文档：新增 docs/architecture/overview.md 与 docs/commands.md，主规格移入 docs/spec/、协作架构移入 docs/architecture/agent-iteration.md，README/ROADMAP/AGENTS/docs 索引/visual-system/spec-index 对账；修复 mirror-store.ts 字面 NUL 并恢复文本 diff。验证：pnpm verify 全绿（含 Rust 契约 14 项）。偏差：只增不减地扩展了 scripts/verify/guards.mjs 三条守卫（BINARY_SOURCE / DOC_LINK / SPEC_INDEX_STALE，未放宽任何阈值，待维护者复核）；新增 .github/workflows/ci.yml 与 ADR-0017。
- **M8-00 部署包刷新与文档对账**：完成：运行 pnpm selfhost:bundle 重新生成 deploy/（38 个条目）：migrations 0001–0004 与源目录逐文件一致，worker.js 含 api_tokens/passkey 路由与 unlock_at，web/version.json=0.1.0 与当前构建一致，wrangler dry-run 通过；README 当前进度更新到 M7 完成 + M6-07/M8-00/M8-02 执行结果，ROADMAP 基线/现状/状态与待拍板项对账，docs/README 与任务卡索引登记 ADR-0016 及三张卡，CHANGELOG 收口。验证：cargo check 桌面壳与 pnpm verify 全绿（JS 172.2KB / CSS 14.0KB）。偏差：未修改 scripts/verify/* 守卫（部署包新鲜度检查未获批）；真实 Cloudflare 账号 CPU/D1、R2 恢复演练与 7 天网络观察仍待账号。
- **M8-02 时间胶囊（协议 V2 · 到期前全读取面不可见）**：完成：协议升至 V2（PROTOCOL_VERSION/PROTOCOL/MIN_PROTOCOL=2，旧客户端 426）；D1 迁移 0004 与本地 TS/Rust 迁移 v4 给 notes/note_revisions 加可空 unlock_at，push/pull/revision/冲突副本/清理迟到写/capture 全链路携带；core 新增 visibility.ts 统一 isUnlocked/isSealed 与 unlockAt 合并（双方改动取较晚）；Web 输入台新增「时间胶囊」模式与本地日期校验（仅未来、本地零点），App 统一用 visibleNotes 过滤时间线/标签/主题/回顾/每周/随机/统计/冲突/联想/搜索，首页封存提示、#/capsules 管理页锁定占位、回收站封存占位、标签导出过滤，Worker recent SQL 过滤未到期；备份/导出保留字段。测试：visibility/capsules/sync history 等新增，worker 协议测试更新并全过，pnpm verify 全绿；deploy 已含 0004。偏差：不加密、不提醒、到期按原 created_at 排序；历史仅本机。旧自部署实例需先应用 0004 迁移再部署 Worker。
- **M6-07 版本历史界面 + 那年今日**：完成：本地迁移 v3 新增 note_history（TS/Rust 一致，上限 30 条），SyncEngine 正文变化时把编辑前正文写入本机历史、彻底删除清理；MemoCard「…」菜单新增「历史版本」弹窗（当前版本 + 倒序旧版本 + 一键恢复，恢复走普通编辑可反悔），Web OPFS/LocalStorage 与桌面 Rust/Tauri db_history 均接通；新增 onThisDay.ts 纯函数、首页「那年今日 · N 张」轻提示与 #/onthisday 视图。测试：core/sync/web 新增 history、onThisDay、router 等用例，Rust contract 14 例、migrations parity V1–V4、pnpm verify 全绿（首屏 JS 172.2KB / CSS 14.0KB）。偏差：历史仅保存在产生编辑的设备、不参与同步/备份/导出（弹窗明示）；不做 diff 与服务端 revision 历史。
- **M7-01 卡片联想（本机确定性向量「想起另一张」，可一键关闭）**：宪章：修订 v3.0 §1.1——云端 AI 摘要/语义搜索仍排除，仅本机的「卡片联想（想起另一张）」受限允许（ADR-0015）。；实现：core 新增 related.ts（256 维特征哈希向量：CJK 二元组+英文词、FNV-1a 符号哈希、1+ln(tf)、L2 归一化；余弦≥0.12，取前 3，排序 score→createdAt→id，可复现）；web 新增 related.ts（按正文缓存向量上限 1000 条≈1MB、卡片池按需检索）、smartPrefs.ts（note.smart.related 默认开、可订阅）；MemoCard 底部「想起另一张」展开相关卡片并可跳转定位，设置→通用→本地智能可一键关闭，关闭后不渲染不计算、与 M6 一致。；测试与实测：core 6 例 + web 4 例；2000 张卡冷编码 13.3ms（0.007ms/张），热缓存检索 9.4ms/次；首屏 JS +1.2KB / CSS +0.1KB；pnpm verify 全绿。；偏差：零新增依赖下未引入模型与 SQLite 向量表，改为 core 纯 TS 即时计算；不做搜索框语义搜索（ADR 已记录）。
- **M7-06 语音便签（系统听写优先，不存音频）**：完成：桌面壳新增 dictation_control(mode)（osascript+System Events 点击最前台进程菜单栏的开始/停止听写，不录音不存音频，失败返回中文错误）；快捷小窗新增「按住说话/松开结束」按钮（按下聚焦输入框并尝试启动系统听写，失败显示一行快捷键提示，松开停止）；capture/dictation.ts 管偏好 note.capture.voice（默认开）与听写桥；设置→快捷键（桌面端）新增语音便签开关；ADR-0014 记录离线识别预留需单独依赖审批。；测试：Rust quick.rs 新增 dictation_outcome_is_explicit（cargo test 10 例全过）；web capture/dictation.test.ts 2 例；pnpm verify 全绿（首屏 JS 167.6KB / CSS 13.7KB）。；偏差：未引入离线识别模块（零新增依赖约束）；系统听写依赖用户开启「键盘→听写」并授权 System Events，未授权时退化为快捷键提示；需真机手工确认一次听写链路。
- **M7-05 菜单栏「今日是否已回顾」状态**：完成：Rust 托盘（quick.rs）菜单顶部新增只读状态项「今日尚未回顾/今日已回顾」，命令 set_review_status(reviewed) 更新菜单项、悬停提示与 macOS 菜单栏安静标题（已回顾显示 ✓，未回顾为空，不换图标不加红点）；Web 新增 reviewStatus.ts（watchTodayReview：启动/标记/跨天/回到前台重新评估，仅状态变化时回调），主窗口仅 Tauri 同步；markReviewDone 通知订阅者。；测试：Rust quick.rs 新增 review_status_is_quiet_mark（cargo test 9 例全过）；web reviewStatus.test.ts 3 例；pnpm verify 全绿（首屏 JS 166.9KB / CSS 13.6KB）。；偏差：TrayIcon 无法取回菜单项，状态变化时重建托盘菜单（set_menu）；状态为设备本地记录，不跨设备同步。
- **M7-04 登录升级：Passkey（WebAuthn）免密登录**：完成：迁移 v3（passkeys + webauthn_challenges）；Worker 自实现 WebAuthn 校验（cbor.ts + webauthn.ts：CBOR/COSE 解析、DER→r||s、WebCrypto ES256 验签、挑战单次使用 5 分钟过期、sign_count 防回退）；接口 /api/v1/auth/passkey/{register,login}/{options,verify} 与 /api/v1/auth/passkeys；Web 新增 passkey.ts 浏览器流程、登录页「用 Passkey 登录」、设置→账号与安全 Passkey 管理；密码登录/设备撤销不变；ADR-0013 记录 OPAQUE 暂不引入。；测试：apps/worker/src/passkeys.test.ts 6 例（合成认证器真实 ES256 签名：注册/登录/篡改签名/来源与 RP ID 不符/挑战重放/计数回退/上限 10/删除账号清理/迁移一致）+ web passkey.test.ts；pnpm verify 全绿（首屏 JS 166.6KB / CSS 13.6KB）。；偏差：Passkey 仅浏览器（HTTPS）可用，Tauri 桌面端隐藏入口并用密码；只接受 fmt=none 的 attestation；旧实例需 selfhost:upgrade 应用迁移 v3。
- **M7-03 个人 API Token 与开放接口（capture / 只读最近 N 条）**：完成：新增 D1 迁移 v2 api_tokens 与 apps/worker/src/tokens.ts：Token 管理（仅会话、只存 SHA-256、明文一次、上限 10、可撤销）；POST /api/v1/capture（PAT/会话均可、单 batch 写入、idempotencyKey 幂等、每 Token 30 条/分钟限流）；GET /api/v1/notes/recent（默认 10 夹紧 1–30）；Origin 校验只对 Bearer note_pat_ 放行；设置→账号与安全新增 Token 管理面板。；测试：新增 apps/worker/src/tokens.test.ts 7 例（管理/权限/幂等/限流/最近卡片/删除账号清空/迁移文件一致）；pnpm verify 全绿（首屏 JS 164.7KB / CSS 13.6KB）。；偏差：PROTOCOL 仍为 1（只增接口，见 ADR-0012）；旧实例需 selfhost:upgrade 应用迁移 v2；PAT 独立于设备撤销与改密，需单独撤销。
- **M7-02 回顾节律（久未回顾加权 · 轻度间隔）**：完成：core 新增 selectRhythmicReview（久未回顾加权 + 轻度间隔，weight=0 时与 M6 原选卡完全一致）；Web 记录已回顾日期（设备本地，每张最多 8 个日期）并在设置→回顾加「回顾节律」开关，关闭后直接走 selectDailyReview。；测试：core review.test.ts 新增 7 例、web 新增 reviewRhythm.test.ts 6 例、reviewPrefs.test.ts 同步扩展；pnpm verify 全绿（首屏 JS 163.5KB / CSS 13.6KB）。；偏差：ReviewPrefs 新增 rhythm 字段（默认 true），既有偏好测试期望同步更新；回顾记录不跨设备同步（沿用 ADR-0009）。
- **M6-08 数据小补：flomo 图片、回收站倒计时与按标签导出**：完成：flomo ZIP 导入解析相对路径/同名回退的图片并走现有图片处理管线随卡片写入（单卡最多 9 张，单张失败不丢卡片，预览显示将导入/未导入数量）；回收站显示 30 天到期倒计时（封顶 30 天）并把永久删除改为就地二次确认；标签页支持按当前范围「导出 Markdown」（Web 下载、桌面端 save_backup），文件名净化。\n构建：首屏 JS 162.3KB / CSS 13.6KB，pnpm verify、E2E 关键路径/无障碍/视觉快照与新视图冒烟通过；协议与 SQLite 迁移未改。
- **M6-06 冲突副本处理台：并排对比、选边或合并**：完成：新增冲突副本处理台 #/conflicts（并排对比、按行高亮差异、选左/选右/合并保存为新版本，处理后副本移入回收站可撤销）；侧栏仅有冲突对时显示数量入口，冲突 Toast 带「去处理」直达；选边/合并均先写本地库并后台同步。\n构建：首屏 JS 160.4KB / CSS 13.6KB，pnpm verify、E2E 关键路径/无障碍/视觉快照通过；服务端裁决、协议字段与 SQLite 迁移未改。
- **M6-05 每周回顾：确定性周报页**：完成：新增每周回顾页 #/weekly（侧栏独立入口）：按本地自然周（周一起）确定性聚合本周卡片数、活跃天数、7 天热力片段与活跃标签，并确定性抽 3 张本周卡片重读；空周显示空态，无连续天数惩罚。\n构建：首屏 JS 158.5KB / CSS 13.2KB，pnpm verify、E2E 视觉快照与无障碍/关键路径通过；服务端与 SQLite 迁移未改。
- **M6-04 主题视图：把一次搜索保存为侧栏入口**：完成：搜索浮层可「存为主题」（纯函数校验名称/查询/去重/上限）；主题存同步 settings.value.savedSearches（ADR-0011），侧栏仅有主题时显示分组与实时计数，支持重命名与删除撤销；#/topic/<id> 进入只读查询视图（MemoCard/MemoList readOnly，无编辑与写操作菜单）。抽离 SearchHighlighted、localSearch、syncStatusText 保持单文件 ≤400 行；服务端与 SQLite 迁移未改；pnpm verify 与 E2E 关键路径/无障碍/视觉快照通过。
- **M6-03 搜索记忆、拼音匹配、补全与排序**：完成：本地最近搜索（去重置顶/上限 8/一键清除）、拼音与首字母本地派生索引（public/pinyin.json 懒加载 + 常见多音字补充）、#标签与 has:/is:/after:/before: 字段补全、结果相关度/时间切换并记忆。\n构建：拼音表不占首屏资产，首屏 JS 153.9KB；服务端与 SQLite 迁移均未改。\n偏差：Foundation 单字转写只给一个读音，多音字用常见补充表覆盖（如 睡觉 shuijiao）。
- **M6-02 移动端 PWA 与分享目标**：完成：manifest/192·512 图标/Apple 元信息、手写 Service Worker 离线壳（构建注入版本与 sw-assets.json 预缓存清单）、GET share target 预填输入台、安装按钮与移动端安全区适配。\n构建：_headers 对 sw.js/sw-assets.json/manifest 设 no-cache；SW 仅生产态非 Tauri 注册。\n偏差：无新增依赖；deploy/ 静态产物将在收尾统一重生成。
- **M6-01 快捷小窗补图、剪贴板预填与自定义快捷键**：完成：小窗支持粘贴/拖入图片（队列携带 attachmentIds）、唤起预填剪贴板文本、桌面全局快捷键预设自定义与即时重注册。\n构建：@note/core 标记 sideEffects:false，去掉 Web/Worker 误打包的 zod，首屏 JS 降至 149.8KB。\n偏差：拖入图片需 capture 窗口 dragDropEnabled=false 改走 HTML5 drop；剪贴板读取用 macOS pbpaste，不新增依赖。
- **M5-07 收尾归位**：README 当前进度、ROADMAP M5 状态/待拍板项、docs/README 新文档登记（deploy/release/reports）一致；M5-01~07 逐卡收卡提交（M5-06 跨浏览器用例与 M5-05 合并、M5-04 含 package.json 脚本）；工作区干净，pnpm verify 全绿；真实账号实测/恢复演练/7 天网络观察与 Apple 签名/updater 列为待办
- **M5-01 真机实测冲刺**：新增 apps/worker/src/limits.test.ts 与 scripts/measure-limits.mjs（登录 3 语句、push(3) 22 语句/3 batch、pull(50) 4 语句、附件 PUT 5 语句）及 wrangler deploy --dry-run 通过；更新 docs/reports/M0.md 待填表与执行口径，7 天国内网络表见 docs/reports/M5.md；真实 Cloudflare 账号 CPU/恢复演练与 7 天观察待账号，LIMITS 暂保持 3/50
- **M5-06 跨浏览器与配额**：SqliteNoteStore 订阅 client.onStorageEvent→subscribeStorage 并新增 store-sqlite.test.ts；cross-browser E2E 随 M5-05 合并提交：Chromium OPFS 主路径通过、WebKit 按设计回退 localStorage 并提示、配额横幅可用；Firefox 本机 Playwright 无法启动（未勾选三浏览器全 sqlite 项），真实 Safari/Firefox 待补测，结果与限制见 docs/reports/M5.md
- **M5-05 质量护栏 2.0**：新增 e2e/（critical-path、a11y、visual 3 张基线、bench、cross-browser）；修复 Composer aria 误用与 TopBar 搜索按钮可访问名称；基准 2 万搜索 P50 11.8/P95 15.3ms、1 万滚动 ~61fps（未上虚拟列表，结论进报告）；invariants E1/E5/E6/E7/E8/E10 守卫更新；test-results/ 已 gitignore
- **M5-04 发布与更新**：新增 scripts/release.mjs 与 docs/release.md，构建 Note.app + Note_0.1.0_aarch64.dmg(5.0MB) + SHA256SUMS；Web __NOTE_VERSION__/version.json、Worker health version、设置版本与 426 重新加载、compareVersions 纯函数；ad-hoc 未公证，Apple 签名与 Tauri updater 待拍板；deploy/ 已重建；package.json 同时含 M5-05 e2e 脚本
- **M5-03 自部署体验（BYOC · 自己的服务器）**：新增 selfhost/selfhost:upgrade/selfhost:doctor（含 --dry-run 与纯函数单测）、selfhost:bundle 生成 deploy/ 独立部署包支持 Deploy to Cloudflare；设置→同步改为「云同步 Beta + 用自己的服务器同步」向导（部署按钮、复制命令、已有服务器连接、health 协议校验）；docs/deploy.md 与 README 更新到现状
- **M5-02 桌面端远程同步**：桌面端按 origin 分库接入同步（Bearer token 按 origin 存 webview 存储，偏差：未上 Keychain/未引入 tauri-plugin-http；CSP 放行 Worker 地址）；设置页服务器连接/测试与本地↔远程切换，首次连接合并 local 库独有卡片（mergeLocalIntoRemote 单测）；Worker 新增桌面渠道与 Tauri 预检测试
- **M4-07 设置改为弹窗 + 字体设置（参考 flomo 设置弹层）**：`SettingsView` 改为居中模态弹窗（遮罩模糊、左分类导航 + 右分组行、关闭按钮/Esc/遮罩关闭、焦点圈定与归还、背景 `inert` 与滚动锁定，关闭回到打开前视图）；新增 `fontPrefs.ts` + `useFontPrefs.ts` 与字体/字号/行高设置（仅作用于卡片正文与实时预览，localStorage 持久化）；通用分区改为四行下拉，移除旧主题预览卡样式（首屏 CSS 12.7KB / JS 195.2KB）。
- **M0-01 仓库骨架与共享契约**：pnpm + Turborepo monorepo（`packages/core`、`packages/db`、`packages/sync`、`apps/worker`、`apps/web`）；`@note/core` 协议 Zod schema、标签解析、文本归一化、时间、UUIDv7、三方合并、每日回顾选卡、CJK bigram 搜索索引与查询规划（300 组随机对拍）；服务端 D1 迁移 v1 与本地 SQLite 超集 schema。
- **M0-02 同步纵向切片**：Hono Worker `/api/v1/*`（初始化/登录/退出、me、push/pull、附件 R2、设备管理、逻辑备份分片、维护、协议头 426、CORS）；`@note/sync` 客户端状态机（push/pull、批量 3/50 自适应减半与恢复、显式 CAS 冲突副本、清理后迟到写 `gone` + 冲突副本、幂等 `duplicate`、invalid 屏蔽、每日维护节流）；Worker node:sqlite D1 适配器与双设备收敛集成测试。
- **M0-03 Web 本地优先界面**：暖金琥珀浅/深色 token 与对比度守卫；本地优先时间线、编辑/置顶/回收站、标签筛选、本地搜索（`#标签`、`#标签/*`、`has:image`、`is:pinned`、`after:/before:`）、每日回顾、随机漫步、热力图与月度统计、设置页（主题/服务器/Argon2id 登录/设备/导入导出）；localStorage `NoteStore` 适配器；文案唯一来源与快照守卫。
- **M0-04 Agent 基建**：根/包 `AGENTS.md`、`docs/README.md` 索引、ADR-0001–0006、体验不变量 E1–E10、M0 任务卡与模板、`pnpm verify` 聚合守卫（行数/any/skip/密钥/依赖方向/服务端派生数据/裸色值/首屏预算/UX）、质量度量日志、README/CONTRIBUTING/SECURITY/PR 与 Issue 模板。
- **M0-05 部署配置（进行中）**：`apps/worker/wrangler.toml` 模板（D1/R2/静态资源 SPA 回退）、`migrations/0001_init.sql`、wrangler 4.176.0 与 `dev`/`deploy`/`db:migrate:local` 脚本。
- **M0-06 本地库契约与 Web OPFS 接入**：新增 `@note/local-db`（`SqlExecutor` 端口、sqlite-wasm 执行器、只增不改迁移、`LocalDb implements NoteStore`、保存点事务、标签/FTS 派生索引、FTS 与暴力匹配 120 组对拍、快照导入与 localStorage 一次性迁移）；Web 新增 SQLite Worker（OPFS sahpool、动态加载 `/sqlite-wasm/index.mjs`）、主线程内存镜像 + 写后队列、Web Locks 主标签与等待接管、3 次重试与 localStorage 回退提示、配额不足横幅（导出/清理图片缓存）；根 `pnpm test:contract` 指向本地库契约测试。
- **M1-01 标签工具**：`#` 标签补全（最近/常用 + 前缀匹配 + 创建新标签，键盘可达、IME 守卫）；标签页重命名/合并面板，本地预览受影响卡片，确认后作为普通编辑分批改写并后台推送。
- **M1-02 本地搜索 FTS**：`parseSearchQuery` 下沉 `@note/core`；LocalDb 用 `notes_fts` bigram 召回 + 精确后过滤；Web 搜索经 Worker 走本地 FTS（回退仍用暴力匹配）。
- **M1-03 导出 ZIP / 导入 JSON**：无依赖 ZIP store 读写；导出 `notes/YYYY-MM.md` + `notes.json` + `manifest.json`（计数与 SHA-256）；导入支持旧 JSON、新 `notes.json` 与导出 ZIP，导出→导入计数一致。
- **M1-05 视觉系统「纸 · 墨 · 金」**：`styles.css` 扩展派生材质/阴影/字体/动效令牌与组件类（按钮、输入、纸片输入台、导航、卡片条目、面板、弹层、分段控件、统计卡）；新增零依赖线性图标 `components/Icon.tsx`；侧栏改为衬线品牌 `note.` + 三格统计 + 吸顶 `h-screen`；顶栏与正文列对齐并显示日期/状态圆点；主按钮改为墨色、琥珀金收敛为语义点缀；搜索弹层加模糊遮罩与条件胶囊；设置页改分段主题切换与面板分组；修复设置页「保存」换行、月度趋势柱不渲染、侧栏底部被顶出首屏三个观感缺陷；规范见 `docs/design/visual-system.md`。
- **M4-01 flomo HTML 导入（P1）**：设置页新增「导入 flomo（HTML / ZIP）」；本地解析 flomo 导出的 `div.memo` 时间/正文/标签，按「创建时间 + 内容哈希」去重并先预览（新增/重复/跳过原因/忽略图片数），确认后保留原始创建时间写入本地库并后台同步；新增无依赖 HTML 解析器与 deflate ZIP 读取（`readZipAsync`），解析器按需懒加载；图片暂不导入。
- **M1-06 多级标签**：侧栏标签改为可展开层级树（顶层默认展开、激活路径自动展开，父级计数按卡片去重聚合子树）；标签页新增面包屑、直接子标签胶囊与「含子标签 / 仅此标签」切换，仅作为前缀存在的父级也能浏览子孙卡片；重命名面板提示只改写标签本身、不影响子标签。
- **M1-08 主页面 flomo 式体验优化**：时间线卡片改为独立纸卡流（`memo-list` 间距 12px、圆角 16px、发丝描边 + 轻阴影）；卡片右上角常显「…」菜单收拢置顶/编辑/复制正文/复制链接/删除，底部显示「字数统计：N」与「写于/编辑于」时间（`role="menu"`、↑↓/Esc/点击外部关闭）；正文标签改为轻量胶囊（`--accent-wash` 底，仍可点击）；顶栏新增桌面端可见搜索触发器（放大镜 + 「搜索卡片」+ ⌘K 键帽）；输入台「# 标签」改为可点击按钮在光标处插入 `#`；标签页顶部复用输入台并自动补当前标签（`appendTagIfMissing`，草稿按标签隔离）。`MemoList.tsx` 拆为 `MemoList`/`MemoCard`/`MemoMenu`。
- **M1-04 桌面端本地模式**：新增 `packages/local-db/rust`（`note-local-db`：rusqlite bundled + FTS5、`PRAGMA user_version` 迁移、升级前 `.bak` 保留 3 份、保存点事务、标签/FTS/搜索与 TS 实现对齐，13 项契约测试通过）与 `apps/desktop`（Tauri 2.13，单写者 `DbActor` 线程，命令 `db_init`/`db_exec`/`db_search`/`save_backup`，按 `hash(origin)` 分库，本地模式固定 `local`）；Web 新增 `tauri.ts`/`mirror-store.ts`/`store-desktop.ts`，桌面启动跳过所有网络请求，设置页显示本地模式，导出 ZIP 落盘 `~/Downloads` 并提示路径；`pnpm test:contract` 同时跑 TS/WASM 与 Rust 契约（含 V1/V2 SQL parity）；根 `.cargo/config.toml` 将 Rust/Tauri 构建产物统一到仓库根 `target/`。
- **M1-07 标签操作**：侧栏标签树每行新增「…」菜单——置顶/取消置顶、编辑名称/图标、移动到…、删除标签（可含子标签）；置顶与图标作为标签元数据存入同步 `settings.value.tagMeta`（ADR-0007），改名/移动/删除仍为本地批量改写正文并先预览受影响卡片，删除后 Toast 可撤销；置顶标签同级排前且祖先链自动展开；`App.tsx` 拆出 `useShortcuts.ts`。
- **M2 同步与云（M2-01–M2-05）**：
  - **鉴权与安全边界**：Worker 对 `/api/v1/*` 非 GET 请求强制 Origin 白名单（同源 / Tauri / `ALLOWED_ORIGINS`），缺失或不符 403 且不写数据；客户端登录前校验 KDF 上界（argon2id、m ≤ 128MiB、t ≤ 10、p ≤ 4、16 字节盐）；设置页新增修改密码（新盐 + 新 authKey，撤销其他会话）与删除账号（当前密码二次确认，清空本地与云端）；初始化/改密密码 ≥ 12 位。
  - **同步状态机对齐**：ADR-0008 修正 conflict + 等待响应期间本地再编辑——冲突副本保存已发出本地版本并干净落地，原卡片保留更新后的本地编辑、`serverRev` 推进并保持 dirty 下轮裁决；`mergeAttachments` 改为并集优先（一方删图、另一方改正文不丢引用）；客户端新建卡片夹紧未来时间（`clientCreatedAt` 保留原值）；push 选批跳过附件未上传完成的卡片且不阻塞普通卡片；pull 支持 `minCursor` 清库全量重拉；批量自适应恢复阈值对齐 20 次成功。
  - **每周逻辑备份与恢复演练**：`apps/web/src/domain/transfer/backup.ts` 从本地库导出 JSONL 快照（notes / 当前 revision / settings / attachments 元数据 / 按实体去重的 changes），gzip 分片每片 ≤ 4MB，manifest 记录分片 SHA-256 与卡片数/字数/附件数/lastSeq；同步到最新游标且距上次 ≥ 7 天主标签自动上传 R2，设置页显示最近备份并可立即备份；新增 `pnpm backup:restore`（`scripts/backup-restore.mjs`）支持 `--from dir|r2` 校验分片与计数并生成/执行空实例恢复 SQL，测试用真实服务端迁移建库执行恢复 SQL 核对各表计数。
  - **附件 R2 流水线**：客户端选图（最多 9 张）校验类型/大小与魔数，动态加载图片处理模块缩放长边 ≤ 2560、去 EXIF、生成 480 缩略图、SHA-256 与 UUIDv7；先上传 orig/thumb 到 R2 再推卡片，未传完卡片保持 dirty 但跳过 push；卡片缩略图网格懒加载 + 原图灯箱，下载核对 `X-Content-SHA256` 不符重试并提示，按 SHA-256 缓存（IndexedDB LRU 2GB）并支持清理；导出 ZIP 附带可得的 `attachments/` 文件与校验和。
  - **场景矩阵与测试**：补齐同 mutation 重试 3 次、同批第 2 条失败（模拟 1102 中断）重试、并发同 baseRev、双方加图/删图、旧协议 426 不写数据、pull 分页中断续传、本地库重建全量拉回、`minCursor` 重置、墓碑清理后新设备重放不复活、双设备附件上传下载等用例。
  - **headless Chromium 冒烟**：输入台选图/预览/发送、卡片缩略图（本地 IndexedDB Blob）与原图灯箱 Esc 关闭、设置页加载均通过（控制台仅未登录 `/auth/me` 401）。
  - **未获取（如实记录）**：真实 Cloudflare 免费账号部署/CPU 实测与 R2 恢复实跑；macOS Tauri 桌面端远程同步与「macOS 真机 + 浏览器」GUI 双端实测（当前桌面端仍为本地模式，双设备收敛由引擎 × 真实 Worker 集成测试模拟）；远端附件上传/下载缓存的真实浏览器联调与 Playwright 端到端用例化。

- **M3 回顾与快捷记录（M3-01–M3-03）**：
  - **每日回顾（ADR-0009）**：`selectDailyReview` 改为 64 位 FNV-1a（`hash(noteId:userId:本地日期)`，盐值 > 0 追加 `:salt`），补充 `review.test.ts` 确定性与快照用例；回顾偏好（范围标签、每日数量 3/5/7、最短卡片年龄 3/7/30 天、提醒时间）与当天盐值/已提醒标记存设备本地 localStorage（`reviewPrefs.ts` + `reviewPrefs.test.ts`）；`ReviewView` 读取偏好、底部「换一批」「范围设置」、换一批按日持久化、每张卡片可「在原时间线查看」定位 `#/note/:id`；设置页新增「回顾」区块（`ReviewPrefsPanel.tsx`）；`useReviewReminder.ts` 到点/启动补提醒，桌面端走 `show_notification`（macOS `osascript`），Web 端已授权走 `Notification`、否则轻提示带「去回顾」，当天去重；随机漫步最近 20 条 ID 跨视图持久化。
  - **桌面快捷记录（ADR-0010）**：Tauri 菜单栏托盘（左键切换小窗，菜单 打开主窗口/快捷记录/退出）、`tauri-plugin-global-shortcut` 注册 `⌘⇧Space`、`tauri-plugin-deep-link` 处理 `note://capture?text=...`（`register_all` 仅 debug）；新增 `capture` 无边框窗口（420×260、`alwaysOnTop`、失焦自动隐藏并抑制托盘点击抖动、定位到鼠标所在屏幕右上角）；主窗口关闭改为隐藏常驻、`RunEvent::Reopen` 恢复；前端 `CaptureApp.tsx` 紧凑输入（草稿 `note.draft.capture`、标签补全、`⌘Enter` 发送 600ms「已记下」后收起、Esc 收起、深链预填）；`capture_submit` → Rust 队列 + `capture-submit` 事件 → 主窗口 `useCaptureInbox` 排空并 `createNote`；`tauriListen` 薄封装 `plugin:event|listen`，不引入 `@tauri-apps/api` 运行时依赖。
  - **文档与守卫**：`docs/README.md` 索引扩到 ADR-0010；`docs/product/invariants.md` E5/E6 补小窗/快捷键/提醒守卫位置；`apps/desktop/AGENTS.md`、`apps/web/AGENTS.md` 同步模块与命令说明。

### Changed

- **M4-06 主页面参考 flomo 精修**：卡片正文里的 `#标签` 剥离到卡片顶部胶囊行（`splitCardTags`，纯标签卡片正文为空、重复标签去重），时间改为完整 `YYYY-MM-DD HH:mm`（`formatCardTime`），卡片内边距 20/24、列表间距 16、默认 `--shadow-sm`，长卡片折叠加底部渐隐；标签页顶栏左侧改为「主页 / 各级标签」面包屑（首页仍显示日期），页头去掉重复面包屑并收紧；输入台在标签页顶部显示将自动附加的 `#当前标签`，发送键改为 36px 方形墨色箭头按钮；新增 `IconHome`/`IconSend`，截图脚本增加 `tag` 场景；首屏 CSS 13.0KB（≤15KB）、JS 194.0KB（≤200KB）。
- **M4-05 侧栏标签树细节精修**：对照参考交互重做标签树行——悬停/激活整行 10px 圆角高亮（含展开箭头与「…」），右侧计数与「…」同槽互换（悬停 / 键盘聚焦 / 菜单展开时计数淡出、更多按钮接管原位，触屏 `hover: none` 回落为并排常显），展开子级加 1px 淡色引导线并止于末节点行中线，展开指示改为实心小三角（展开朝下、折叠朝右），行高 36px、标签名 ink / 计数 muted / `#` 金色，激活行带 `aria-current="page"`；首屏 CSS 12.8KB（≤15KB）、JS 193.5KB（≤200KB）。
- **M4-04 macOS 桌面端原生体验精修**：主窗口启用 Overlay 标题栏（内容延伸到交通灯下方，侧栏 46px 顶部留白，侧栏顶部悬浮拖动条 + TopBar/日期为 `data-tauri-drag-region` 拖动区，capabilities 加 `core:window:allow-start-dragging`）；中文原生菜单栏（Note：关于 Note/服务/隐藏/隐藏其他/全部显示/退出 Note；编辑：撤销/重做/剪切/复制/粘贴/全选；显示：打开主窗口/快捷记录/全屏；窗口：最小化/缩放/关闭窗口，菜单事件接线主窗口与小窗）；托盘改用单色模板图标 `icons/tray-template.png`（`icon_templated`，随浅/深色菜单栏反色），菜单「打开主窗口 / 快捷记录 / 退出 Note」；主窗口几何记忆（`window_state.rs`，`window-state.json` 防抖落盘，启动按可见显示器工作区夹紧恢复，最大化/全屏不覆盖，越界/断屏夹紧，含 6 个 Rust 单测）；`show_main` 先收起小窗并 `app.show()` 取消 ⌘H 隐藏；快捷记录小窗改为透明圆角纸面（16px 圆角 + 原生阴影）、顶部可拖动、随内容在 260–460 间自适应高度且左上角锚点不漂移（`resize_capture` + `captureSize.ts` 镜像测量，4 个单测）、快捷键提示「⌘↵ 记下并收起 · Esc 收起」常显；`note://note/<id>` 深链打开主窗口并定位卡片（桌面端「复制链接」改为 `note://note/<id>`，`useDesktopLinks` + `take_pending_note`）；桌面端导出 ZIP 后 Toast 增加「在访达中显示」（`reveal_in_finder` 仅接受存在的绝对路径）；桌面端运行环境标记 `html[data-platform='macos']` 与生产态非输入区右键菜单、图片拖拽守卫；顺手修复 `useCaptureInbox`/`useDesktopLinks` 在 StrictMode 双调用下丢队列/丢深链的问题。

- 侧栏顶部参考 flomo 重做：品牌右侧去掉重复的 ⌘K，改为「立即同步」（刷新图标，同步中转圈，未登录/离线/桌面本地模式禁用）与「设置」（当前页高亮）两个图标按钮，底部只留回收站；三格统计改为 26px 衬线大数字 + 小标签、去掉竖分隔线与区块发丝线；热力图从 10 周 6px 小点改为 12 个自然周（周一起）的自适应圆角方格，档位 0–4 用 `--line` 淡底与 `--accent` 混色区分，今天加 1.5px 金边，列下按「列内含某月 1 日」标月份（如 10月/11月/12月）；热力计算拆至 `apps/web/src/domain/notes/heat.ts`（新增 `heatWeeks`，`view.ts` 回到 400 行内），并补充 `sideHeatSummary`/`heatCellTitle` 文案与 `role="img"` 摘要。
- 服务端设置同步处理拆至 `apps/worker/src/setting.ts`；同步回执应用拆至 `packages/sync/src/apply.ts`；同步引擎测试按 push/pull 拆分以满足单文件 ≤ 400 行。
- 同步批量自适应拆至 `packages/sync/src/limits.ts`；Web `App.tsx` 同步生命周期拆至 `useSync.ts`（含每周备份与附件上传编排），首屏预算保持 184.7KB JS / 9.0KB CSS。
- Web `App.tsx` 拆出 `router.ts`、`useTheme.ts`、`useNoteActions.ts`、`settingsActions.ts`、`components/TopBar.tsx`。
- pnpm 12 构建脚本放行改用 `pnpm-workspace.yaml` 的 `allowBuilds`（esbuild、workerd）。
- Web 本地库切换为 `bootstrap.ts` + `sqlite-worker.ts` + `store-sqlite.ts`；搜索改为异步 `search(query)`；设置页导出改为 ZIP，导入支持 JSON/ZIP；`TagView.tsx`、`NoticeBanners.tsx`、`Toast.tsx` 从 `App.tsx` 拆出。

- 设置页参考 flomo 全面改造（M4-02）：由单列长滚动改为纸页式双栏——左栏 216px 分类导航（通用 / 快捷键 / 同步与设备 / 每日回顾 / 数据 / 账号与安全，按桌面模式与登录态由 `settingsNav.ts` 收敛并自动回退）+ 底部存储状态卡，右栏眉题分组 + 白卡行（标题 14px + 说明 12px + 右侧控件，行间发丝线，内容最大 680px）；<1024px 左栏变顶部横向吸顶分类胶囊；设置路由主列放宽到 1080px 且顶栏同步对齐。主题改为三张迷你纸页预览卡（跟随系统为明暗各半，选中金边光环 + 勾选）；每日回顾提醒改为 `role="switch"` 开关（开启补默认 21:00、关闭清空时间，`setReviewReminder` 纯函数）并按通知权限展示允许按钮 / 禁用说明；新增「快捷键」只读速查（键帽 `.kbd`，桌面端显示快捷记录 ⌘⇧Space）；同步页重排为账号行（字母头像 + 同步状态 + 立即同步/退出）、设备行（撤销 / 已撤销胶囊）与云端备份行，未登录时服务器地址与登录表单改为分组行；数据页按备份迁移 / 本地存储分组，危险操作行用 `--danger`；账号安全页改为密码行 + 危险操作行。新增设置专属文案 `settingsCopy.ts` 并入 `COPY`、`--raised` / `--switch-knob` 派生令牌与 7 个线性图标；`settingsNav.test.ts`（5 项）与 `reviewPrefs.test.ts` 提醒开关用例；首屏 CSS 10.9KB（预算 15KB）、JS 192.5KB（预算 200KB）。
- 视觉与交互精修（M4-03，「纸 · 墨 · 金」v2）：`styles.css` 增派生材质令牌 `--grain`（SVG 纸纹）/`--glow-2`/`--shadow-hover`/`--surface-2`/`--radius-sm`，`body` 叠纸纹 + 双层暖光，`h1–h3` 平衡换行；新增 `.page-head` 统一标签/统计/回顾/随机/回收站页头，标签页操作降噪为文字按钮 + 线性图标，随机页下拉改自绘箭头卡片与起步卡；`.day-head` 今日加金点、日期线与区块头改渐隐发丝线；卡片流 gap 14、`card-in` 错峰入场、悬停上浮 + 阴影加深、置顶 42% 金色晕染、`…` 悬停/聚焦显现触屏常显、`.is-menu-open` 提升层级防遮挡；输入台聚焦柔光环、空态「记下」退为安静文字、工具按钮改幽灵态 + 线性图片图标；`.view-in` 220ms 路由淡入；统计页重做年度热力（按周分列、仅 1 日标月、窄屏默认停在最近一周、今天金环）与月度柱（空月 3px 淡条、窄屏标签不换行）；`view.ts` 新增可单测的 `sideCharStat`（侧栏字数不再出现 `0.0 万字`），`copy.ts` 增统计单位/回收站副标题/随机/搜索提示文案；`.popover` 窄屏限宽避免遮挡「记下」。首屏 CSS 12.2KB（≤15KB）、JS 192.9KB（≤200KB）。

### Pending（不虚构为已完成）

- M0-05 真实 Cloudflare 免费账号部署与 `push(3)` / `pull(50)` / 登录 / 附件 PUT 的 CPU 与查询数实测，以及据此锁定批量上限。
- M0-06 Safari 17 / Firefox 的 OPFS 持久化实测、真实配额写满后的 `SQLITE_FULL`/`QuotaExceededError` 复现（本机仅验证 Chromium headless）；多标签 BroadcastChannel RPC（当前为非目标，先做 Web Locks 单主标签 + 接管）。
- M1-04 桌面端 release/dmg 打包、代码签名与公证（当前仅验证 debug `.app` 构建与真实 GUI 冒烟）。
- Playwright 端到端、视觉快照、axe 无障碍扫描、2 万张卡片搜索基准。
- M2 真实 Cloudflare 账号部署（Worker/D1/R2）、`pnpm backup:restore --from r2` 实跑、macOS Tauri 远程同步与真机 GUI 双端收敛实测、远端附件上传/下载缓存的真实浏览器联调与 Playwright 端到端用例化。
- M3 真机 GUI 可视化走查（托盘点击、`⌘⇧Space` 全局快捷键、失焦隐藏、`note://capture` 预填）：本会话 `screencapture` 全黑且 System Events 权限违例（-10004），仅完成 `cargo check`、debug app 构建、`open note://capture?text=...` 唤起与 headless Chromium mock IPC 冒烟；release/dmg 打包未做。
