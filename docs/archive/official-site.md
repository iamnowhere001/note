# note. 官网设计方案（v1.3 · 实现回填）

> 何时读我：设计、评审或实现官网前；需要确认官网定位、页面结构、视觉方向、Astro 工程约定与 Cloudflare Pages 免费部署时。
> 基线：2026-12-28，v0.2.2。状态：**P0–P2 已实施并上线**，生产地址 `https://note-site-13x.pages.dev/`；v1.3 增补「作者手记」与「别册 · 思维工具」（任务卡 `M155-01`），实现偏差见 `M120-01` 与本文第 8、9 节回填。
> 参考：[Sip](https://sip.qiaomu.ai/)、[quiet.md](https://quiet.md/)；相关规范：[视觉系统](../design/visual-system.md)、[UI 交付自检](../design/ui-checklist.md)、[部署指南](../deploy.md)。

## 1. 结论与已拍板 

**一句话**：把官网做成一张能翻页的纸——让访客在 10 秒内明白 note 是什么、为什么不同、现在怎么开始用。

| 决策项 | 定稿 |
|---|---|
| 首屏主张 | **「一张安静的纸，装得下你所有的想法。」** |
| 核心创意 | **一张纸的五个时刻**：同一张纸随滚动依次变成输入台、搜索、认知地图、知识库文档、数据路线图，对应「记 → 找 → 看 → 写 → 守」 |
| 主行动 | `在线打开 note`（首选，零安装）→ `下载桌面端` → `Deploy to Cloudflare` |
| 视觉方向 | 沿用应用「纸 · 墨 · 金」；不做渐变光斑、玻璃拟态、三栏功能卡、假评价、假数据、装饰性 3D |
| 技术栈 | **Astro 静态输出**，独立 `apps/site`；不接 React/Vue 集成、不接 SSR adapter、不用 Tailwind / UI 库 |
| 部署 | **Cloudflare Pages 免费层**；已上线 `https://note-site-13x.pages.dev/`（项目 `note-site`，wrangler 直传）；GitHub 自动构建为后续可选接入；v1 用 `*.pages.dev`，不绑卡、不买域名、不占应用 Worker / D1 |
| 在线体验 | 复用已初始化的 `https://note.quiet-b42a0e04.workers.dev`，不新建未初始化实例 |
| 统计与隐私 | 默认零统计、零 Cookie、零第三方脚本；不接 Cloudflare Web Analytics |
| 截图 | 用真实应用 + 固定演示数据重拍，放入站点生产资源；不使用个人工作区截图 |
| 开源表述 | `LICENSE` 补齐前，官网只写「源码公开 / 自由部署」，不写「开源」；许可证类型在首个公开版本前另行确认 |
| 安装包说明 | 如实写明未签名 / 未公证与首次放行步骤，提供 SHA-256 校验文件 |
| 站点预算 | HTML+CSS+JS（不含首屏图）≤ 120KB gzip；JS ≤ 25KB gzip；首屏图 ≤ 180KB；LCP ≤ 2.0s；CLS ≤ 0.02 |

## 2. 参考站拆解：学什么，不学什么

| 参考 | 值得学 | 不照搬 |
|---|---|---|
| [Sip](https://sip.qiaomu.ai/) | 首屏一句话讲清价值 + 一张主视觉；每项能力配真实界面与具体证据；下载入口在首屏、能力区后、页尾重复出现 | 能力清单过密、每个点都做成大卡片；note 的功能更少但更连贯，应讲「回路」而不是报菜名 |
| [quiet.md](https://quiet.md/) | 编辑式的克制与字体自信；把「翻别人的笔记本」做成可操作的产品证明；文案直白；真实引用 | 极度极简导致第一次访问者不知道数据在哪、怎么同步；note 需要一段说清「本地优先 + BYOC」的话 |
| 通用 SaaS 官网 | — | 渐变光斑、玻璃拟态、等宽三卡、假 Logo 墙、假数据、自动播放视频、Cookie 弹窗、客服气泡 |

**结论**：学 Sip 的「证据感」与 quiet.md 的「留白与直接」，用 note 自己的「纸页装订」叙事把能力串起来。官网本身也要像产品一样：轻、静、不追踪。

## 3. 定位、受众与页面任务

**访客是谁**

1. 想把记录留在自己手里的知识工作者（隐私敏感、反感订阅与打卡）。
2. 同时需要随手记和写长文的人（flomo 类只有卡片，语雀 / 飞书类冷启动重）。
3. 愿意为自部署花几分钟的开发者 / 效率工具玩家（看 GitHub、Deploy 按钮、免费层）。

**页面唯一任务**：让访客在 10 秒内判断「这是我的笔记」，并在 30 秒内完成三件事之一：

1. 打开 Web 版试一下（最低摩擦）；
2. 下载桌面端；
3. 收藏 / 点 Deploy to Cloudflare，稍后部署自己的同步。

**不做**：在线注册、newsletter、博客、竞品对比表、社区入口、在线客服、Cookie 弹窗。文档与变更日志链接到 GitHub，不在官网复制一套。

## 4. 核心创意与视觉目标

产品真正的不同不是「功能多」，而是形成了一个闭环：**记下 → 找回 → 回看 → 写长 → 自己保管**。官网用同一张纸走完这五步。

```
首屏                              随滚动（桌面端右侧纸面保持 sticky）
┌──────────────────┐              ┌──────────┬──────────────────┐
│ 一张安静的纸，     │              │ 01 记    │ 同一张纸：输入台      │
│ 装得下你所有的想法。│        →     │ 02 找    │ 同一张纸：搜索与标签   │
│ [在线打开] 下载 →  │              │ 03 看    │ 同一张纸：墨色认知地图 │
│  ┌────────────┐  │              │ 04 写    │ 同一张纸：知识库文档   │
│  │ 真实首页纸面 │  │              │ 05 守    │ 同一张纸：数据路线图   │
│  └────────────┘  │              └──────────┴──────────────────┘
└──────────────────┘              左侧章节索引有金色进度点；纸面 180–260ms 交叉切换
```

**为什么是它**：把「卡片笔记 + 回看 + 长文 + 本地优先」演示成一个连续动作，而不是五个并列卖点；同时直接长在品牌语言（纸、日签、书签、句点）上，别人无法原样搬走。

**边界**：不做滚动劫持，不锁滚动；正常滚轮阅读，视觉只是跟随。移动端不启用 sticky 长滚动，把五张「纸」分别放进对应章节；`prefers-reduced-motion` 下直接全部静态展示；无 JS 时内容完整可读。

**首版视觉目标（按 [ui-checklist.md](../design/ui-checklist.md) 验收）**

1. **首屏 1440×900**：标题 2 行、字号 `clamp(48px, 6.6vw, 92px)`；文案占 7 列、纸面占 5 列且右溢 ≤ 96px；首屏内同时看见主张、主 CTA 和纸面主体，不出现「大标题 + 空荡一屏」。
2. **五章区**：中间正文宽约 400–440px、右侧纸面最大宽约 560px；切换章节时纸面外框位置不跳动（CLS 0）；纸面只出现一个视觉焦点，不叠加浮夸投影。
3. **墨色「守」章**：路线图占内容区 8/12，正文行宽 ≤ 32em；金色只描「可选同步」一段线，金色面积 ≤ 该屏 5%。
4. **移动端 390×844**：首屏纸面完整出现在 CTA 之后，不被横向裁切；下载区三个路径纵向排列，触控目标 ≥ 44px；无横向滚动。

## 5. 页面结构与文案

单页为主，锚点导航；v1 不做独立 `/changelog`，更新亮点直接展示，其余链到 GitHub Releases / CHANGELOG。

```
[ 导航 64px：note.   记与找  回看  知识库  思维工具  数据与部署  更新  GitHub↗   在线打开↗ ]

01 首屏 Hero                      （一屏，左文右纸）
02 立场条                         （一句大字 + 两行小字 + 右栏「作者手记」，不用卡片）
03 五章回路：记 / 找 / 看 / 写      （桌面 sticky 纸面，移动端各自成段）
04 别册 · 思维工具                 （纸背色带 + 缝线目录纸：九板块 99 讲目录与在线入口）
05 墨色章节：守                   （全宽深墨色，数据路线图 + AI 边界）
06 写给谁 / 不写给谁              （引导句 + 两栏清单，建立信任）
07 现在开始                       （在线体验 / 下载桌面端 / 自部署，三条路）
08 最近更新 + FAQ                 （版本亮点 3 条 + 折叠问答 7 条）
[ 页脚：个人作品一句 + 链接 + 隐私声明 ]
```

### 5.1 导航

- 左：`note.` 字标（`note-logo-horizontal.svg`，不重排）。
- 中：`记与找`、`回看`、`知识库`、`思维工具`、`数据与部署`、`更新`；桌面显示（1024px 仍不换行），移动端收成菜单抽屉。
- 右：`GitHub ↗` 文字链 + `在线打开` 描边小按钮。**首屏只允许 Hero 主 CTA 一个墨色实心按钮**，导航按钮不抢主行动。
- 滚动超过首屏后导航加纸底模糊与发丝下边线；不隐藏导航；当前项按章节 / 别册 / 守 / 更新滚动更新（`aria-current="location"`）。外链统一新标签并带 `rel="noopener noreferrer"`。

### 5.2 首屏（Hero）

```
┌────────────────────────────────────────────────────────────────────┐
│ 本地优先 · 你自己的云 · 可选 AI                        印章式小字  │
│                                                                    │
│ 一张安静的纸，                                ┌─ 真实首页截图 ─┐    │
│ 装得下你所有的想法。                           │  撕页日签 12/27 │    │
│                                               │  输入台 + 3 张卡 │──右缘溢出
│ note 是卡片笔记，也是知识库。随手记、找得到、    │  无浏览器边框   │    │
│ 愿意回看，也写得了长文。数据先落在本机；         └────────────────┘    │
│ 要多设备同步，就放进你自己的 Cloudflare。       纸面轻投影 + 折角    │
│                                                                    │
│ [ 在线打开 note ]   下载桌面端 →                                    │
│ macOS · Windows · Web ｜ 无需注册 ｜ v0.2.1                          │
└────────────────────────────────────────────────────────────────────┘
```

- 眉题：`本地优先 · 你自己的云 · 可选 AI`
- 主标题：`一张安静的纸，` / `装得下你所有的想法。`
- 正文：`note 是卡片笔记，也是知识库。随手记、找得到、愿意回看，也写得了长文。数据先落在本机；要多设备同步，就放进你自己的 Cloudflare 免费账号。`
- 按钮：`在线打开 note`（墨色主按钮）/ `下载桌面端 →`（文字链）
- 小字：`macOS · Windows · Web ｜ 无需注册 ｜ v0.2.2`（版本号由 `index.astro` 从 `releases.json` 拼到 `hero.metaParts`，不写死在组件里）
- 主视觉不用浏览器套壳或倾斜 3D 手机；直接把应用界面做成一张「纸」，放在网格右栏并略裁出画布右缘，像从本子里抽出来的一页。左上叠一枚真实风格的日签「12 月 27 日 / 今天」，是应用已有的签名元素。
- 背景只保留极淡纸纹与左上暖光；不使用视频、轮播和自动动画。标题两行依次上浮 12px 淡入（≤ 450ms），纸面随后落位，只播一次。

### 5.3 立场条

> **不是第二大脑。是一张你愿意每天回来的书桌。**

下方一行：`没有红点，没有签到，没有排行榜。打开，就是一页等你落笔的纸。`

右栏 `作者手记`（细竖线分隔、宋体小字、金色眉题与落款，数据在 `stance.note / noteLabel / sign`）：一段第一人称的短文，说明做 note 的起因与取舍（不催、不替用户拿主意、断网也能找、数据在自己手里），给个人作品官网一个真实的作者声音。桌面左右两栏底对齐；`≤ 1023px` 折到下方，改为细横线分隔。

这一段是价值观锚点，把 note 和「知识管理工具 / 效率军备竞赛」区分开。

### 5.4 五章回路（核心区）

桌面端三栏：左侧 220px 章节索引（`01 记`…`04 写`，金色点标当前），中间解释文案，右侧 sticky 纸面。每章只放 1 个标题、1 段话、3 条具体证据；纸面只展示界面中最能说明问题的一块，不整屏缩略图堆叠。

| 章节 | 标题 | 正文 | 证据 | 右侧纸面 |
|---|---|---|---|---|
| 01 记 | **打开就是一张纸。** | 不用先选分类，也不用等网络。打开就能写，`⌘Enter` 记下；桌面端按 `⌘⇧Space` 从任何地方唤出小窗。离线照写，联网后同步在后台追。 | 不登录可写 · 离线可用 · 图片直接粘贴 · `#标签` 与轻标记 | 首页输入台 + 一张刚写下的卡片（暖金光环） |
| 02 找 | **想得起来，才算真的记下。** | 中文一两个字也能搜到，支持拼音与首字母。`#标签`、`has:`、`is:`、`after:` 这些条件，像问自己一个问题那样找旧想法。 | 本机全文搜索 · 多级标签树 · 搜索记忆与补全 | 搜索浮层 + 命中高亮 + 条件胶囊 |
| 03 看 | **记过的东西，会回来找你。** | 每日回顾、每周回顾、随机漫步、认知地图与统计，把散落的卡片连成一条回来的路。全部在本机计算，可一键关闭。 | 每日 5 张回顾 · 循迹 / 随缘漫步 · 本机认知地图 | **墨色认知地图**（全页唯一一处大面积深色，金色高地发光） |
| 04 写 | **从一张卡片，写成一篇文章。** | 知识库与 Markdown 文档，所见即所得和源码双模式。文档能引用卡片，卡片能提到文档，共用同一套搜索、同步与备份。 | 知识库与文档树 · 卡片引用 · 专注 / 打字机模式 · 本机版本历史 | 知识库文档页 + 左侧目录 + 卡片引用胶囊 |

- 每章高度约 `100vh`（最低 620px），纸面 `position: sticky; top: 96px`；进入新章只做 `opacity + translateY(8px)` 切换，不做 3D 翻转与缩放滚动。
- 左侧索引使用真实动作顺序「记 / 找 / 看 / 写 / 守」，数字在这里是内容本身，不是装饰编号。
- 五章数据统一放在 `src/data/site.ts` 的 `chapters` 数组；每个章节含 `id / index / verb / title / body / proofs / visualKey`，组件不写文案字面量。

### 5.5 别册 · 思维工具（v1.3）

放在五章回路与墨色「守」之间，作为夹在笔记本里的一本「别册」——不计入五个时刻编号，不打断原有节奏。区块 `#thinking-tools` 用纸背色带（`--paper-deep`）与顶部细线从纸面过渡到夜色。

- 左栏（5/12）：眉题 `别册 · 思维工具`，标题 `笔记本里，/ 夹着一本别册。`；两段正文说明「《现代思维工具 100 讲》九大板块 99 讲 + 发刊词与尾声、01 基本世界观是六块基石、02–09 为方法板块、每板块一张板块脉络、读完回看自己的卡片、阅读进度只存本机」；三条证据（`6 块基石托起 8 个方法板块` / `每板块一张「板块脉络」` / `读完回看自己的卡片`）；文字链 `翻开在线思维工具 ↗` 指向 `links.toolsApp = ${webApp}/#/learn`（新窗口 + `rel="noopener noreferrer"`）。
- 右栏（7/12）：一张 `--sheet` 目录纸卡——左侧金色缝线（`repeating-linear-gradient` 虚线）+ 书脊暗影；页眉 `别册目录 / 九大板块 · 99 讲`；九行 `ol.book-toc` 每行含序号、板块名（01 带金色「地基」标签）、讲数与一句简介；页脚引一句板块脉络题记 `先有世界观，才能谈方法论。` 与出处 `——《现代思维工具 100 讲》发刊词`。
- 九板块的 `ordinal / name / count / blurb` 必须与 `apps/web/public/tools/catalog.json` 逐项一致（`site.test.ts` 断言，避免官网与站内内容漂移）；合计 99 讲。
- `≤ 1023px` 单列（文案在上、目录纸在下）；`≤ 767px` 收紧行距与内边距，目录纸保持可读不溢出。滚动揭示只作用于左右两栏（0 / 80ms），无 JS 与 reduced-motion 下静态可见。
- 导航第 4 项 `思维工具` 指向本区块，滚动进入时下划线变金。

### 5.6 墨色章节「守」

全宽深墨底（`#171512`），把页面从暖纸切到安静的夜；这是全站唯一的深色大区块，承接「数据归你」的信任信息。

```
┌──────────────────────────────────────────────────────────────┐
│ 05 守                                                         │
│ 你的数据，走你自己的路。                                        │
│                                                               │
│  这台设备 ──先写这里──▶ 本机 SQLite / OPFS                     │
│      │                                                        │
│      └─ 可选同步（你自己开启）──▶ 你的 Cloudflare Worker + D1    │
│                                        │                      │
│                                        └──▶ 你的另一台设备      │
│                                                               │
│  没有 note 账号 · 没有 note 托管服务器 · 不绑 R2 · 不绑信用卡     │
│                                                               │
│  [ 一键带走 ] JSON / ZIP / Markdown    [ AI 默认关闭，钥匙在你手里 ] │
└──────────────────────────────────────────────────────────────┘
```

> 先写进本机 SQLite / OPFS；要多设备，就部署到你自己的 Cloudflare 免费账号。note 没有托管账号，没有一台替你保管笔记的服务器，也不要求你绑信用卡。
>
> **AI 是可选件，不是发动机。** 默认关闭；配置自己的模型后才工作，只发当前卡片附近的最少片段，结果只缓存本机，服务端零 AI。

- 路线图用细线 SVG + 等宽小标签，不用通用云朵图标；金色只描「可选同步」那一段线；不写未测数字与技术参数长表。
- 底部两枚安静的文字块：`带走`（JSON / ZIP / Markdown / flomo 导入）与 `AI 的边界`（默认关闭 / 最少片段 / 写入先确认）。详情链到 GitHub 文档。
- 两个重要事实不省略：**没有 note 托管服务器**；**同步只发生在你自己部署的 Cloudflare**。

### 5.7 写给谁 / 不写给谁

标题下先给一句引导（`audiences.lead`）：`做笔记的工具已经很多，note 不打算把功能清单拉得更长。先把「记、找、看、写、守」这条回路做顺，其余的事宁可不做。` 两栏标题只保留「它适合 / 它不打算」（去掉重复小字），无卡片，只用细竖线分开：

- **它适合**：想把记录留在自己手里的人；卡片和长文都想放一处的人；愿意为自部署花几分钟换长期安心的人；喜欢安静、不被打扰的回顾节奏的人。
- **它不打算**：做多人协作、评论与分享；做任务、日历与网页剪藏；做重度双链 / 白板；做移动端优先的原生 App；提供一个「注册就能用」的托管账号。

这一段比虚构用户评价更可信，也提前拦住错误预期。

### 5.8 现在开始

标题：**「现在，给自己留一张空白的纸。」** 三条路径按摩擦从低到高排列，不做三张等大卡片，用三行横向条目：

| 路径 | 说明 | 行动 |
|---|---|---|
| 先在浏览器里写一张 | 免安装；记录保存在当前浏览器。公开体验站不开放注册，想要自己的同步请走第三条。 | `在线打开 note`（本屏唯一墨色主按钮） |
| 装到桌面 | macOS（Apple Silicon）与 Windows x64；免费、无订阅；安装包尚未签名 / 公证，首次打开需按说明放行。 | `下载 macOS`、`下载 Windows`（线框按钮）+ `校验文件` 文字链 |
| 放进自己的云 | 约 1 分钟部署到自己的 Cloudflare 免费账号；Worker + D1，不需要 R2，不绑信用卡。 | `Deploy to Cloudflare` 按钮 + `部署文档` 文字链 |

### 5.9 最近更新 + FAQ

- 两列眉题与全站中文眉题一致：`—— 更新` / `—— 问答`（`.eyebrow`），不用英文 RELEASE / FAQ。
- **最近更新**：展示 3 条用户语言亮点（来自 `CHANGELOG.md` 已发布版本，例如「知识库文档：卡片之外也能写长文」「思维工具：9 个板块 99 讲」「Windows 桌面端来了」），右侧 `全部更新 ↗` 指向 GitHub Releases / CHANGELOG。页面不运行时请求 GitHub API。
- **FAQ**（`<details>` 折叠，默认全关）：
  1. note 收费吗？——免费使用、无订阅；同步运行在你自己的 Cloudflare 免费额度里。
  2. 必须注册或登录吗？——不用。Web 端记在当前浏览器，桌面端记在本机；只有多设备同步才需要自己的服务器和账号。
  3. 在线体验会把我的笔记传走吗？——不会自动传。公开体验站不开放注册，记录保存在当前浏览器；想让多台设备同步，部署自己的服务器。
  4. 支持哪些平台？——Web、macOS（Apple Silicon）、Windows x64；暂时没有 iOS / Android 原生客户端，移动浏览器可使用基础响应式界面。
  5. 为什么 macOS / Windows 会拦截安装包？——尚未做开发者签名与公证；首次打开按安装说明放行，并在下方提供 SHA-256 校验文件。
  6. AI 会自动上传我的笔记吗？——不会。AI 默认关闭，只有你配置模型并主动触发时才请求，只发送当前任务需要的最少片段，结果只缓存本机。
  7. 怎么把数据带走？——可导出 JSON / ZIP（Markdown + 图片 + manifest），也能导入 flomo 备份。

### 5.10 页脚

`note.` 字标 + 一句 `个人作品 · 本地优先的卡片笔记与知识库。`（`text-wrap: balance`，避免孤字成行）；三列链接：产品（在线体验 / 下载 / 更新日志）、开发者（GitHub / 部署文档 / 安全说明）、关于（许可 / 反馈）。底部一行：

`这个页面不加载第三方脚本，不设 Cookie，也不收集你的阅读行为。`

## 6. 视觉系统

### 6.1 颜色（只取品牌 6 色）

| 角色 | 色值 | 用法 |
|---|---|---|
| 纸 | `#FAF8F3` | 全站底色 |
| 纸背 | `#F4F0E8` | 交替区块、纸面背衬、分隔底 |
| 墨 | `#241F19` | 正文、标题、唯一主按钮 |
| 次墨 | `#756D61` | 说明、页脚、眉题（需 ≥ 4.5:1） |
| 金 | `#9C5E12` | 链接悬停、当前章节点、日签月栏、细描边；深色底上用 `#E6B566` |
| 夜墨 | `#171512` | 仅「守」章节深色底 |

- 发丝线：`rgba(36,31,25,0.08)`；控件边框用 `#8E8372` 的低透明版本。
- 金色不做大按钮、不做整段底色、不做渐变主视觉；全站金色出现不超过 7 处，且每处都有语义（当前章、落款、句点、地图高地、路线可选段）。
- 深浅模式：官网**不做**跟随系统的全站深色主题；「纸」是品牌本体，唯一深色是「守」章节。保证强制高对比模式下仍可读。

### 6.2 字体

| 角色 | 字体 | 规格 |
|---|---|---|
| 品牌字标 | `note-logo-horizontal.svg`（Georgia Bold 字标 + 金句点） | 直接使用 SVG，不重排 |
| 中文标题 | 思源宋体 / Noto Serif SC / Songti SC 栈；如跨平台一致性不足，构建期子集化仅标题用字（目标 < 150KB） | Hero `clamp(48px, 6.6vw, 92px)` / 1.12；章节标题 `clamp(34px, 4vw, 56px)` / 1.2；字重 600，字距 `-0.01em` |
| 正文 | 系统无衬线：PingFang SC → HarmonyOS Sans SC → Noto Sans SC | 17px / 1.85（导语 20px / 1.75）；最大行宽 36em |
| 数字 / 标签 | 自托管 `Instrument Serif`（仅拉丁与数字，子集约 20KB）或系统衬线；工具文字用系统等宽 | 眉题 11–12px，字距 0.16em；版本 / 快捷键用等宽 |

- 不加载 5MB 级全量中文字体；标题以系统宋体为主，子集化只作为增强，预算超了就不带。
- 首屏最多 3 级字阶：主标题、正文、标签；不靠字重 + 颜色 + 大小三者同时叠加区分。
- 中文标题允许手动断行（`<br>` 或 `text-wrap: balance`），避免「的」「了」孤字；不把中文标题改成英文式全大写排版。

### 6.3 网格与版式

- 容器最大宽 `1200px`；12 列，列距 24px；桌面外边距 32px，平板 24px，手机 20px。
- 区块纵向节奏：桌面 112–128px，手机 72–80px；不要每个区块都套大圆角卡片，大多数内容直接落在纸上。
- 圆角只用于界面截图外框（14 / 18px）、按钮（10px）与键帽（6px）；全站不做 32px 超大圆角。
- 分隔只用发丝线，不用粗横线和大色块标题条；章节索引像书页页边，不画成进度条仪表盘。
- 首屏 7/5 分栏（文案 7，纸面 5，纸面允许溢出右缘 48–96px）；中段 2/8/2 或 3/5/4；移动端单列。

### 6.4 图像素材

- **只用真实应用截图**：由 `apps/site/scripts/shoot-shots.mjs` 驱动本机 Web 应用，以固定演示数据在 1440×900 @2x 下拍摄；不包含个人真实笔记、真实标签、邮箱或本机路径。
- 首屏：首页浅色（输入台 + 3 张卡片）；02：搜索浮层；03：认知地图浅底上的墨色面板；04：知识库文档页（含目录与一张卡片引用）；05：不拍截图，用路线图。
- 截图裁切到真正说明问题的一块，保留应用内部圆角与纸面受光边；不加 3D 倾斜、透视、夸张阴影和假浏览器地址栏。
- 可加 1–2 张局部放大（日签、键帽、标签胶囊），但每屏只用一张主图；图片全部写明 `width/height` 与中文 `alt`，首屏 eager + `fetchpriority="high"`，其余 lazy。
- 站点素材存入 `apps/site/src/assets/shots/` 并入库：它们是**官网生产资产**，不是 `.screenshots/` 里的测试证据。图片交给 Astro `<Picture>` / `<Image>` 在构建期输出 AVIF / WebP 多尺寸。

## 7. 动效、移动端、可访问性与性能

### 7.1 动效

| 位置 | 动效 | 约束 |
|---|---|---|
| 首屏入场 | 眉题、标题两行、正文、操作、元信息错峰上浮 12px 淡入；纸面 580ms 落位，日期日签 420ms 淡入并轻微放大归位 | 只播一次；总时长 ≤ 900ms；不阻塞 LCP |
| 首屏纸面 | 桌面精细指针下纸面随指针轻倾（旋转 ±1°、位移约 3px），日期日签反向轻移，右上折角 hover 轻微放大 | 仅 `(hover: hover) and (pointer: fine)` 且非 reduced-motion；离开 / 失焦 / 媒体查询变化复位；不做鼠标轨迹光晕 |
| 滚动揭示 | 章节文案与截图、立场（含手记）、别册左右两栏、守章、受众、开始、更新/FAQ 区块进入视口时上浮 10px 淡入一次，同组错峰 ≤ 130ms | JS 加 `reveal-ready` 后才启用；不劫持滚动；无 JS 与 reduced-motion 静态可见 |
| 五章滚动 | 纸面 sticky 交叉切换，260–300ms `opacity + translateY(10px) + scale(0.988)`；图注延迟 60ms 淡入上移 4px | IntersectionObserver；不劫持滚动；切换只由章节进入触发 |
| 章节索引 | 金色圆点切换，金色 1px 线标沿竖轨平滑移动到当前章（320ms）；当前章编号变金 | 只表示当前章；移动端隐藏竖轨与线标；不做鼠标跟随光晕 |
| 顶部导航 | 桌面当前栏目下划线变金，移动菜单当前项文字变金；滚动 rAF 节流更新，开始 / 安装区不高亮 | 导航共 6 项（新增 `思维工具`）；当前项带 `aria-current="location"` |
| 按钮 / 链接 | 120ms 颜色与 1px 位移；箭头图标 hover 顺方向平移 2px；按钮按下 `scale(0.985)` | 焦点环始终可见；触屏按下不回弹过度 |
| FAQ / 移动菜单 | FAQ 标题 hover 变金、展开内容 240ms 淡入上移 6px；移动菜单面板 220ms 下滑淡入 | 保留原生 `<details>`；reduced-motion 瞬显 |
| 深色章节 | 路线图进入视口时框线 / 文字淡入，可选同步金线 720ms 绘制，箭头在 580ms 后分层显现 | 只播一次；无 JS 与 reduced-motion 直接完整显示 |
| 移动端 | 无 sticky 长滚动；每章直接显示对应截图并轻抬淡入 | 静态内容 + 少量淡入，不拖累低端手机 |

**明确不做**：滚动进度条百分比、鼠标轨迹光晕、数字滚动增长、自动轮播、背景视频、3D 卡片翻转、页面加载遮罩。

### 7.2 响应式与可访问性

- 断点：`< 768px` 单列、导航抽屉；`768–1023px` 两列简版（别册折为单列）；`≥ 1024px` 完整 sticky 版。
- 触控目标 ≥ 44×44px；导航抽屉可用 Esc 关闭、打开时锁焦点；提供跳到正文链接；所有锚点可键盘到达。
- 对比度：正文、链接、按钮、页脚文字 AA 以上；金色不用于小字号正文（用 `#9C5E12` 或墨色）。
- 语义结构：`header / nav / main / section / footer`，每个 section 有可读标题；截图有描述；`lang="zh-CN"`；折叠 FAQ 用原生 `<details>`。
- 静态内容不依赖 JS：所有章节、下载链接、FAQ 在 HTML 里；纸面交互、滚动揭示、导航当前项与路线图分层都由唯一的 `paper.ts` 渐进增强，脚本失败时内容全部静态可见；`prefers-reduced-motion: reduce` 下关闭所有新增动画与过渡。

### 7.3 性能预算（独立于应用首屏预算）

- 首访传输（不含首屏图）HTML + CSS + JS ≤ 120KB gzip；JS ≤ 25KB gzip；首屏 AVIF ≤ 180KB。
- LCP ≤ 2.0s（4G 环境）、CLS ≤ 0.02、Lighthouse 性能 / 无障碍 / SEO ≥ 95。
- 图片由构建期生成 AVIF / WebP 多尺寸，`srcset` + `sizes`；字体仅自托管必需子集并 `font-display: swap`；首屏图 `fetchpriority="high"`，首屏以下图片 `loading="lazy"`。
- 不加载第三方字体 CDN、统计脚本、客服脚本、视频播放器；无运行时数据请求（版本、下载地址均在构建期固化）。
- `Cache-Control`：`/_astro/*` 带 hash 长期 `immutable`；HTML 短缓存；`_headers` 配置 `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy` 与 CTA 收紧的 CSP（以实际构建产物为准，不写坏脚本）。

## 8. Astro 工程实施方案

### 8.1 使用边界

Astro 只承担**官网静态站生成**，不进入应用运行时：

- `output: 'static'`；不接 `@astrojs/react` / Vue / Svelte，不接 SSR adapter，不用 Astro Actions、Server Islands、Sessions。
- 不引入 Tailwind、UI 组件库、图标库、动画库；样式用 CSS 变量 + 原生 CSS，图标只用少量内联 SVG。
- 只用一个客户端入口 `src/scripts/paper.ts`（原生 TS，`<script>` 引入，由 Astro 打包），负责 sticky 纸面与索引切换；不写框架岛屿。
- 产物只有 `apps/site/dist/` 的静态文件；应用 `apps/web`、Worker、D1、Tauri、协议与同步状态机全部不动。

### 8.2 目录结构

```
apps/site/
  astro.config.mjs
  package.json
  tsconfig.json
  tsconfig.check.json        # tsc 只检查站点 .ts（Astro 7 不支持仓库 TS 7）
  src/
    layouts/BaseLayout.astro
    pages/
      index.astro
      404.astro
      robots.txt.ts          # 构建期端点输出 robots.txt
      sitemap.xml.ts         # 构建期端点输出 sitemap.xml
    components/
      SiteNav.astro
      HeroPaper.astro
      StanceBand.astro
      LoopSection.astro
      ThinkingBook.astro     # 别册 · 思维工具（目录纸 + 在线入口）
      PaperStack.astro
      TrustSection.astro
      Audiences.astro
      StartHere.astro
      UpdatesFaq.astro
      SiteFooter.astro
      Shot.astro             # Picture/Image 响应式截图
    data/
      site.ts                # 导航、章节、FAQ、外链；文案唯一来源
      site.test.ts           # 令牌、无裸色、链接/文案/预算断言
      releases.json          # 发版脚本生成并入库；不运行时请求 GitHub
    scripts/paper.ts         # 唯一的客户端渐进增强
    styles/
      tokens.css             # 站点令牌（核心 6 色与 app tokens 对齐）
      base.css
      site.css
      sections.css           # 后半段区块样式（站点文件 ≤ 600 行只约束代码扩展名）
    assets/
      note-logo-horizontal.svg
      shots/*.png            # 真实应用截图（演示数据）
  public/
    favicon.svg
    og.png
    _headers
  scripts/
    shoot-shots.mjs          # 用演示数据拍真实界面与 OG
    shoot-site.mjs           # 三档视口截图 + axe + 键盘/无 JS/reduced-motion 体检
    sync-release.mjs         # 发版后生成 releases.json
    check-dist.mjs           # 构建后预算、产物、CSP hash 自检
```

- `.astro` 组件按区块拆分，单个组件目标 ≤ 250 行（虽不在仓库 `.ts` 600 行守卫内，仍按可读性自我约束）；`.ts` / `.mjs` 沿用仓库守卫：≤ 600 行、无 `any`、无 `@ts-ignore`、无 `skip/only`、无调试输出。
- `astro.config.mjs` 只保留最小配置：

```js
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL || 'http://localhost:4321',
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
});
```

- 图片优化走 Astro 内置 `astro:assets`（`<Picture>` / `<Image>`）；本机安装未要求额外放行 Sharp 安装脚本，未改动 `allowBuilds` 来源规则（如换环境出现安装脚本拦截，再按需加最小白名单）。

### 8.3 依赖与脚本

- 只在 `apps/site/package.json` 增加 **devDependencies**：`astro`、`typescript`、`vitest`、`@types/node`；全部按仓库规则写 `catalog:`，并把 `astro` 的精确版本 `7.5.3` 写进 `pnpm-workspace.yaml` 的 `catalog`。
- **偏差（实施时）**：最初规划的 `@astrojs/check` 因 `astro check` 不支持仓库共享的 TypeScript 7.1.2（提示需 TS 6 或实验性 mapper）而移除；不为站点降级全仓 TS，`typecheck` 改为 `tsc --noEmit -p tsconfig.check.json`（覆盖 `src/data/**/*.ts`、`src/scripts/**/*.ts`、`src/pages/**/*.ts`），`.astro` 模板由构建、`check-dist.mjs`、`site.test.ts` 与三档截图体检兜底。
- 不加入任何 `dependencies`（运行时依赖为 0）；不装 React；不引入 Tailwind、UI 组件库或动画库。
- `apps/site/package.json` 脚本：

| 脚本 | 命令 | 用途 |
|---|---|---|
| `dev` | `astro dev` | 本地预览 `localhost:4321` |
| `build` | `astro build && node scripts/check-dist.mjs` | 生成静态站并强制执行站点预算 / 链接自检 / CSP hash 注入 |
| `preview` | `astro preview` | 本地预览构建产物 |
| `typecheck` | `tsc --noEmit -p tsconfig.check.json` | 站点 `.ts` 类型检查，纳入 `pnpm check` |
| `test` | `vitest run` | 令牌、数据、产物断言，纳入 `pnpm check` |
| `shots:site` | `node scripts/shoot-site.mjs` | 三档视口截图、axe、键盘/无 JS/reduced-motion 体检 |
| `release:sync` | `node scripts/sync-release.mjs` | 发版后从 GitHub Release 回填 `releases.json`（默认取根 `package.json` 版本，可 `--tag` 指定） |

- `pnpm check` 会自动把 `@note/site` 的 `typecheck` 与 `test` 纳入 Turbo；`pnpm build` 会构建站点；`pnpm verify` 因而自动覆盖站点构建与站点自检。应用首屏预算脚本 `verify:budget` 不改，只检查 `apps/web`。
- `oxlint apps packages scripts e2e` 会扫描站点的 `.ts` / `.mjs` 文件；`.astro/` 生成目录已加入 `.oxlintrc.json` 的 ignorePatterns 与 `.gitignore`。
- 现有 `verify:guards` 对 `apps/site` 的 `.ts` / `.mjs` 自动生效（行数、any、密钥、调试残留等）；**偏差**：`scripts/verify/guards.mjs` 的 `SKIP_DIRS` 增加 `.astro` 生成目录（仅为跳过 `astro sync` 生成的非源码类型缓存，不放宽任何红线阈值，已向用户报告）。`.astro` 与 `apps/site/src/styles` 不在其扫描范围内，因此由站点自己的 `site.test.ts` 补位：核心 6 色与 `apps/web/src/styles/tokens.css` 一致、组件与样式无裸 hex、无 `!important`、链接常量以 `https://` 开头、所有 `target="_blank"` 均带 `rel="noopener noreferrer"`。
- `check-dist.mjs` 在构建后检查：`index.html`、`404.html`、favicon、OG、`robots.txt`、`sitemap.xml`、`_headers` 存在；站内资源与 CSS 无外链；页内 `#anchor` 均命中 `id`；`target="_blank"` 带 `rel="noopener noreferrer"`；https 外链新窗口；不出现「开源」；图片有 `alt/width/height/srcset/sizes`；仅 1 张 eager 位图且 `fetchpriority="high"`；hero AVIF 且最大 AVIF ≤ 180KB；客户端脚本唯一；gzip HTML+CSS+JS ≤ 120KB 且 JS ≤ 25KB；`robots`/`sitemap` 形态正确；并把首页内联脚本（JSON-LD 与 module，共 2 个）的 sha256 base64 哈希幂等写入 `dist/_headers` 的 CSP `script-src`，确保 Pages 上内联脚本不被拦截；canonical 非 https 仅警告（本地构建预期）。

### 8.4 数据、截图与发布联动

- `src/data/site.ts` 只放类型化常量：`nav`、`chapters`、`audiences`、`faqs`、`links`、`downloads`；组件通过 props 接收，不散落硬编码链接。
- `releases.json` 由 `scripts/sync-release.mjs` 在发版流程最后生成并入库，内容包含：`version`、`date`、`highlights`（3 条）、`downloads`（macOS / Windows 资产 URL）、`checksums`、`releaseUrl`、`deployUrl`。官网构建只读这个文件，**不请求 GitHub API、不请求网络**。脚本默认版本取**根 `package.json`**（曾按 `apps/web/package.json` 取到过期的 0.1.0，已更正），也可用 `--tag vX.Y.Z` 指定；已对真实 v0.2.1 实测同步成功。
- 发版联动：`pnpm release` 成功后运行 `pnpm --filter @note/site release:sync`（或由 GitHub Actions 在 Release 完成后执行），更新 `releases.json` 并触发 Cloudflare Pages 重新部署；站点单测校验 `highlights.length <= 3`、下载链接存在、版本格式合法，不断言与 `apps/web/package.json` 同步，避免应用改版本号但尚未发版时卡住主仓 `pnpm check`。
- 页面级 SEO：`BaseLayout.astro` 统一输出 `<title>`、description、canonical、OG/Twitter 标签、`theme-color`、favicon、JSON-LD `SoftwareApplication`（`offers.price = 0`；`license` 在补 `LICENSE` 前不写）；`robots.txt` 与 `sitemap.xml` 由 Astro 构建期端点 `src/pages/robots.txt.ts`、`src/pages/sitemap.xml.ts` 生成（不再手写静态文件），canonical 来源为构建期 `SITE_URL`。
- OG 图：`public/og.png` 为 1200×630 静态图，沿用 Hero 版式（纸底、主标题、右侧纸面、右下 `note.`），在大改版时重生成，不按每次发版变化。
- 拍摄脚本：`shoot-shots.mjs` 只连本地开发服务（`pnpm dev:web`），使用固定演示数据；启动前检查目标 URL 为 localhost，防止误连线上个人实例；输出指定裁切区域到 `apps/site/src/assets/shots/`，完成后人工 Read 图片核对无个人信息。

### 8.5 实施顺序

1. 建 L 档任务卡（6 条可测验收；记录新增 Astro 构建依赖与 TS 7 兼容偏差）。
2. 在 `pnpm-workspace.yaml` catalog 锁定版本，创建 `apps/site` 最小骨架、tokens、数据文件与布局；先跑通 `astro build`。
3. 拍 5 张演示截图 → 做 Hero、立场、五章、守、开始、更新/FAQ、页脚 → 移动端。
4. 接入 `paper.ts`、`check-dist.mjs`、`site.test.ts`、`_headers`、OG、robots / sitemap 端点 / JSON-LD。
5. 本地跑 `pnpm check`、`pnpm verify`、三档截图自评、axe、Lighthouse。
6. 建 Cloudflare Pages 项目 → 首次部署拿域名 → 回填 `SITE_URL` 再部署 → 线上 CSP / 无第三方请求复核并记录证据。

> 2026-12-27：上述 1–6 已按实际实现完成并上线，证据见 `M120-01` 任务卡（收尾后归档）。

## 9. Cloudflare Pages 免费部署

### 9.1 生产配置

| 项 | 配置 |
|---|---|
| 平台 | Cloudflare Pages 免费套餐，无需绑信用卡 |
| 仓库 | 当前 GitHub 仓库；生产分支 `main` |
| Pages 项目名 | `note-site`（实际分配子域 `https://note-site-13x.pages.dev/`） |
| 根目录 | `/`（monorepo 根，自动执行 `pnpm install`） |
| 构建命令 | `pnpm --filter @note/site build`（本地/CI 均先注入 `SITE_URL`） |
| 输出目录 | `apps/site/dist` |
| 环境变量 | `SITE_URL=https://note-site-13x.pages.dev`；GitHub 自动构建接入时再配 `NODE_VERSION=24`、`PNPM_VERSION=12.30.1` |
| 构建监听路径 | `apps/site/**`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`；应用代码改动不触发官网构建 |
| 发布 | 当前由 `wrangler pages deploy apps/site/dist --project-name note-site --branch main` 直传生产；GitHub 自动构建 / PR 预览为后续可选接入；控制台可一键回滚 |
| 缓存 | 带 hash 的 `/_astro/*` 长期 `immutable`（线上实测 `public, max-age=31536000, immutable`）；HTML `public, max-age=0, must-revalidate` |

- **上线记录（2026-12-27）**：`SITE_URL=https://note-site-13x.pages.dev pnpm --filter @note/site build` → `wrangler pages deploy` 42 个文件；线上 canonical、`robots.txt`、`sitemap.xml`、404、安全响应头与 `_headers` 全部生效，CSP 两个 sha256 与页面内联脚本逐一匹配，Playwright 线上加载无控制台错误、请求仅同源。首部署后约数秒内域名曾有短暂 522（Cloudflare 边缘生效），随后恢复正常。
- 纯静态站不消耗应用 Worker / D1 配额；按 Cloudflare 当前免费层，Pages 的静态请求与带宽足够个人项目使用（具体额度以控制台为准）。
- 不需要 Pages Functions、KV、R2、D1 或任何后端；无运行时 secrets。
- 可选绑定自有域名作为后续动作，v1 不列入上线前置；`*.pages.dev` 即视为可对外访问的交付地址。

### 9.2 域名与访问提示

- **v1 默认**：官网 `https://note-site-13x.pages.dev/`，在线体验 `https://note.quiet-b42a0e04.workers.dev`；两者都由 Cloudflare 免费托管。
- **后续可选**：自有域名 `note.<domain>` 指向官网，`app.<domain>` 指向体验 Worker；HTTPS 自动签发，托管仍免费（域名本身有年费）。
- **大陆访问提示**：`*.pages.dev` / `*.workers.dev` 在部分网络可能不稳定；v1 接受此限制并在验收时记录实际可达性。若后续主要受众在境内，再把同一静态产物镜像到 GitHub Pages 或境内静态托管，并以主域名 `rel="canonical"` 指向官网。

### 9.3 在线体验实例的安全前提

- 使用已初始化的 `https://note.quiet-b42a0e04.workers.dev`；访客的卡片只存在各自浏览器，公开体验站不开放注册。
- **不要把未初始化的新 Worker 直接作为官网体验链接**：任何首个访问者都可能打开 `/setup` 创建第一个账号。若未来另建专用体验实例，必须先用 `SETUP_TOKEN` 初始化再对外链接。
- 站点里体验地址只在 `src/data/site.ts` 的 `links.webApp` 出现一次；切换地址只改一处。

## 10. 默认边界与不做的事

- **v1 不做**：独立 `/changelog`、英文版、可翻阅演示本、博客、搜索、评论、在线注册、Cookie 同意条、A/B 测试、访问统计。
- **官网不做全站深色主题**：只有「守」章节是深色；不提供主题切换按钮。
- **不虚构信任证据**：没有真实用户评价前不放评价；不显示 GitHub Star 数、下载量、用户数、运行时长。
- **不写未验证事实**：不写「3 秒记下」「最快」「唯一」；「免费」必须带边界（无订阅，自部署用你自己的 Cloudflare 免费额度）；「开源」等 `LICENSE` 补齐后再写。
- **不碰应用红线**：不改协议、schema、迁移、鉴权、Worker / D1、Tauri；不把站点依赖引入 `apps/web`；不把站点样式塞进应用样式预算。

## 11. 实施步骤与验收清单

### 11.1 节奏

| 阶段 | 交付 | 预估 |
|---|---|---|
| P0 素材 | 5 张演示数据截图（含裁切与 alt）、`releases.json`、链接清单定稿 | 0.5 天 |
| P1 骨架 | `apps/site` 落地；Hero、立场、五章、守、开始、更新、FAQ、页脚；移动端；Pages 预览 | 1–1.5 天 |
| P2 打磨 | sticky 纸面、路线图、图片 AVIF / WebP、OG、SEO、`_headers`、a11y、Lighthouse；上线生产 | 1 天 |
| P3 以后 | 独立 `/changelog`、英文版、可翻阅演示本、自有域名与国内访问观察 | 按需 |

### 11.2 验收清单（每项留可复现证据）

- [ ] 首屏 5 秒能读出：本地优先的卡片笔记 + 知识库；数据先在本机；同步放自己的 Cloudflare；主 CTA 是在线体验与下载。
- [ ] 全页只有一个核心签名元素（随滚动变化的纸面）；没有滚动劫持；无 JS / reduced motion 时内容完整。
- [ ] 所有截图来自真实应用和固定演示数据，无个人笔记、邮箱、路径；图片有 `alt`、宽高与响应式尺寸；素材位于 `apps/site/src/assets/shots/`。
- [ ] 视觉检查：每屏最多一个墨色主按钮；金色仅语义点缀；无渐变光斑、三卡堆叠、假评价、假数字。
- [ ] 1440×900、768×1024、390×844 三档截图自评通过，无横向溢出、无孤字标题、无贴边；满足第 4 节 4 条视觉目标。
- [ ] 键盘可走完全页；焦点可见；导航抽屉可 Esc 关闭；对比度 AA；axe 0 serious/critical。
- [ ] 性能：Lighthouse 性能 / 无障碍 / SEO ≥ 95；JS ≤ 25KB gzip；HTML+CSS+JS ≤ 120KB gzip；首屏图 ≤ 180KB；LCP ≤ 2.0s；CLS ≤ 0.02。
- [ ] 工程：`pnpm --filter @note/site build` 通过且 `check-dist.mjs` 通过；`pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；`pnpm --filter @note/site typecheck` 通过（TS 7 下以 tsc 覆盖 `.ts`，`.astro` 由构建与 `check-dist` 兜底）；无运行时依赖。
- [ ] Astro 边界：无 React/Vue 集成、无 SSR adapter、无运行时 GitHub 请求；唯一客户端脚本为 `paper.ts`。
- [ ] 部署：免费层不绑卡；生产地址外网可访问；线上 CSP 无报错；GitHub 自动构建 / PR 预览列为后续可选（当前直传已验证）。
- [ ] 发布：至少一次发版后 `releases.json`、官网版本号与 GitHub Release 一致；下载与校验链接可达。
- [ ] 文案：未出现「开源」失实表述；未签名安装包放行说明与 SHA-256 校验可见；「免费」边界说明清楚。
- [ ] 隐私：页面无第三方脚本、无 Cookie、无统计；`robots.txt`、`sitemap.xml`、canonical、OG 图有效。
- [ ] 流程：M 档任务卡建卡 → 证据写入验收项 → `pnpm close-card` 收尾，CHANGELOG Unreleased 只写一句用户可感知变化。

## 12. 一句话给实现者

先做出一张**让人想坐下来写字的纸**：首屏是它，滚动是它，最后把笔交给访客。其余所有版式、动效和代码，都为这张纸让路。