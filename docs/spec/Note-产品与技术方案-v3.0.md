# note 产品与技术设计方案 v3.0

> 一个复刻 flomo 产品哲学的本地优先卡片笔记：macOS + Web，每个人用自己的 Cloudflare 免费账号自部署，Cloudflare 云存储与多端同步，不做 AI。
>
> 版本：v3.0 · 2026-12-19 · 产品名：note · 主题色：暖金琥珀
>
> 本版已确认：产品名 note、暖金琥珀色、flomo HTML 导入放 P1、仅使用 Cloudflare 免费额度（不启用 Workers Paid）、多用户各自登录自己的 Cloudflare 账号部署、依赖采用经过核对的当前稳定版本（以 M0 当天 lockfile 为准）。
>
> **v3.0 是 v2.0 经批判性审查后的修订版**，逐条意见见《Note-方案审查意见-v2.md》（`docs/archive/`）；面向「单人 + 编码 Agent」长期迭代与开源的仓库约定、AGENTS.md/任务卡/ADR 模板、Token 效率与体验守卫见《Agent 协作开发与可持续迭代架构》（`docs/architecture/agent-iteration.md`）。
>
> **相对 v2.0 的主要变化**
>
> 1. **把计算搬回客户端**：服务端不再建 FTS5 / `search_text` / 标签表；每周逻辑备份改由客户端本地打包后分片上传；过期清理改为鉴权后的维护接口。原因是 D1 的查询执行与结果序列化都计入 Worker CPU，免费版 10ms 是真正的硬约束。
> 2. **P0 去掉 Durable Objects 与 Cron**：实时通知降为 P1 可选增强，正确性由 15 秒轮询 + 事件触发同步保证。自部署只剩 Worker + D1 + R2。
> 3. **同步协议补洞**：显式 CAS（`note_revisions` 主键）、默认 push ≤ 3 / pull ≤ 50 并自适应降批、附件参与三方合并、30 天清理后的迟到写 `gone` 规则、`changes` 永不裁剪、`created_at` 时钟夹紧、新增客户端本地状态机（§6.8）。
> 4. **中文搜索改为确定性 CJK bigram 索引 + 精确后过滤**，不再依赖 `Intl.Segmenter`，不再漏结果。
> 5. **桌面端支持无云端本地模式**；按 Worker origin 分库；协议版本化（`/api/v1`、`X-Note-Protocol`）。
> 6. **排期改为诚实的区间**：总量 36–55 个工作日（≈ 8–12 周）。

---

## 0. 一页结论

**产品主张：** 不做「第二大脑」，只做一张安静的书桌。把「记下来 → 以后找得到 → 愿意回头看」这一条回路做到极致，其余一律克制。

**方案要点**

| 维度 | 决定 |
|---|---|
| 端 | macOS（Tauri 2）+ Web（响应式 SPA，手机浏览器可用）；首发不做原生 iOS/Android |
| 部署形态 | 单实例单账号（single-tenant）；其他用户各自登录自己的 Cloudflare 账号部署一份，不提供共享多租户服务 |
| 体验核心 | 单输入框、无标题、纯文本 + `#标签` + 图片条；全局快捷键、菜单栏快捷记录；桌面端无云端也可先本地使用 |
| 数据策略 | 本地优先：Tauri 用本机 SQLite，Web 用 SQLite WASM + OPFS，断网可完整读写；搜索、标签、备份打包、清理编排全部在客户端完成 |
| 云端 | **P0 仅三件**：Cloudflare Worker（API + 静态资源）、D1（最小同步状态库）、R2（图片与备份桶），全部在免费额度内。Durable Objects（实时通知）为 P1 可选增强，不参与正确性 |
| 同步 | 追加式**不可裁剪**变更日志 + 服务端游标；卡片级显式 CAS；附件参与三方合并，合不干净就保留「冲突副本」，绝不静默丢内容；客户端时钟夹紧 |
| 明确不做 | 标题/文件夹、Markdown/LaTeX/富文本、双向链接图谱、待办/日历、协作/分享、收藏剪藏、AI、签到徽章 |
| 成本 | ¥0：仅使用 Cloudflare Workers / D1 / R2 免费额度，不启用 Workers Paid，不依赖 DO / Cron |
| 最大风险 | 免费版 Worker 单请求 10ms CPU（**D1 的查询执行与结果序列化也计入其中**）与 D1 500MB 上限；已用「计算搬回客户端 + 单 mutation 原子批 + 默认小批量自适应 + 客户端分片备份」规避，M0 第一件事是实测；另需实测中国大陆访问 Cloudflare 的网络质量 |

**三条不可妥协**

1. **记录不被网络阻塞**：点发送即落本地库，界面立刻出现；没有配置云端也能记。
2. **内容不被静默丢弃**：任何同步冲突都保留双方内容，回收站保留 30 天；推送途中的再次编辑、清理后的迟到写入也不丢。
3. **不替用户做整理**：没有必填分类、没有自动标签、没有未经请求的「智能」建议。

**一条成本红线：** 任何功能都必须在 Cloudflare 免费额度内跑通（Worker 10ms CPU/请求、D1 500MB、R2 10GB/月），不得以「开个 Paid 就好了」作为设计前提。**推论：凡是客户端能做的事（搜索、标签、备份打包、清理编排），都不要放进 Worker。**

**一条数据安全红线：** 对「内容是否可能丢」有歧义的裁决，一律偏向保留（并集、冲突副本、软删除）；宁可多留一条，也不静默少一条。

**与 flomo 的关系：** 只学习其产品哲学与交互范式，不复制品牌名、Logo、插画、文案或像素级视觉。参考边界见文末资料来源。

**目录**

1. [产品哲学：flomo 真正值得复刻的是什么](#1-产品哲学flomo-真正值得复刻的是什么)
2. [用户与典型场景](#2-用户与典型场景)
3. [信息架构与关键界面](#3-信息架构与关键界面)
4. [视觉与交互规范](#4-视觉与交互规范)
5. [技术架构](#5-技术架构)
6. [数据模型与同步协议](#6-数据模型与同步协议)
7. [安全、隐私与备份](#7-安全隐私与备份)
8. [性能与质量目标](#8-性能与质量目标)
9. [里程碑与成本](#9-里程碑与成本)
10. [已确认决策与下一步](#10-已确认决策与下一步)

---

## 1. 产品哲学：flomo 真正值得复刻的是什么

flomo 的公开设计理念里，有几句几乎可以直接当作本项目的宪法：拒绝做完美的产品；尽量少地设计；尽量少的颜色和个性；尽量少的有 ego，「做好一个安静的容器」[1]。它的源起也明确说，大多数工具在解决「如何写文档、如何整理知识」，但真正缺的是「更多记录与更多有效思考」[2]。

把这些翻译成可执行的设计约束：

| 设计法则 | flomo 的启发 | note 的具体做法 |
|---|---|---|
| 1. 输入先于整理 | 像聊天窗口一样记录，不思考标题和排版，控制单条长度以降低压力[2][3] | 打开即输入；无标题、无分类必填；`Enter` 换行、`⌘ + Enter` 发送；草稿自动保存；发送后焦点留在输入框 |
| 2. 一张卡片只放一个想法 | 拒绝 Markdown、LaTeX、图文混排、自定义标题等排版功能，保持朴素[3] | 纯文本 + 文内 `#标签` + 文末图片条；不渲染 Markdown；2000 字软提示、10000 字硬上限 |
| 3. 结构从标签里长出来 | 不做文件夹，用 `#标签` 和层级标签形成可生长的结构[2] | 输入 `#` 即补全；`#父/子` 最多 4 层；标签可重命名、合并（本质是本地批量改写正文，先预览、可续传）；支持无标签筛选 |
| 4. 记录的价值在回顾 | 每日回顾、随机漫步、热力图；量化反馈但不做分享和签到激励[2] | 每日回顾（确定性算法，无 AI）、随机漫步（循迹 + 随缘双步法，本机向导，无云模型）、热力图与统计；不展示「连续中断」的惩罚 |
| 5. 做安静的容器 | 尽量少的颜色、个性、奇怪排版，尊重使用者[1] | 默认纸白/墨色，仅一个强调色；无红点、无运营弹窗、无营销位；空状态只给一句轻提示 |
| 6. 数据属于自己 | 多端同步、API、导出；不做 All-in-one[2] | 本地优先；一键导出 Markdown + JSON + 图片；Import 仅用于迁移自己的旧卡片，不做剪藏 |

### 1.1 明确不做的事

| 不做 | 原因 |
|---|---|
| 标题、封面、文件夹/笔记本树 | 制造「必须先想好放哪」的摩擦，与卡片笔记相反 |
| Markdown、LaTeX、字号/颜色、正文内嵌图 | 排版会变成拖延的借口；flomo 同样明确不做[3] |
| 双向链接、关系图谱、块引用 | 个人卡片以「想法」为单位，不做 Roam 式网络；用标签 + 搜索足够 |
| 待办、日历、提醒事项 | 这是任务管理，不是思考容器 |
| 协作、分享、评论、社区 | 只给自己看，才敢写真实想法 |
| 云端 AI 摘要、语义搜索、AI 标签、对话 | 明确排除：不调任何云模型，不把卡片内容发给第三方 |
| 本地智能（受限允许，2026-12-22 修订）：本机的「卡片联想」「漫步循迹」「沿途一问本机提示」 | 全部在本机即时计算，不下载模型、不联网、不上传；循迹与沿途一问复用卡片联想的本机向量与 `RELATED_MIN_SCORE`；沿途一问本版只给确定性本机提示，仅为后续可选大模型批注预留接缝（默认关闭，接入前零网络请求）；设置里可一键关闭，关闭后行为与不做无异。边界见 `docs/adr/0015-local-related-notes.md`、`docs/adr/0027-walk-serendipity-and-guide-seam.md` |
| 网页剪藏、批量收藏、导入外部文章 | 收藏不等于理解；只保留「迁移自己已有卡片」的导入器 |
| 签到、徽章、排行榜、连续天数惩罚 | 用外部奖励扭曲记录动机；只做温和的积累可视化 |

### 1.2 自用产品的验收问题

不设增长指标，只问三个问题：

- **3 秒内能不能记下？** 从按快捷键到光标进入输入框，热身状态下目标 < 200ms；从发送到卡片出现 < 50ms。
- **一个月后愿不愿意回看？** 每日回顾默认 5 张，读完不超过 3 分钟；换一批不重复刷屏。
- **换设备会不会丢？** 离线改、删、加图后联网，两台设备最终一致；任何冲突都能找回双方内容。
- **没连云端还能不能用？** 桌面端不配置 Worker 也能记录、编辑、搜索、导出；连接云端只是打开同步。

---

## 2. 用户与典型场景

**一个实例只有一位主人。** 每个人用自己的 Cloudflare 账号部署一份 note，数据只存在自己的 Cloudflare 账号（D1 + R2）与自己的设备上。设备通常是 MacBook Air + 浏览器（本机或另一台电脑）+ 手机浏览器应急访问；同一实例同一时间只有一个 owner 账号。

**多用户怎么用？** 其他人使用时，各自登录自己的 Cloudflare 账号部署一份（Bring Your Own Cloudflare，BYOC），不共用数据库、不共用配额，项目维护者不接触任何用户数据。产品不提供「一个站点注册多个账号」的共享多租户服务；若未来要做，属于另一套账号、配额与隔离设计，不在本方案范围。

| 场景 | 用户动作 | 设计回应 | 成功信号 |
|---|---|---|---|
| 读书/看文章时有想法 | 按 `⌘ ⇧ Space` 呼出快捷记录，写两句，`⌘ Enter` 关闭 | 菜单栏常驻 + 无边框小窗；保留草稿；发送后短暂显示「已记下」再收起 | 全程不打开主窗口，不打断阅读 |
| 在另一台电脑上 | 打开 Web 版，登录 | 自动增量同步；新设备显示首次同步进度，不阻塞阅读已同步部分 | 登录后 10 秒内看到最近卡片 |
| 晚上想翻旧账 | 点「每日回顾」 | 每天固定 5 张 7 天前的旧卡片；可「换一批」；可按标签限定范围 | 3 分钟内看完，不焦虑 |
| 只记得一个词 | `⌘ K` 搜索，或点标签 | 本地全文 + 标签 + 日期筛选；中文 1–2 字也能搜到 | 输入后 100ms 内出结果 |
| 没网 | 照常记录、编辑、打标签、加图 | 全部写本地；顶栏只显示「离线 · 2 条待同步」，不弹错 | 联网后自动补齐，无需手动处理 |
| 还没部署云端，或不想同步 | 直接打开桌面端开始记 | 首启进入本地模式；全部本地功能可用；随时可在设置里连接服务器并合并同步 | 没有 Cloudflare 账号也能用 |
| 两台设备改了同一张卡片 | 例如 Mac 离线改了一半，Web 又改了 | 能自动三方合并就合并（正文按 diff3、附件按集合）；合不干净就保留冲突副本并轻提示 | 两张内容都在，用户可自行合并/删除 |

---

## 3. 信息架构与关键界面

### 3.1 路由

| 路由 | 页面 | 说明 |
|---|---|---|
| `/` | 全部卡片 | 主时间线；顶部输入框；置顶区；按天分组 |
| `/review` | 每日回顾 | 当天旧卡片组；换一批；进入标签范围设置 |
| `/random` | 随机漫步 | 循迹（沿相关度与线索走）/ 随缘（均匀随机）双步法，可限定标签；沿途一问；收步小结 |
| `/tags`、`/tags/:path` | 标签列表 / 标签详情 | 树形展示与计数；详情即筛选后的时间线 |
| `/stats` | 统计 | 热力图、累计数字、月度趋势、标签分布 |
| `/search?q=` | 搜索 | 也可用 `⌘ K` 浮层；支持筛选语法 |
| `/trash` | 回收站 | 30 天内可恢复；永久删除需确认 |
| `/settings` | 设置 | 外观、快捷键、同步与设备、回顾偏好、导入导出 |
| `/note/:id` | 卡片定位 | 深链打开并高亮单张卡片（供通知/书签用） |
| `/login`、`/setup` | 登录 / 首次初始化 | 单账号；首次需 `SETUP_TOKEN`，之后关闭注册 |

### 3.2 桌面主界面布局

- 左侧栏 `240px`（可折叠）：品牌名 + 搜索入口；三项统计（卡片数、字数、记录天数）与迷你热力图；主导航（全部、每日回顾、随机漫步、统计）；标签列表（最近使用优先，可展开层级）。
- 主区域：内容最大宽度 `760px` 居中；顶部输入框；下方时间线。窄屏（< 960px）侧栏收为抽屉。
- 右侧不放任何面板：没有「大纲」「属性」「推荐」。留白本身就是功能。

```text
┌─ 侧栏 240px ─────────┬──────────── 主区域 max 760px，居中 ────────────┐
│ note           ⌘K   │  此刻在想什么？                                 │
│                      │  ───────────────────────────────────────────   │
│ 128 条  7.6 万字  61天│  # 标签            [图片]                 [→]  │
│ ░░▒▒░▒░░▒▒▒░░░       │                                                 │
│                      │  今天                                           │
│ ▸ 全部卡片           │  16:32  读书时看到的一句话……                    │
│ ▸ 每日回顾           │         #读书/认知                              │
│ ▸ 随机漫步           │  ───────────────────────────────────────────   │
│ ▸ 统计               │  昨天                                           │
│                      │  22:10  地铁上想到：……                          │
│ 标签                 │         #工作/产品                              │
│  # 读书        42    │                                                 │
│  # 工作/产品   18    │                                                 │
│  # 生活        31    │                                                 │
└──────────────────────┴─────────────────────────────────────────────────┘
```

### 3.3 输入框（最核心的组件）

**结构**：多行自动增高文本域（1–8 行，超出滚动）；底部工具条只有四项：`#` 标签、图片、字数（超过 800 字才出现）、发送按钮。没有格式工具栏、标题栏、分类选择器。

**规则**

- 占位文案轮换且不催促：「此刻在想什么？」「一句也值得记下。」「写给三个月后的自己。」
- `Enter` 换行，`⌘ Enter` 发送（非 macOS 键盘为 `Ctrl + Enter`）；输入法组合期间（`compositionstart` 到 `compositionend`）不触发发送与标签补全。
- 空白内容不发送；只有图片也可以发送。未连接云端/离线时同样可以发送。
- 发送即写入本地库并乐观插入时间线；清空输入框，焦点留在原处；不弹成功弹窗，只在快捷小窗里显示 600ms「已记下」。
- 草稿按入口分别保存（主输入框 / 快捷小窗），重启或崩溃后可恢复。
- 输入 `#` 且前一个字符是行首、空白或左括号时，弹出标签补全（最近使用 + 前缀匹配 + 「创建新标签」）；上下键选择，`Enter` 接受，`Esc` 关闭。不会自动贴标签。
- 粘贴图片或拖入图片直接进入附件条；最多 9 张；粘贴大段富文本只取纯文本，不保留样式。
- 字数：按**字素（grapheme）**计，emoji 与组合字符算 1；2000 字时显示轻提示「这张卡片有点长了，要不要拆成两张？」，不阻止发送；10000 字硬上限。

**标签解析规则**

- 起始：行首或空白、`(`、`（`、`，`、`。` 之后的 `#`；URL 片段（前面紧挨非空白字符）不算。
- 主体：字母、数字、组合标记、符号与不用于断句的标点（如 `%`、`·`、`：`、`.`）；遇到空白、括号、引号或句读标点（`，`、`。`、`；`、`！`、`？`、`、` 等）结束；末尾的 `/`、`-`、`.`、`:`、`：`、`·` 去掉；最多 4 层、32 字。
- `#` 后紧跟空白不算标签；重复标签在本地数据库中只记一次（`name_key` = NFKC + 小写），展示保留本机首次写法——不同设备各自的首见写法可能不同，属于可接受的显示差异，不为此增加服务端状态。
- 展示时标签为强调色文字，不套胶囊底色；点击即进入标签页。编辑时始终显示原始文本。

### 3.4 卡片（Memo）

**结构**：时间（`16:32`，悬停显示完整日期）→ 正文 → 标签（正文内高亮）→ 图片条（1 张最大 420px 宽；2–4 张两列；5–9 张三列）→ 悬停操作（置顶、编辑、删除、复制链接）。卡片之间用 `1px` 细线分隔，不用阴影盒子。

**规则**

- 按 `created_at`（生效时间，已被夹紧到不晚于服务器时间 + 5 分钟，见 §6.4）倒序；按本地日期分组（今天 / 昨天 / 12月17日 周三）；滚动时日期吸顶，但样式极轻。
- 悬停操作在触屏与键盘聚焦态改为卡片右上角常驻「…」菜单（长按也可唤出），保证置顶、编辑、删除、复制链接在触屏可达。
- 编辑不改变卡片在时间线中的位置：`created_at` 不变，只更新 `updated_at`；不显示「已编辑」以保持干净。
- 双击进入行内编辑；`⌘ Enter` 保存，`Esc` 取消并恢复原文；保存后才产生新版本。
- 置顶卡片集中在顶部「置顶」区，不同时出现在普通时间线，避免重复。
- 删除 → 进入回收站，底部出现 6 秒「已移到回收站 · 撤销」；回收站 30 天后物理删除（附件一并清理）。
- 长卡片超过 12 行折叠，底部「展开」；展开状态不持久化。
- 链接自动识别为可点击，仅允许 `http/https`，新窗口打开并带 `rel="noopener noreferrer"`。
- 图片仅作「当时拍下/截下的东西」，不插入正文、不排版、不加说明框；点开灯箱可左右切换。

### 3.5 搜索

`⌘ K` 打开浮层，输入即搜（120ms 防抖），本地优先，不请求服务器。支持自然语法：

| 输入 | 含义 |
|---|---|
| `睡眠` | 全文包含「睡眠」 |
| `#读书/认知` | 限定标签（含该标签本身，不含子标签；输入 `#读书/*` 含子标签） |
| `has:image` | 仅有图片的卡片 |
| `after:2026-01-01`、`before:2026-12-31` | 创建日期范围 |
| `is:pinned` | 置顶卡片 |

- 多个条件空格分隔，按 AND 组合；`-词` 排除（P1）。
- 结果按相关度（BM25）+ 时间倒序；正文命中片段高亮；顶部将语法解析为可移除的筛选 chip。
- 搜不到时给一句：「没有找到。试试更短的关键词，或只搜一个标签。」
- 最近搜索只存本地，可一键清除。

中文搜索方案见 §5.8。关键点：**搜索只发生在本地**，服务端不建索引。`search_text` 由确定性的 CJK 二元组（bigram）+ 非 CJK 词组成，写入本地 FTS5；查询转成同样的 bigram 做 AND 召回，再对候选做精确子串后过滤与高亮；单字查询直接走 `LIKE` 子串扫描。个人数据量（1–5 万张卡片）下足够快，且「FTS 有结果就永远不漏」——结果与暴力子串匹配严格一致。

### 3.6 每日回顾（无 AI）

- 默认每天 5 张；范围默认「全部」，可限定某个标签；卡片需创建于 7 天前，且未删除。
- **确定性选卡**：对每张候选卡片计算 `hash(noteId + ":" + userId + ":" + 本地日期)`（64 位整数），取哈希最小的 N 张。同一天、同一批数据下，各设备得到的回顾组一致；当天新写的卡片不进入池子，所以结果稳定。
- 「换一批」：本地盐值 +1 后按同一算法重选，仅影响本机当天；不写回服务器。若候选不足 N 张，就展示现有的。
- 页面：标题「今天的回顾」+ 日期 + 卡片列表；每张卡片可点击定位到原时间线；底部「换一批」与「范围设置」。没有点赞、连续天数、分享。
- 提醒：设置一个本地时间；应用运行时到点发系统通知；未运行时在下次启动后以一条轻提示出现。Web 端仅在页面打开时提醒。不做服务端推送（避免引入邮件/微信/推送服务）。
- 不做「相关笔记」「主题聚合」等任何 AI 或伪 AI 功能。

### 3.7 随机漫步

旧地重游有两种步法：**随缘**沿用旧版——单张旧卡居中、均匀随机、不做热门加权，本地维护最近 20 条避免短期重复；**循迹**从一张有相关邻居的卡起步，每步列出至多 3 张未走过的相关候补（摘录 + 共享标签 / 共同短语 + 相关度百分比，复用卡片联想的本机向量与 0.12 阈值），走过后在足迹里记下来源与分数；同一条边不重复走，走到头提示死路，可「随缘再走一条」「退回上一步」或「收步」。封面选步法（默认循迹）并显示可漫步张数与最早一张天数，范围可限定标签；足迹（桌面左轨 / 移动端横条）可点按回看，会话内刷新续走（`sessionStorage`）。「沿途一问」给出与当前卡相关的轻提问或批注：本版为本机确定性提示（徽标「本机提示」、可换一句、设置里可关），并预留大模型批注的可选接缝（默认关闭，本版零网络请求）。收步小结给出步数、最远天数、途经标签（可进标签页）与走过列表（可从该步继续），可「再走一程」。详见 `docs/adr/0027-walk-serendipity-and-guide-seam.md`。

### 3.8 统计

- 顶部三个数字：卡片总数、总字数（去空白后的字符数）、记录天数（至少写过一张卡片的自然日数，不强调连续）。
- 热力图：最近 365 天，按本地日期聚合；5 档：0、1–2、3–4、5–7、8+ 张；颜色为强调色不同透明度。
- 月度趋势：最近 12 个月柱状图；标签分布：前 8 个标签的卡片数与占比条；点击跳转对应标签页。
- 不展示「你已超过 87% 的用户」这类比较数据。

### 3.9 快捷记录（macOS 专属）

- 菜单栏图标 + 全局快捷键 `⌘ ⇧ Space` 呼出/收起无边框小窗（约 420 × 260），位于鼠标所在屏幕的右上角；失焦自动隐藏但保留草稿。
- 小窗内是同款输入框的紧凑版：文本域、标签、图片、发送。`⌘ Enter` 发送并收起，`Esc` 收起。
- 发送后主窗口若打开，通过本地事件总线立即刷新；无需等待同步。
- URL Scheme：`note://capture?text=...`，打开小窗并预填文本；供 Shortcuts / Alfred / Raycast 一类工具调用（P1 可加个人 API Token）。

### 3.10 设置

- **外观**：浅色 / 深色 / 跟随系统。
- **快捷键**：显示与修改全局快捷键（冲突检测）。
- **同步与设备**：当前同步状态、最近同步时间、设备列表（名称、平台、最后同步、撤销会话）、「立即同步」。
- **回顾**：范围标签、每日数量（3/5/7）、提醒时间、最短卡片年龄（3/7/30 天）。
- **数据**：导出全部（ZIP，离线可用）；导入 note 备份；导入 flomo HTML 导出包（已确认放 P1）；清空本地缓存（不删除云端，需重新拉取）；**标签重命名 / 合并**——在本地预览受影响的卡片，确认后作为普通编辑分批改写并推送，可中断续传。flomo 导入在本地解析、先预览后写入，再按同步批量上限（默认 3 张/批，§6.3）分批推送。
- **备份**：显示「上次云端逻辑备份」时间与状态；逻辑备份**由在线客户端在本地打包后分片上传到 R2**（§7），距上次 ≥ 7 天时静默触发一次并在设置页给出一条提醒；也可手动「立即备份到云端」。
- **账号**：修改密码、退出登录、删除云端数据（二次确认，输入 `DELETE`，对应 `DELETE /api/v1/account`）。
- **服务器**：仅桌面端显示。未配置时显示「本地模式 · 数据只在这台电脑上」与「连接服务器」；已配置时显示当前 Worker 地址、「测试连接」「立即同步」「断开（回到本地模式，不删数据）」。**本地库文件按 `hash(workerOrigin)` 分库**，切换服务器即切换本地库，原库保留不动，不存在两份云端数据混进同一个库的问题。Web 端与自己的 Worker 同源，不显示此项。

### 3.11 状态与文案

| 状态 | 表现 |
|---|---|
| 离线 | 顶栏一个细小的「离线 · 2 条待同步」文本，不弹窗、不打断输入 |
| 本地模式（未连接云端） | 顶栏一个细小的「仅本机」文本；设置里可「连接服务器」，不主动催促 |
| 同步中 | 图标轻微旋转；不显示百分比（首次同步除外） |
| 首次同步 | 主区域显示进度「正在同步 1,240 / 5,400」，已同步的卡片可立即浏览 |
| 首次使用 | 「这里还很安静。写下第一张卡片，它会留在这里。」输入框聚焦 |
| 搜索为空 | 「没有找到。试试更短的关键词，或只搜一个标签。」 |
| 回顾无候选 | 「还没有足够旧的卡片。过几天再来看看。」 |
| 同步冲突 | 卡片顶部一行轻提示：「另一台设备也修改过这张卡片。保留了冲突副本，去查看。」 |
| 本地存储空间不足 | 「本地存储空间不足，新内容可能无法保存。先导出备份，或在设置里清理图片缓存。」附「导出」按钮（Web 端 OPFS 配额不足、桌面端磁盘满均走此状态） |
| 客户端协议过旧 | 「这台设备上的 note 版本太旧，无法继续同步。请升级后再试。」（服务端返回 426 时） |
| 云端备份过期 | 设置页一行：「上次云端备份是 12 天前。现在备份」——只在设置页出现，不打扰记录 |
| 错误 | 明确说人话 + 一个下一步按钮；不显示错误码堆栈（设置页可复制诊断信息） |

---

## 4. 视觉与交互规范

### 4.1 色彩

不是照搬 flomo 的绿色，而是围绕已确认的「暖金琥珀」自建一套「暖纸与琥珀」的色板：暖白纸面、深棕墨色、唯一强调色琥珀金。浅色模式的琥珀特意压深为棕金色，保证小字标签对比度达标；深色模式再提亮为蜂蜜琥珀，避免刺眼。

| Token | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `--bg` | `#FAF8F3` | `#141210` | 应用背景（暖纸） |
| `--surface` | `#FFFFFF` | `#1D1A16` | 输入框、浮层、弹窗 |
| `--ink` | `#241F19` | `#EEE9DF` | 正文主色（深棕墨） |
| `--ink-muted` | `#756D61` | `#A59B8B` | 时间、说明文字 |
| `--line` | `#E8E1D5` | `#2E2922` | 仅用于装饰性分隔线（对比度约 1.2:1，**不用于控件边界**） |
| `--line-strong` | `#8E8372` | `#786D5E` | 输入框、按钮、复选框等控件边界（≥ 3:1：浅色对 `--bg` 约 3.5:1、对 `--surface` 约 3.7:1；深色对 `--bg` 约 3.7:1、对 `--surface` 约 3.4:1） |
| `--accent` | `#9C5E12` | `#E6B566` | 标签、主按钮、热力图（暖金琥珀） |
| `--accent-hover` | `#7E4A0C` | `#F0C680` | 主按钮悬停 |
| `--accent-soft` | `#F4E6D0` | `#33271A` | 选中态、标签悬停底色 |
| `--highlight` | `#F3D9AE` | `#5A431F` | 搜索命中、少量高亮 |
| `--danger` | `#B24A35` | `#E28B78` | 仅用于永久删除，不做提醒红点 |

- 浅色 `#9C5E12` 对 `#FAF8F3` 的对比度约 4.9:1（对 `#FFFFFF` 约 5.2:1），可用于正文标签与按钮文字；深色 `#E6B566` 对 `#141210` 约 9.9:1；`--ink-muted` 浅色约 4.8:1、深色约 6.8:1。强调色只出现在：发送按钮、标签文字、当前导航项、热力图、焦点环；不大面积铺色。
- 控件边界（输入框四边、按钮描边）统一用 `--line-strong`，不要用 `--line`；WCAG 1.4.11 对非文本 UI 组件要求 ≥ 3:1，`--line` 只配做分隔线。
- 不使用渐变、玻璃拟态、彩色卡片背景；图片本身提供色彩即可。琥珀色是「一枚印章」的用量，不是主题背景。

### 4.2 字体与排版

- UI 与正文：`"PingFang SC", "Noto Sans SC", "Source Han Sans SC", system-ui, sans-serif`；数字与日期用 `font-variant-numeric: tabular-nums`。
- 正文 `16px / 1.8`；卡片正文最宽 `680px`；小字时间 `12px / 1.4`，说明 `13px`；输入框 `17px / 1.75`；页面标题 `20px / 600`。
- 字重只用 400 / 500 / 600；正文不加粗整段，不用斜体做装饰，不下划线（链接除外）。
- 段落间距 `12px`；同一张卡片内多个段落保留空行；连续空格不折叠成排版布局。

### 4.3 空间、形状、层级

- 4px 网格；常用间距 8 / 12 / 16 / 24 / 32 / 48。
- 圆角：输入框 14px、缩略图 8px、弹窗 16px、按钮 10px；标签不加底色所以无圆角。
- 阴影只给浮层、弹窗、快捷小窗：`0 8px 28px rgba(20, 24, 21, 0.10)`；浅色界面几乎没有阴影。
- 层级用留白与字重，不靠边框套边框。时间线是可滚动的连续纸张，不是一叠卡片盒子。

### 4.4 动效

- 时长 120–180ms，`ease-out`；只为「因果」服务：新卡片淡入并落位、发送按钮按下、弹层出现、提示条滑入。
- 不做彩带、不做跳跃数字、不做骨架屏闪烁；加载超过 300ms 才显示静态占位。
- 尊重 `prefers-reduced-motion`，全部动效降为瞬时切换。

### 4.5 键盘与可访问性

| 快捷键（macOS / Web） | 动作 |
|---|---|
| `⌘ ⇧ Space` | 全局呼出快捷记录（macOS） |
| `⌘ N` | 新建卡片（聚焦输入框） |
| `⌘ /` | 在列表页聚焦主输入框 |
| `Enter` / `⌘ Enter` | 输入框内换行 / 发送；编辑态保存 |
| `⌘ K` | 搜索 |
| `⌘ \` | 折叠/展开侧栏 |
| `⌘ ,` | 设置 |
| `Esc` | 关闭弹层/取消编辑/收起快捷窗 |

- 所有可交互元素有可见焦点环（`2px` 强调色外扩 `2px`）；对比度正文 ≥ 7:1，次要文字 ≥ 4.5:1，控件边界 ≥ 3:1（见 §4.1 `--line-strong`）。
- 时间线使用语义化列表；新卡片插入通过 `aria-live="polite"` 告知读屏「已记录」。
- 触屏 Web：点击区域 ≥ 44px；底部悬浮「＋」打开底部抽屉输入，侧栏为抽屉；卡片操作不依赖 hover（见 §3.4）。
- 桌面快捷小窗在 `aria` 上是一个 role="dialog" 的独立窗口，打开后焦点自动进入文本域，`Esc` 收起后焦点回到原来的应用。

---

## 5. 技术架构

### 5.1 原则

1. **本地数据库是 UI 的唯一数据源。** 界面永远读本地，不直接读服务器；同步引擎在后台搬运。
2. **一套领域模型，两份 SQL 方言。** 服务端 D1 只保留最小同步状态表；本地表是它的超集（多出本地同步列、FTS、标签关系、草稿、附件 outbox 等）。`LocalDb` 的 Rust（Tauri）与 TypeScript（Web/WASM）两个实现共用同一份**契约测试套件**，任何查询语义不一致都会在 CI 暴露。标签、`search_text`、FTS 都只在本地生成，服务端没有它们的副本。
3. **服务端只做三件事：** 鉴权、同步中继与冲突裁决、图片对象存储（R2 桶同时承接备份分片）。实时通知（P1 可选）不参与正确性。
4. **客户端能做的，不放在服务端做。** 免费版 Worker 每次调用只有 10ms CPU，而且 **D1 的查询执行与结果序列化都计入这 10ms**（见 §5.7）。搜索、标签解析与重命名、备份打包、过期清理的编排，全部放在本地 CPU 上完成；Worker 只做「鉴权 + 一次校验 + 一次原子 D1 batch + 一次 R2 转存」。
5. **能不用分布式系统就不用。** 单用户、卡片粒度、不需要 CRDT；冲突用「三方合并 + 保留副本」解决。P0 不引入 Durable Objects 与 Cron。

### 5.2 总体拓扑

```text
┌────────────── Tauri macOS ──────────────┐      ┌──────────── Web ─────────────┐
│ React UI  ←  TS core（标签/搜索/回顾/合并）│      │ React UI ← TS core           │
│        ↕ LocalDb 接口（invoke）          │      │        ↕ LocalDb 接口（RPC）  │
│ Rust：rusqlite 单写者 + 附件/outbox 文件 + Keychain │ │ Web Worker：sqlite-wasm + OPFS(sahpool)
│        本地库：按 hash(workerOrigin) 分目录 │      │        附件缓存（OPFS）       │
└──────────────────┬──────────────────────┘      └──────────────┬───────────────┘
                   │   HTTPS：/api/v1/sync/*、/api/v1/files/*   │
                   │   （P1 可选：/api/v1/realtime WebSocket）    │
                   └──────────────────────┬──────────────────────┘
                                          ▼
                         Cloudflare Worker（Hono + 静态资源）
                              只有三件事：鉴权 / 同步裁决 / 对象转存
                         ┌────────────────┼────────────────┐
                         ▼                ▼                ▼
                        D1               R2         静态资源（同源托管 Web）
             account · sessions ·   images / thumbs /
             devices · notes ·       backups（客户端
             note_revisions ·       分片上传）
             changes · mutation_
             results · attachments
             （无 FTS、无标签表）

   P1 可选增强（虚线，不参与正确性）：Durable Object「UserCoordinator」——WebSocket 游标提示，
   只把「最差 30s」压到「通常 < 1.5s」；没有它，15 秒可见时轮询 + 事件触发同步也能收敛。
   P0 没有 Cron、没有 Alarm、没有周期 Worker。
```

### 5.3 技术选型（版本为 2026-12-19 npm registry 快照，以 M0 当天 lockfile 为准）

| 层 | 选择 | 理由 |
|---|---|---|
| 运行时 / 工程 | Node 26 LTS（最低 24 LTS）、pnpm 12.30.x、Turborepo 2.11.x | Wrangler 4.176、Kysely 0.29、React Router 8 均要求 Node ≥ 22；Node 26 为当前 Active LTS |
| 桌面壳 | Tauri 2.13.x（Rust stable，MSRV 1.90）+ `@tauri-apps/api` 2.13.0 | 体积小、内存低；需要 SQLite、全局快捷键、托盘、Keychain 等系统能力 |
| 前端 | React 19.3.1 + TypeScript 7.1.x + Vite 8.4.x（Rolldown）+ Tailwind CSS 4.3.5 | React 19.3 的 View Transitions 已稳定，可用于卡片落位（需尊重 reduced-motion）；TypeScript 7 原生编译器提速明显；Vite 8 用 Rolldown 统一开发与生产打包；Tailwind 4.3 用 CSS-first 变量定义 §4 token |
| 路由 / 状态 | React Router 8.5.x + Zustand 5.1.x + 自定义 `useLiveQuery` | 数据以本地库为准，不把服务器当 Query Cache；本地事务提交后通知订阅者刷新 |
| 本地 SQL | Kysely 0.29.10 + 原生 SQL（迁移为手写 `.sql`）；`@sqlite.org/sqlite-wasm` 3.55.0-build1（`opfs-sahpool`）；Rust `rusqlite`（bundled，启用 FTS5，版本随 Cargo.lock 锁定） | 同一查询构建器接 Tauri 连接与 WASM 驱动；FTS5 用原生 SQL 更直接；Kysely 在 Worker 侧接 D1 方言或薄封装 |
| 校验 | Zod 4.6.x（≥ 4.5，内存占用更低） | shared schema 同时给 Worker 与客户端；注意 payload 校验本身也耗 CPU，默认小批量 |
| API / 云 | Hono 5.0.3 + Wrangler 4.176.x + Workers Static Assets + D1 + R2（**P0 不依赖 DO / Cron**；P1 可选 DO SQLite 后端） | Hono 5 轻量、Web Standard；全部组件均可运行在 Cloudflare 免费计划 |
| 测试 | Vitest 5.1.2 + `@cloudflare/vitest-plugin` 1.13.0 + Playwright 1.66.x + Rust 单测 | Worker 内集成测试使用官方插件；同步冲突、导入导出、LocalDb 双实现契约必须自动化 |
| 工程 | pnpm workspace + Turborepo + GitHub Actions | 单仓库多包；CI 跑类型检查、单测、契约测试、Web 构建、Worker 部署预检 |

**版本策略：** 设计稿不承诺补丁号——审查当日 v2.0 写的 6 个补丁号（TypeScript 7.0.2、Vite 8.4.2、Kysely 0.29.9、Playwright 1.65.0、pnpm 12.29.0、Turborepo 2.11.14）已经落后于 npm `latest`。做法改为：M0 当天用 `pnpm up --latest` 生成一份初始 lockfile 并提交，之后 `package.json` 精确锁定 + Renovate 每周分组升级补丁与次版本；大版本升级必须通过 §6.7 同步回归、免费层 CPU 冒烟与 Web/macOS 双端构建。TypeScript 7 是原生 Go 编译器[14]，若个别生态插件在 M0 出现兼容问题，可暂时回退到 6.x，业务代码不需要改。**依赖只减不增**：每新增一个运行时依赖（尤其是会进 Worker bundle 或前端首屏的），要在 PR 里说明它值多少 KB 和多少 CPU。

### 5.4 单仓库结构

```text
note/
├─ AGENTS.md                   # 根：命令、红线、导航（≤ 150 行）；每包另有 AGENTS.md
├─ README.md  CONTRIBUTING.md  SECURITY.md  CHANGELOG.md  LICENSE
├─ docs/
│  ├─ README.md                # 文档索引（Agent 唯一入口）
│  ├─ design/                  # 方案 v3.0、审查意见、Agent 协作架构
│  ├─ product/invariants.md    # 体验不变量 + 状态文案表（§3.11）
│  ├─ adr/NNNN-*.md            # 架构决策记录（先写 ADR 再改协议/数据模型）
│  ├─ tasks/M0-01-*.md ...     # 任务卡：一卡一会话、一个可验收增量
│  ├─ runbooks/                # selfhost、backup-restore、recovery:owner
│  └─ metrics/agent-log.md     # 每任务 token / 首轮通过率 / 返工 / 逃逸缺陷
├─ apps/
│  ├─ desktop/                 # Tauri 2 壳 + React 入口
│  │  ├─ src/                  # 前端入口，复用 packages/ui
│  │  └─ src-tauri/            # Rust: db actor、attachments、keychain、tray、shortcut
│  ├─ web/                     # React SPA + sqlite-wasm worker
│  └─ worker/                  # Hono API + D1 迁移 + 静态资源（P1 才加 DO 类）
├─ packages/
│  ├─ core/                    # 纯函数：标签解析、CJK bigram 索引/查询、时钟夹紧、每日回顾、diff3、附件集合合并、日期
│  ├─ db/                      # schema/server/*.sql（最小同步状态）与 schema/local/*.sql（超集）、迁移、本地仓库、Kysely 类型
│  ├─ sync/                    # 纯 TS 同步引擎：本地状态机、push/pull、冲突应用、退避（不依赖 DOM/Worker，可单测）
│  └─ ui/                      # tokens.ts（颜色/字阶单一来源）、copy.ts（文案单一来源）、组件、图标封装
├─ tests/
│  ├─ fixtures/                # 多设备同步场景、flomo 导出样例（脱敏）
│  ├─ contract/                # LocalDb（Rust / WASM）共用契约测试
│  ├─ e2e/                     # Playwright 关键路径
│  └─ ux/                      # 对比度、文案快照、状态截图、a11y、性能基准
├─ scripts/
│  ├─ selfhost/                # 一键部署/升级/体检：wrangler login、创建 D1/R2、迁移、部署、输出 URL
│  ├─ recovery/                # recovery:owner、backup:restore
│  └─ verify/                  # verify:ux / verify:budget：对比度、bundle、Worker 预算守卫
├─ .github/                    # CI、PR 模板（DoD）、Issue 模板
├─ wrangler.toml               # 模板，不含任何账号资源 ID
└─ wrangler.selfhost.toml      # 由 selfhost 生成，.gitignore
```

**Agent 协作开发约定（摘要，完整版见《Agent 协作开发与可持续迭代架构》（`docs/architecture/agent-iteration.md`））：** 项目由单人 + 编码 Agent 长期迭代并向开源开放，仓库本身是 Agent 的上下文接口——根/包 `AGENTS.md` 只放命令、红线、导航；每项工作是一张 `docs/tasks/` 任务卡（目标、非目标、可测验收）；一条 `pnpm verify` 聚合类型检查、单测、LocalDb 契约、§6.7 同步矩阵、Worker 免费层边界、UX 守卫（对比度、文案、状态截图、键盘/触屏）与预算；约定「先写失败测试再实现、一卡一会话、一卡一提交、单文件 ≤ 400 行、新决策先写 ADR、UI 不等网络、颜色与文案只从 `tokens.ts`/`copy.ts` 取」。M0 落地并验收这套基建，见 §9.1。

### 5.5 macOS（Tauri）实现要点

- **SQLite 由 Rust 单写者持有**：`rusqlite`（bundled，启用 FTS5）放在一个 actor 中；JS 只通过 `db_query` / `db_exec` / `db_batch`（后两者支持事务）调用。避免 `tauri-plugin-sql` 连接池下跨调用事务语义不清的问题。WAL 模式、`foreign_keys=ON`、`busy_timeout=5000`。
- **数据库位置**：`~/Library/Application Support/<bundle-id>/db/<hash(workerOrigin)>/note.db`；**本地模式**用 `origin = "local"` 这一份库，连接某个 Worker 后切到对应的库，断开时切回 `local`，彼此不混数据、不删数据。迁移按 `PRAGMA user_version` 顺序执行，启动时先备份一份 `.bak` 再升级；`.bak` 保留最近 3 份。
- **附件**：`attachments/orig/<id>`、`attachments/thumb/<id>.webp`、`attachments/outbox/<id>`；上传成功后把 outbox 移入 orig。Rust 用 `image` crate 生成 480px 缩略图并剥离 EXIF；Web 用 `createImageBitmap` + `OffscreenCanvas`。
- **系统集成**：托盘左键切换快捷记录窗；`tauri-plugin-global-shortcut` 注册 `⌘ ⇧ Space`；无边框小窗 `decorations:false`、`alwaysOnTop:true`、失焦隐藏；`tauri-plugin-deep-link` 处理 `note://`。
- **服务器配置与本地模式**：桌面端首次启动**不要求填服务器**，直接进入 `local` 库的本地模式开始记录。设置 → 服务器 →「连接服务器」：填 Worker 地址（如 `https://note.xxx.workers.dev`）→「测试连接」（`GET /api/v1/health`）→ 登录或 `/setup` → 切到该 origin 的本地库并首次同步。地址存本地非敏感配置。Web 端与自己的 Worker 同源，无需填写。深链 `note://capture` 在本地模式下直接记入 `local` 库；已配置服务器时记入对应库。
- **桌面端如何调 Worker**：Tauri webview 的 origin（`tauri://localhost` / `http://tauri.localhost`）与 Worker 不同源。统一走 Rust 侧 HTTP 客户端（`tauri-plugin-http`）发请求并由 Rust 注入 `Authorization`，Token 不经过页面 JS 的 `fetch`；若改用浏览器 fetch，则 Worker 侧维护一份精确的 CORS 白名单（只放行 Tauri 的两个 origin 与本 Worker 同源 Web），预检允许 `Authorization`、`Content-Type`、`X-Content-SHA256`、`X-Note-Protocol`。
- **凭据**：会话 Token 存 macOS Keychain（Rust `security` 或 `keyring` crate），内存中只留当前 Token；Web 不接触 Token（HttpOnly Cookie）。
- **发布**：个人自用阶段只需本地 `pnpm tauri build` 产出 DMG，无需 Apple Developer 签名；系统提示「未验证开发者」时右键打开。开源仓库可提供 GitHub Releases 的未签名 DMG 与校验和。自动更新（签名 + updater）放 P2。

### 5.6 Web 实现要点

- **专用 Worker 持有 SQLite**：`@sqlite.org/sqlite-wasm` 3.55.0-build1 在 Web Worker 中运行，使用 OPFS 的 `opfs-sahpool` VFS（不要求 COOP/COEP 跨源隔离），数据库文件持久化在浏览器源私有文件系统[7]。
- **容量与配额（M0 必须验证）**：sahpool 是预分配容量模型，不是无限增长的普通文件。初始化时按 `navigator.storage.estimate()` 给定初始容量（如 256MB），并提供随数据增长调用 `addCapacity()` 的路径；启动与扩容前检查配额，捕获 `SQLITE_FULL` / `QuotaExceededError` 时进入「本地存储空间不足」状态（§3.11）并引导导出或清理图片缓存。M0 退出标准包含：**写满容量再扩容、配额不足提示、刷新后数据仍在** 三项实测。
- **多标签页**：用 Web Locks 选出唯一「主标签页」打开数据库；其他标签页通过 `BroadcastChannel` 把查询/事务 RPC 给主标签页。主标签页关闭后，等待锁的其他标签页接管并重新打开同一 sahpool（提示「正在接管本地数据」；sahpool 独占目录，接管必须先释放旧连接，M0 验证接管耗时与失败重试）。同步循环只在主标签页运行。
- **兼容性**：要求支持 OPFS 同步访问句柄的现代浏览器（Chrome/Edge 108+、Firefox 111+、Safari 17+）。不满足时（包括微信/QQ 等内置浏览器 webview）显示明确的升级提示，不静默降级成「在线文档」导致体验分裂。如果后续需要动态增长且不想要 sahpool 的容量管理，可评估同源开启 `COOP: same-origin` + `COEP: require-corp` 后换用 `opfs` VFS——本产品无第三方嵌入，这个代价可控，但 P0 不走这条路。
- **静态资源**：与 Worker 同源部署（Workers Static Assets），`/api/*` 走 Worker，其余走 SPA fallback；同源避免 CORS 与第三方 Cookie 问题；CSP 允许 `worker-src 'self'` 与 `wasm-unsafe-eval`。
- **移动浏览器**：同一套响应式界面可用；首次加载后请求 `navigator.storage.persist()`。iOS 浏览器存储可能被系统回收，所以 P0 不承诺手机离线可靠；P1 再评估 PWA 安装与提示。
- **加载策略**：先渲染应用壳与登录/缓存界面，再懒加载 sqlite-wasm（约 1MB 级）并初始化；冷启动目标 < 2s（宽带）。

### 5.7 Cloudflare 资源（P0 全部免费计划）与 API

| 资源 | 绑定/名称 | 用途 | 免费额度与关键限制 |
|---|---|---|---|
| Worker | `note-api` | API + 静态 Web（P1 可选 WebSocket 入口） | 100,000 请求/天、**10ms CPU/请求**、128MB 内存、50 子请求/请求；静态资源请求免费且不限量（Free：每版本 20,000 文件、单文件 25MiB）[11][13] |
| D1 | `note-db` | 最小同步状态库：account、sessions、devices、notes、note_revisions、changes（只存索引）、mutation_results、attachments、settings、blobs、setup_state、pair_tokens | 单库 500MB、每日 500 万行读 / 10 万行写、账号 5GB、7 天 Time Travel；每次调用 50 个查询（**`batch()` 整体算 1 个**）、每条查询 100 个绑定参数、单 SQL 100KB、单行 2MB、单次结果 50MB、每次调用最多 6 个并发 D1 连接；**查询执行与结果序列化计入 Worker CPU**[4][9] |
| R2 | `note-files` | `u/<hash>/a/<id>/orig`、`.../thumb.webp`、`backups/` | 10GB·月存储、100 万次 A 类、1000 万次 B 类、出站免费[10]；PUT 时交由其校验 `sha256` |
| Static Assets | 随 Worker | 同源托管 Web 构建产物 | 同上；`/api/*` 走 Worker，其余走 SPA fallback |
| Durable Objects（**P1 可选**） | `UserCoordinator` | 实时游标广播，不参与正确性 | 免费计划可用，必须 SQLite 后端（`new_sqlite_classes`）[12]；10 万请求/天、13,000 GB-s/天、存储 5GB 总量；与 Worker 同一套按调用 CPU 限制[20] |
| Cron Trigger | `*/10 * * * *`（`scheduled`） | 每 10 分钟执行一小步维护：物理清理回收站、裁剪 revision / changes、清理过期回执与配对链接、孤儿附件（ADR-0026） | Free 5 个/账号[11]；`/api/v1/maintenance/run` 仅保留作手动/本地测试 |

**API 一览**（全部挂在 `/api/v1/`；客户端每个请求带 `X-Note-Protocol: 3`，协议 < 3 返回 `426 Upgrade Required`，ADR-0023）

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/v1/health` | 免鉴权。返回 `{ name, protocol, minProtocol, needsSetup, version, runtime: 'worker+d1', region }`，供「测试连接」与设置页服务器卡片 |
| `GET` | `/api/v1/auth/params` | 返回 `{ needsSetup, email }`（不再下发盐/KDF，ADR-0025） |
| `POST` | `/api/v1/auth/setup` | 请求体 `{ setupToken?, email, password, device, channel }`。配置了 `SETUP_TOKEN` 时校验（常量时间）；未配置时开放给第一个访问者。服务端 PBKDF2 哈希后创建唯一账号；已有密码哈希时返回 409，`recovery:owner` 清空凭据后可重设 |
| `POST` | `/api/v1/auth/login` | 邮箱 + 密码 + `device{id,name,platform}`；服务端用 PBKDF2 校验。Web 写 `HttpOnly; Secure; SameSite=Lax` Cookie（不在响应体返回 Token）；桌面返回 Bearer Token；同时登记/更新 device 与 session |
| `POST` | `/api/v1/auth/logout` | 撤销当前会话 |
| `GET` | `/api/v1/me` | 当前账号与设备信息 |
| `POST` | `/api/v1/sync/push` | 提交本地变更；默认 **≤ 20 条 mutation**（上限 50，可由响应 `limits.push` 下调）；整批一个 `db.batch()` 原子提交，CAS 冲突整批回滚重读重裁 ≤ 2 次 |
| `GET` | `/api/v1/sync/pull?after=<seq>&limit=<n>` | 拉取 `seq > after` 的变更；`limit` 默认/上限 **50**；只存索引，页内按实体去重并 JOIN 当前 `notes`/`settings` 快照；响应 `{ changes, nextCursor, hasMore, minCursor, reset?, limits }`；`after < minCursor` 时返回 `reset: true` |
| `GET` | `/api/v1/sync/snapshot?after=<id>&limit=<n>` | 首次同步（cursor=0）或重置后的当前状态快照：按 id keyset 分页返回最新卡片（含墓碑）与 setting、`nextAfter`、`snapshotCursor` |
| `PUT` | `/api/v1/files/:attachmentId?kind=orig\|thumb` | 上传原图/缩略图到 R2；带 `X-Content-SHA256`，由 R2 校验；同 ID 同哈希 204，不同哈希 409；同时登记 `attachments` 行（`note_id` 为空，待 push 引用） |
| `GET` | `/api/v1/files/:attachmentId?kind=orig\|thumb` | 鉴权下载；`ETag` + `Cache-Control: private` |
| `GET` / `DELETE` | `/api/v1/devices`、`/api/v1/devices/:id` | 设备列表；撤销设备（连带撤销其会话） |
| `POST` | `/api/v1/pair/start` | 已登录；每设备每分钟 1 次；作废旧链接并生成一次性配对链接（默认 10 分钟、只存 SHA-256），返回 `{ ok, token, link, expiresAt }` |
| `POST` | `/api/v1/pair/claim` | 免登录；`{ token, device, channel }` 原子消费链接并创建会话；每 IP 20 次/分钟；失效统一提示「这个连接链接已失效或已被使用，请在原设备上重新生成。」 |
| `GET` | `/api/v1/usage` | 已登录；返回 `{ notes, deletedNotes, attachments, attachmentBytes, approxDbBytes, limitBytes, freeTierNote }` 供设置页「空间」展示 |
| `POST` | `/api/v1/account/password` | 请求体 `{ newPassword }`，服务端重新哈希并撤销其他会话 |
| `DELETE` | `/api/v1/account` | 请求体 `{ "confirm": "DELETE", "password": "..." }`，二次校验当前密码；清空 D1 全部表（含 `pair_tokens`）并列出/删除对应 R2 前缀 |
| `POST` | `/api/v1/maintenance/run` | 与 Cron 同一套 `handleMaintenance` 的一小步（物理清理墓碑、裁剪 revision/changes、清理过期回执与配对链接、孤儿附件）；仅作手动/本地测试 |
| `PUT` | `/api/v1/backups/:date/parts/:n` | 客户端生成的逻辑备份分片（`application/gzip`，≤ 4MB/片）写入 R2 `backups/`；只允许 `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` 与数字分片号 |
| `POST` | `/api/v1/backups/:date/complete` | 提交 manifest（分片数、每片校验和、卡片/字数/附件计数）；服务端写 `manifest.json` 并把更早的备份裁到最近 12 份 |
| `GET` / `DELETE` | `/api/v1/backups`、`/api/v1/backups/:date` | 列出 / 删除逻辑备份 |
| `POST` / `GET` | `/api/v1/realtime/ticket`、`/api/v1/realtime?ticket=...` | **P1 可选**：换取 60 秒票据并升级 WebSocket，转发到 `UserCoordinator`；同样校验 `Origin` 与会话 |

**鉴权（单账号、无邮件依赖、适配免费版 CPU）**

- 首次初始化：`/setup` 单页表单（邮箱 + 密码 ≥ 12 位 + 可选初始化口令 `SETUP_TOKEN`）。`pnpm selfhost` / 应用内一键部署会写入随机 `SETUP_TOKEN`；Deploy to Cloudflare 未设置机密时开放给第一个访问者（`UPDATE/INSERT` 条件防并发）。ADR-0024。
- **服务端 PBKDF2（ADR-0025）**：`password.ts` 用 WebCrypto `PBKDF2-SHA256` 100,000 次迭代、16 字节随机盐，存储格式 `pbkdf2-sha256$100000$<saltB64u>$<hashB64u>`。客户端只提交邮箱与密码，不再做 Argon2id 派生，已移除 `hash-wasm`。
- **CPU 实测记录**：本地 `wrangler dev`（workerd）20 次测量中位 6ms（5–7ms）；真实 Cloudflare 账号 `wrangler tail` 因本机出网受限未采集，升级部署时需复核（见 ADR-0025）。
- **安全边界要说清**：这是「服务端口令哈希 + TLS 传输」，不是 PAKE/OPAQUE。D1 泄露后攻击者只能离线爆破密码；强密码 + 限流降低风险。Passkey/WebAuthn 仍作为可选登录。
- 会话 Token 为 256 位随机数，D1 只存 SHA-256 哈希；90 天滚动过期。为避免每次请求都写 D1，`last_used_at` / 过期时间**每天最多顺延一次**。读写请求都校验设备与会话未被撤销、未过期。
- Web Cookie 为 `HttpOnly; Secure; SameSite=Lax; Path=/`；所有非 GET 请求以及票据端点校验 `Origin` 与本站同源（缺失或不符直接 403）。
- 忘记密码：不依赖邮件。运行 `pnpm recovery:owner`（用 Wrangler 调 D1）清空 `auth_key_hash/auth_salt/auth_kdf` 并撤销全部会话、配对链接与通行密钥，之后打开 `/setup` 重新设置邮箱与密码（配置了 `SETUP_TOKEN` 时需一并填写）。
- 登录限流：`/api/v1/auth/*` 按 IP 限流 + Worker 内失败退避；失败响应统一为「邮箱或密码不正确」；`SETUP_TOKEN` 比较用常量时间；旧版（协议 2 / 客户端派生 authKey）账号需 `recovery:owner` 后经 `/setup` 重设。
- 不引入 Cloudflare Access：个人自用无需额外身份层，也避免 Tauri 端登录流程复杂化。

### 5.8 全文搜索（只在本地；CJK bigram 索引）

- 搜索完全在本地数据库完成；**服务端没有索引、没有 `search_text`、没有搜索接口**——省掉 Worker CPU 与 D1 存储，也不存在 Worker / 浏览器 / Node 之间 ICU 版本不一致的问题。
- `search_text` 由 `packages/core` 的一个纯函数确定性生成，本地写入/更新卡片时重算（服务端不生成、不存储）：
  1. 归一化：NFKC + 转小写；
  2. 按字符类别切段：CJK 连续段（汉字、假名、谚文）生成**重叠二元组**（「睡眠障碍」→ `睡眠 眠障 障碍`，单字段保留单字）；非 CJK 连续段按非字母数字切词；
  3. 词与二元组以空格连接，写入 `search_text`。
- FTS5 表建在本地：`CREATE VIRTUAL TABLE notes_fts USING fts5(search_text, tokenize='unicode61 remove_diacritics 2')`，**rowid 取 `notes.rowid`**；更新与删除按 rowid 进行（不要写 `DELETE ... WHERE note_id=?`，那会退化为全表扫）。
- 查询：解析出自由词与筛选条件后，自由词做同样的归一化——CJK ≥ 2 字的词转成 bigram 序列，以 AND 组合成 `"二元组" AND "二元组"`；非 CJK 词用 `"词"*` 前缀查询；单字 CJK 词不交给 FTS。
- **精确后过滤**：FTS 召回的候选集一律再对 `normalized(content)` 做 `instr(...) > 0` 校验（单字词也在这一步加入比较），去掉 bigram AND 带来的极少数「二元组都在但不连续」的假阳性。这样**结果与暴力子串匹配严格一致**，不存在「FTS 有结果就漏」。
- 排序：多词查询用 `bm25()`，否则时间倒序；命中片段与高亮由 `packages/core` 在原始文本上按归一化后的匹配范围切出，不依赖 FTS 的 `snippet()`。
- 标签条件走本地 `note_tags`（由标签解析器维护）；`has:image`、`is:pinned`、`after:`/`before:` 走本地 `notes` 列与 `attachments_json`。
- 测试：属性测试——随机生成中英混排 / emoji / 标点文本与随机查询（1–6 字），断言「FTS + 后过滤」的结果集合与暴力 `instr` 扫描**完全一致**。
- FTS 表是派生数据：启动时若缺失或版本变化，可从本地 `notes` 全量重建；不进入备份，不参与同步。

### 5.9 图片与附件

- 允许 JPEG / PNG / WebP / GIF；每条卡片最多 9 张；单张压缩前 ≤ 20MB、压缩后 ≤ 10MB。
- 客户端发送前：长边缩放到 2560px（小图不放大）、移除 EXIF/GPS、生成 480px 缩略图；原名不保留，不展示文件名。
- **先传文件、再推卡片**：附件有客户端生成的 UUIDv7 与 SHA-256；`PUT /api/v1/files/:id?kind=orig|thumb` 幂等（同 ID 同哈希返回 204，不同哈希返回 409）。R2 key：`u/<hash(origin)>/a/<id>/orig`、`.../thumb.webp`。
- **服务端校验边界（10ms CPU）**：Worker 不重算 10MB 文件的 SHA-256——把 `sha256` 交给 R2 PUT 的校验选项，Worker 只校验大小上限（原图 ≤ 10MB、缩略图 ≤ 1MB）、MIME 白名单（JPEG/PNG/WebP/GIF，不允许 SVG）与文件魔数前 16 字节；随后写一行 `attachments`（`note_id` 暂为 NULL）。文件内容字节流直接转存 R2，不在 Worker 里缓冲。
- **服务端不信任 payload 里的附件元数据**：卡片变更 payload 只带**附件 id 列表（有顺序）**；服务端以 `attachments` 表为准确认这些 id 已上传并属于本实例，再在本次 mutation 的 batch 里更新引用关系：新引用的置 `note_id`，被移除的置 `note_id=NULL, detached_at=now`。未在表中出现或 MIME/大小不合法的 id 直接 400，不落任何数据。
- **队头阻塞**：任一张图片尚未上传成功的卡片保持本地 dirty，但选批时**跳过**它，不让它挡住同批其它卡片；附件上传完成后卡片重新入批。其他设备因此永远不会看到「有卡片无图」。
- 其他设备拉到变更后，先显示占位框，再按 `GET /api/v1/files/:id?kind=thumb` 懒加载并写入本地缓存（落盘前核对 `sha256`，不符则重下并提示）；点开灯箱才取原图。本地缓存按 SHA-256 命名，LRU 上限 2GB（Tauri 可在设置里清理）。
- 孤儿文件：`attachments` 表中 `note_id IS NULL` 且 `created_at`/`detached_at` 超过 7 天的行，以及所属卡片已被物理清理的行，由维护接口分页清理（先删 R2 的 orig/thumb，再删行）；候选每批 20 个，重复执行直到剩余为 0。

### 5.10 自部署与多用户形态（BYOC）

**形态定义：** 一个 note 实例 = 一个 Cloudflare 账号 + 一个 owner。其他用户想用，就用自己的 Cloudflare 账号部署一份完整实例（Bring Your Own Cloudflare）。实例之间数据与配额天然隔离，项目维护者零访问、零运维。**不做**共享站点的多租户注册、共享 D1/配额或跨用户协作；若要做，是另一套产品与权限模型。

**用户部署体验（脚本本身目标 15 分钟内完成；把注册 Cloudflare、验证邮箱、装 Node、首次 `wrangler login` 算进去，首装预计 20–40 分钟）：**

1. 打开开源仓库，按 README 在本地执行 `pnpm install && pnpm selfhost`（需要 Node 24+ 与 Cloudflare 账号）。
2. 脚本调用 `wrangler login` 走 Cloudflare OAuth；**note 应用与脚本都不读取、不保存账号密码或 API Token**（OAuth 凭据由 wrangler 自己保存在本机全局配置里）。
3. 脚本自动创建 D1 `note-db`、R2 `note-files`，把资源 ID 写入**被 `.gitignore` 忽略的 `wrangler.selfhost.toml`**，执行迁移；**随机生成 `SETUP_TOKEN`** 并用 `wrangler secret put` 写入（只打印一次，另存一份权限 600 的本机 `.env.selfhost` 供后续命令使用）；部署 Worker + Web 静态资源。仓库里的 `wrangler.toml` 只是模板，不写任何账号资源 ID。
4. 输出访问地址：Web 地址、`/setup` 初始化链接、桌面端要填的 Worker 地址（同 Web 地址）。用户打开 `/setup` 输入 Token 与密码即完成。桌面端也可以在**不部署云端**的情况下先以本地模式使用。
5. 升级：`git pull && pnpm install && pnpm selfhost:upgrade`：先记录 D1 Time Travel bookmark 作为回滚点，再只跑新增迁移并重新部署；迁移失败时打印回滚命令。`pnpm selfhost:doctor` 一键检查绑定、迁移版本、协议版本与免费额度用量。Deploy to Cloudflare 按钮放 P1。
6. 迁移/恢复：`pnpm backup:restore` 从 R2 最新 manifest 恢复到新实例（§7）；`pnpm selfhost:export` 用 Wrangler 导出整库。

**免费层实现红线（写进代码评审清单）：**

- **客户端优先**：搜索、标签解析与重命名、备份打包、清理编排都在客户端；Worker 只做鉴权、校验、一次原子 D1 batch、R2 转存。评审时任何新增的服务端计算都要回答：「为什么不能放到客户端？」
- **CPU 预算**：单请求 CPU P95 < 6ms（免费上限 10ms）[11]；**D1 的查询执行与结果序列化也计入这 10ms**[4]。默认 push ≤ 3 条 mutation、pull ≤ 50 条/页；批量上限由服务端在正常响应 `limits` 中下发；客户端遇 1102 / 429 / 5xx 自动减半批量并指数退避（带抖动），连续成功后缓慢恢复。M0 若 3 / 50 仍超，就降到 2 / 30 或 1 / 20，不改协议。
- **D1 边界**：每次 Worker 调用 50 个查询（**`db.batch()` 整体只算 1 个查询**）、每条查询 100 个绑定参数、单 SQL ≤ 100KB、单行 ≤ 2MB、每次调用 ≤ 6 个并发 D1 连接[4]。每条 mutation 一个 `batch()`，一次 push 最多 3 个 batch；单请求内不做全量序列化、不做备份、不做整表扫描、不做逐条循环写入。
- 每日额度（Worker 10 万请求、D1 500 万行读 / 10 万行写、R2 10GB 存储）对个人使用有 2 个数量级以上余量。首次同步 1 万张卡片按每页 50 条约 200 次 pull（有编辑史、冲突副本时更多），**宽带目标 < 60 秒，不作为退出硬门槛**。
- 不依赖 Workers Paid 专属能力：不用 D1 >500MB、不用 30 天 Time Travel、不用 Workers CPU >10ms、不用队列、不依赖 DO / Cron。恢复闭环 = D1 7 天 Time Travel + 客户端生成的每周 R2 逻辑备份 + 客户端自助导出。
- **P1 启用实时通知时**：`wrangler.toml` 迁移项必须使用 `new_sqlite_classes = ["UserCoordinator"]`[12]，并重新做一次免费层 CPU 冒烟；实时通知失败只影响「多快看到」，不影响正确性。
- **可观测性**：Workers Logs 记录请求 CPU 时间与降级事件；CI 中用 `@cloudflare/vitest-plugin` 对热点路径做 CPU / 查询数回归（若插件不暴露 CPU 时间，则用 staging 的 `wrangler tail` 人工冒烟，并把实测结果写进 M0 报告）。

---

## 6. 数据模型与同步协议

### 6.1 D1 核心表（SQLite 方言）

```sql
-- 单实例单账号：整个库只有一个 owner，所有表都不带 user_id
CREATE TABLE account (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  email         TEXT NOT NULL,
  auth_salt     TEXT NOT NULL,             -- PBKDF2 盐（Base64url，16 字节）
  auth_kdf      TEXT NOT NULL,             -- 'pbkdf2-sha256$100000'
  auth_key_hash TEXT NOT NULL,             -- pbkdf2-sha256$100000$<salt>$<hash>；空字符串表示已被 recovery:owner 清空待重设
  created_at    INTEGER NOT NULL
);

-- 卡片主表：只存「当前状态」。没有 search_text、没有标签表——它们是纯本地派生数据
CREATE TABLE notes (
  id                TEXT PRIMARY KEY,      -- UUIDv7，客户端生成；冲突副本 ID 由服务端生成
  content           TEXT NOT NULL,         -- 原始纯文本（含 #标签）
  created_at        INTEGER NOT NULL,      -- 生效创建时间：min(客户端时间, 服务端接收时间 + 5 分钟)
  client_created_at INTEGER NOT NULL,      -- 客户端原始时间，仅诊断，不参与排序/回顾/同步
  updated_at        INTEGER NOT NULL,      -- 服务端接受本次变更的时间
  pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  deleted_at        INTEGER,               -- 软删除；物理清理后行消失，但 changes 里的墓碑永久保留
  conflict_of       TEXT,                  -- 冲突副本指向原卡片；正常为 NULL
  attachments_json  TEXT NOT NULL DEFAULT '[]', -- 有序数组：[{id,sha256,mime,bytes,width,height}]，只引用 attachments 表
  rev               INTEGER NOT NULL DEFAULT 1,
  last_device_id    TEXT NOT NULL
);
CREATE INDEX idx_notes_created ON notes(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notes_pinned  ON notes(pinned, created_at DESC) WHERE deleted_at IS NULL AND pinned = 1;
CREATE INDEX idx_notes_trash   ON notes(deleted_at) WHERE deleted_at IS NOT NULL; -- 物理清理扫描用

-- 每次被服务端接受的变更留一份完整快照：三方合并的 base、误删找回、附件集合合并都靠它
CREATE TABLE note_revisions (
  note_id          TEXT NOT NULL,
  rev              INTEGER NOT NULL,
  content          TEXT NOT NULL,
  pinned           INTEGER NOT NULL,
  deleted_at       INTEGER,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  updated_at       INTEGER NOT NULL,
  device_id        TEXT NOT NULL,
  PRIMARY KEY (note_id, rev)               -- 这个主键就是 CAS：插入期望 rev 冲突 = 并发失败
);

-- 只存索引的变更日志（ADR-0023）：pull 时 JOIN notes/settings 当前行；按 30 天且保留最近 2000 条裁剪
CREATE TABLE changes (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,               -- 'note' | 'setting'
  entity_id   TEXT NOT NULL,
  op          TEXT NOT NULL,               -- 'upsert' | 'delete'
  rev         INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (entity_type, entity_id, rev)
);
CREATE INDEX idx_changes_entity ON changes(entity_type, entity_id, rev);
CREATE INDEX idx_changes_created ON changes(created_at);

-- 一次性配对链接（M35-01）：只存 SHA-256 哈希，默认 10 分钟过期、一次消费
CREATE TABLE pair_tokens (
  id                   TEXT PRIMARY KEY,
  token_hash           TEXT NOT NULL UNIQUE,
  created_by_device_id TEXT NOT NULL,
  created_at           INTEGER NOT NULL,
  expires_at           INTEGER NOT NULL,
  used_at              INTEGER,
  used_by_device_id    TEXT
);

-- 幂等：同一 mutationId 在 90 天窗口内重试直接返回上次结果
CREATE TABLE mutation_results (
  mutation_id   TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,             -- 只存结果摘要：status、noteId、rev、conflictCopyId、seq
  created_at    INTEGER NOT NULL
);

-- 已知的上传对象（由 PUT /files 写入）；note_id 由 push 的引用关系维护
CREATE TABLE attachments (
  id           TEXT PRIMARY KEY,           -- 客户端 UUIDv7；同一 id 的 orig 与 thumb 共用一行
  note_id      TEXT,                       -- 当前引用它的卡片；未被引用为 NULL
  mime         TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,              -- 原图哈希，由 R2 校验
  thumb_sha256 TEXT,
  created_at   INTEGER NOT NULL,
  detached_at  INTEGER
);
CREATE INDEX idx_attachments_note ON attachments(note_id);
CREATE INDEX idx_attachments_gc   ON attachments(detached_at, created_at);

CREATE TABLE settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  value_json TEXT NOT NULL,                -- 需要跨设备一致的设置；提醒时间等设备本地设置不同步
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  platform     TEXT NOT NULL,              -- macos | web
  last_seen_at INTEGER,
  last_cursor  INTEGER NOT NULL DEFAULT 0, -- 仅展示用，不作为服务端状态
  created_at   INTEGER NOT NULL,
  revoked_at   INTEGER
);
CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,
  device_id    TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,       -- SHA-256(token)
  expires_at   INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER,
  refreshed_at INTEGER,                    -- 滚动续期每天最多写一次，避免每请求写 D1
  revoked_at   INTEGER
);
```

本地 SQLite（Tauri 与 Web 相同）使用同一套领域表，并多出本地专用部分：

- `notes` 增加本地列：`server_rev INTEGER NOT NULL DEFAULT 0`（最近一次服务端确认的 rev；0 = 还没上过云）、`dirty INTEGER NOT NULL DEFAULT 0`、`local_edit_seq INTEGER NOT NULL DEFAULT 0`（每次本地编辑 +1）、`origin TEXT NOT NULL DEFAULT 'local'`。本地的 `rev` 不再承担同步语义，同步只认 `server_rev`、`dirty`、`local_edit_seq`（§6.8）。
- `tags(id, name, name_key)` 与 `note_tags(note_id, tag_id, position)`：由标签解析器在每次写入正文时重建；只在本地存在。
- `notes_fts(search_text)`：FTS5 虚拟表，rowid 取 `notes.rowid`；只在本地存在（§5.8）。
- `note_revisions`：本地也留一份快照（至少保留当前 `server_rev` 对应的 base），离线时用于本地 diff3、合并冲突副本。
- `local_meta(key, value)`：`last_cursor`、`device_id`、`server_origin`、`schema_version`、`review_salt_<date>`、`last_backup_at`。
- `drafts(key, content, updated_at)`：主输入框、快捷小窗、编辑中的草稿。
- `outbox(attachment_id, kind, state, attempts, created_at)`：附件上传队列（§5.9）。
- `review_seen(note_id, shown_on)`（可选，仅用于本地回顾去重，不参与同步）。

### 6.2 为什么不用 CRDT

- 单作者、卡片独立、几乎不存在「两人同时编辑同一段」；Yjs/Automerge 带来的二进制存储、调试成本与历史膨胀不划算。
- 用户对「合并结果」的理解成本高于「保留两份」：一张卡冲突时，明确给出冲突副本，比字符级乱序合并更可预期。
- 将来若要多人协作或块级同时编辑，再引入 CRDT；数据模型中的 ID 与变更日志可平滑迁移。

### 6.3 推送（push）

客户端把本地 `dirty=1` 的卡片按 `noteId` 聚合成一条 mutation（同一卡片只发最新状态），按 `server_rev` 升序取批；**默认每批 ≤ 20 条**（`MAX_PUSH_LIMIT = 50`，服务端可在响应 `limits.push` 中下调，客户端配置只能调小不能调大）。每条携带 `mutationId`（UUIDv7，重试必须复用同一个）、`noteId`、`type: "note.put" | "setting.put"`、`baseRev`（= 本地 `server_rev`，新卡片为 0）、payload、`editSeq`（发起时的本地 `local_edit_seq`，仅客户端回执判定用，服务端忽略）与 `clientAt`。有附件尚未上传成功的卡片先跳过，不阻塞其它卡片。

```json
{
  "deviceId": "dev_...",
  "mutations": [{
    "mutationId": "019...",
    "type": "note.put",
    "noteId": "019...",
    "baseRev": 3,
    "editSeq": 7,
    "payload": {
      "content": "读书时看到的一句话…… #读书/认知",
      "createdAt": 1766100000000,
      "pinned": false,
      "deletedAt": null,
      "conflictOf": null,
      "attachmentIds": ["019..."]
    },
    "clientAt": 1766100123456
  }]
}
```

**整批原子提交（ADR-0023）：一次 push 一次往返。**

1. **预取**：≤ 5 条读 SQL 一次取脚本批涉及的 `mutation_results` / `notes` / `note_revisions`；Zod 校验失败的 mutation 在组装语句前剔除，单独返回 `invalid`，不拖累同批其它 mutation。
2. **纯函数批量裁决**：`push-plan.ts` 逐条按 §6.4 裁决并模拟批内状态，所有 mutation 的写合并为 **1 个 `db.batch()`**（D1 整体只算 1 个查询）；幂等命中返回 `duplicate`。
3. **显式 CAS**：batch 内写入 `note_revisions(note_id, rev)`（主键即 CAS）与 `changes` 的 UNIQUE(entity_type, entity_id, rev)。约束冲突 → **整批回滚** → 重读远端并重新裁决，最多 2 次；仍冲突或非约束错误时整批 mutation 全部返回 `retry`，客户端用同一批 ID 重试。
4. 引用新附件时在批内更新 `attachments.note_id`，移除引用置 `note_id=NULL, detached_at=now`；未知附件 id 由 invalid 剔除。提交成功后 P1 实时通知走 `ctx.waitUntil()`，失败不影响结果。

**请求级原子。** 整批同成同败，不会出现「前几条已提交、后面失败」的半批状态；客户端拿不到响应时用同一批 mutation（同一批 ID）重试，已提交的返回 `duplicate`。

**响应**：按 mutation 返回 `status`（`applied` / `merged` / `conflict` / `duplicate` / `gone` / `invalid` / `retry`）、结果摘要（`noteId`、`rev`、`conflictCopyId`、生效的 `createdAt`、`seq`）以及需要客户端落库的快照（`note` / `conflictCopy`）；顶层带 `cursor` 与 `limits: { push, pull }`。默认把快照内联在响应里，省一次 pull 往返。

**批量自适应**：客户端维护 `pushLimit`（初值取服务端 `limits.push`，v3 默认 20，上限 50）。收到 1102、429、5xx 或 25 秒超时 → `pushLimit = max(1, floor(pushLimit / 2))`，指数退避（0.5s 起，带 10–30% 抖动，上限 60s）；连续 20 次成功且服务端 `limits.push` 大于当前值 → `+1`。不要设计成「成功响应里带一个更小的 limit 让客户端立刻降批」——CPU 超限的请求根本没有响应可带。

**校验**：Zod 校验 payload（正文 ≤ 10000 字素、附件 id ≤ 9、字段类型、未知字段忽略、缺字段给出可读原因）。校验失败按 mutation 返回 `invalid`，不拖累同批其它 mutation。

### 6.4 冲突裁决

设 `base = note_revisions[baseRev]`（可能取不到）、`remote = notes[id]`（可能已被物理清理）、`local = mutation.payload`。生效创建时间 = `min(local.createdAt, 服务端接收时间 + 5 分钟)`，原始值存 `client_created_at`。

| 情况 | 裁决 |
|---|---|
| 新卡片（`baseRev=0`）且 ID 不存在 | 创建，`rev=1`，接受 |
| 新卡片但 ID 已存在（重试或极罕见的 ID 冲突） | 内容与现有快照一致 → `duplicate`；不一致 → 保留现有，另建冲突副本保存本地内容，返回 `conflict` |
| `remote` 存在且 `remote.rev == baseRev` | 直接接受，`rev = baseRev + 1` |
| 正文相同，只有 `pinned` / `deletedAt` / 附件不同 | 字段级合并：正文相同取任一方；删除优先（任一方删除则删除）；置顶取后写；附件按下方集合规则合并；`rev = remote.rev + 1` |
| 双方正文都变了，且能取到 `baseRev` 快照 | 服务端跑行级三方合并 `diff3(base.content, remote.content, local.content)`。无冲突 → `merged`：正文取合并结果，附件按集合规则合并，`rev = remote.rev + 1`；有冲突 → `conflict`：原卡片保留**远端**正文与远端附件并产生新 rev，另建**冲突副本**（新 ID 由服务端生成、`conflict_of=原ID`、`rev=1`）保存本地完整正文与本地附件 |
| 本地修改，但远端已删除 | 远端保持删除；另建一张**正常状态**的冲突副本保存本地完整内容与本地附件，`conflict_of=原ID`，`rev=1` |
| 本地删除，远端正文有更新 | 以远端最新正文与附件为准写入删除墓碑（`deleted_at` 取本地删除时间，正文不退回旧版本），`rev = remote.rev + 1`；内容仍在回收站 30 天，可恢复 |
| 双方都删除 | 幂等接受墓碑，`rev = remote.rev + 1`（保留双方中较新的正文快照） |
| `remote` 已被物理清理（软删除超过 30 天）且 `baseRev > 0` | 返回 `gone`：原卡片不复活；把本地内容作为**新的冲突副本**（新 ID、`conflict_of=原ID`、`rev=1`、正常状态）保存，绝不静默丢弃 |
| 取不到 `baseRev` 快照（超过保留期被裁剪） | 不猜：保留远端，另建冲突副本保存本地内容 |

**附件集合三方合并**（以附件 `id` 为单位，顺序为「远端原序 + 本地新增按本地序」）：

- 以 `base.attachments` 为基准：只有本地新增的 id → 加入；只有本地移除的 id → 移除；只有远端新增 / 移除的 → 保留远端结果；
- 双方对同一 id 有冲突语义（一方移除、另一方未移除）→ **保留该引用**（并集优先，不因歧义丢图）；
- 合并后的引用数若超过 9 张，则不做自动合并，改按文本冲突处理：原卡片保留远端，冲突副本保存本地全部附件；
- 图片字节在 R2 不受引用合并影响；被移除的引用走 §5.9 的孤儿清理。

**客户端如何应用响应**（全部在同一个本地事务内完成）：

- `applied` / `merged`：若 `local_edit_seq == 发起时的 editSeq` → 写入服务端快照、`server_rev = rev`、`dirty = 0`；若不相等（等待期间本地又编辑过）→ **保留本地正文与附件，只把 `server_rev` 推进到 `rev`，保持 `dirty = 1`**，下次 push 以新的 `server_rev` 为 `baseRev` 继续。
- `conflict`：原卡片按同样规则落远端快照（快照里是原卡片的实际 rev）；冲突副本作为本地新卡插入，`server_rev = 1`、`dirty = 0`（由服务端生成并已记录在 changes 里），在原卡片上记录一条轻提示。若等待响应期间本地又编辑过（`local_edit_seq != editSeq`），原卡片**保留更新的本地编辑**并保持 `dirty = 1`（`server_rev` 已推进到远端 rev），由下一轮 push 继续裁决。
- `duplicate`：用返回的摘要走与 `applied` 相同的逻辑。
- `gone`：原卡片保持删除状态（若本地有未同步编辑则先导出到冲突副本），冲突副本入库。
- `retry` / `invalid`：`retry` 保持 `dirty = 1` 退避重发同一批 `mutationId`；`invalid` 是确定性错误，不重发，把卡片标为「同步被拒绝」并在卡片上给可读原因（数据仍在本地，可导出）。
- `settings` 的冲突用同样的 rev 规则，取值以服务端 rev 大者为准（设置没有合并语义）。

冲突副本在界面上有轻提示和「合并到原卡片 / 删除副本 / 保留两者」三个操作；合并动作本质上是用户编辑，不再自动裁决。

> 删除是软删除且进入回收站，所以「本地删除 + 远端更新」不会造成数据丢失；30 天足够个人发现误删。物理清理之后，`changes` 里的墓碑仍然存在，新设备重放后不会复活旧卡片；旧设备携带 `baseRev` 的迟到写走 `gone` 规则。

### 6.5 拉取（pull）与本地应用

1. 触发同步的时机：客户端启动、网络恢复、窗口重新聚焦、本地写入防抖 800ms 后、页面可见时每 15 秒；P1 启用实时通知后，收到 `{type:"cursor"}` 立即触发。同一时刻只允许一个同步循环（互斥锁，Web 端由主标签页持有）。
2. 每轮循环先 push 本地 dirty 变更，再 pull；若 pull 之后仍有 dirty 卡片被远端更新跳过，再进入下一轮 push，直到收敛或触发退避。
3. pull 按 `seq > last_cursor` 分页取 `changes`（`limit` 取服务端下发的 `limits.pull`，默认 50）。`changes` 只存索引：服务端页内按实体去重取最新 rev 并 JOIN `notes`/`settings` 当前快照（缺失实体跳过），响应带 `nextCursor`、`hasMore`、`minCursor`、`reset?`、`limits`。若 `last_cursor < minCursor` 或响应 `reset: true` → 清空本地数据与派生表（`resetLocalData`），改为走 §6.6 快照同步。
4. 对每条 `note` 快照（`incoming.rev` 为服务端 rev）：
   - 本地无此卡片 → 插入，`server_rev = incoming.rev`、`dirty = 0`；
   - 本地有且 `dirty = 0` → 若 `incoming.rev >= server_rev` 则覆盖并更新 `server_rev = incoming.rev`；
   - 本地有且 `dirty = 1` → **不覆盖本地编辑，也不推进 `server_rev`**——`server_rev` 必须保持为本地编辑所基于的那个 base，否则下一轮 push 会把 `baseRev` 误报成远端最新 rev，被当成「无并发变更」直接覆盖远端。本页应用完后在循环末尾照常 push（`baseRev = server_rev`），由服务端用 `base = note_revisions[baseRev]` 做 diff3 或产生冲突副本。不在 pull 过程中直接重入 push。
   - `setting` 快照 → 仅在本地无未同步设置修改（`dirty = 0`）时覆盖。
5. 每页的「应用 + 更新 `last_cursor`」在同一个本地事务中提交；中途崩溃则从头重拉该页（幂等：同一 rev 的快照重复应用结果相同）。
6. 本地应用正文后重算标签关系、`search_text` 与 FTS 行（按 rowid）；附件 id 列表写入 `attachments_json`，图片懒加载（§5.9）。

### 6.6 首次同步与实时

- 新设备（`last_cursor=0`）或重置后：先 `GET /api/v1/sync/snapshot?after=<id>&limit=<n>` 按 id keyset 分页拉取**当前状态快照**（每张卡片最新快照含墓碑 + 当前 setting），`nextAfter` 翻页直到 `hasMore=false`；本地应用完毕后把游标设为 `snapshotCursor`，再进入 §6.5 的增量 pull。快照不随历史版本膨胀，可分页渐进显示。
- `changes` 采用「索引 + 当前行」模型（ADR-0023）：`(seq, entity_type, entity_id, op, rev, created_at)`，不存 payload。Cron 每 10 分钟按「`created_at < 30 天` 且 `seq <= maxSeq - 2000`」裁剪，保留最近 2000 条与 30 天内变更；`minCursor` = 最老保留 seq（无残留时为 0）。游标落后于 `minCursor` 的客户端收到 `reset: true`，清空本地后回到快照同步。
- `ops` 顺序：pull 是快照补全后的增量；`seq` 仍是 `changes.seq` 全局自增，单实例单账号无需按用户过滤；D1 单库单写、串行提交，客户端看到的 seq 顺序与提交顺序一致[4]。
- **实时通知（P1 可选，默认关闭）**：`UserCoordinator` 每个实例只保存 WebSocket 连接与最近一次游标提示，不存业务数据；客户端拿 60 秒票据连接，收到 `{type:"cursor", cursor}` 后调用 pull。它只把「最差 15 秒」压到「通常 < 1.5 秒」；DO 重启、休眠、通知丢失都不影响最终一致。P0 的兜底是页面可见时每 15 秒的轮询。
- 游标 `seq` 是 `changes.seq` 全局自增；单实例单账号，无需按用户过滤；D1 单库单写、串行提交，客户端看到的 seq 顺序与提交顺序一致[4]。

### 6.7 同步边界测试（必须自动化）

| 场景 | 期望 |
|---|---|
| 同一 mutation 重试 3 次（网络超时） | 只产生 1 个版本、最多 1 个冲突副本 |
| 服务端已提交但响应丢失，客户端重试 | 返回 `duplicate` 与相同摘要，不重复 |
| 请求处理到第 2 条 mutation 时 Worker 因 CPU 超限被终止（故障注入） | 第 1 条已提交；客户端用同一批 ID 重试后第 1 条 `duplicate`、其余正常裁决；无重复版本、无重复冲突副本 |
| 两个请求同时基于同一 `baseRev` | 一个成功；另一个 CAS 主键冲突回滚后重读裁决；`notes / note_revisions / changes / mutation_results` 不出现半套数据 |
| Mac 离线改正文，Web 在线改同一张正文 | 能合并则合并；不能则原卡片 + 冲突副本，两段文字都在 |
| Mac 离线改正文，Web 删除该卡片 | 回收站有远端最新内容；Mac 修改成为正常冲突副本 |
| Mac 离线删除，Web 改正文 | 卡片进回收站且正文为 Web 最新；恢复后内容完整 |
| **推送途中再编辑**：push 发出后本地又改一次，`applied` 回执到达 | `local_edit_seq` 已变化 → 不清 dirty，服务端快照不覆盖更新的本地编辑；下一轮以新 `server_rev` 为 `baseRev` 推送并收敛 |
| 等待响应期间本地又编辑，且回执是 `conflict` | 冲突副本保存「已发出的本地版本」；原卡片保留更新的本地编辑并 `dirty=1`，下一轮继续裁决 |
| 双方各加一张图（正文可合并 / 不可合并） | 可合并：附件并集；不可合并：原卡片带远端附件、冲突副本带本地附件；两图字节都在 R2 |
| 一方删图、另一方未删图（另一方改了正文） | 该图引用保留（并集优先）；不出现「图被删了但对方以为还在」的丢引用 |
| pull 时本地 `dirty=1` 且远端 rev 更大 | 不覆盖本地、**不推进 `server_rev`**；随后 push 带旧 `baseRev` → 走 diff3 / 冲突，而不是直接覆盖远端 |
| Mac 离线 40 天，期间 Web 删除且已过 30 天物理清理；Mac 回来编辑该卡片 | 返回 `gone`；本地内容成为新的正常冲突副本；原卡片不复活；重放 changes 的新设备也看不到旧卡片 |
| 墓碑物理清理后新设备从 `seq=0` 全量重放 | 重放过程先 upsert 后按墓碑删除，最终无该卡片；物理清理前后 `changes` 行数不变 |
| 首次同步到一半关 App | 重开后从最后提交页继续，无重复无丢失 |
| 本地库损坏/被删 | 重新登录全量拉回；图片懒加载 |
| 客户端时钟拨到 2030 年写卡并同步，之后本地时钟恢复正常 | 服务端与本地都夹紧到「接收时间 + 5 分钟」，不回弹、不永久置顶；`client_created_at` 保留原值仅诊断 |
| 有图片尚未上传完成的卡片与普通卡片同时候选同步 | 缺图卡片被跳过，普通卡片正常推送；图片传完后该卡片入批，其它设备不会看到缺图卡片 |
| 旧客户端（协议版本低于 `minProtocol`）访问 | 426 + 可读信息，客户端显示升级提示；不写入任何数据 |

### 6.8 客户端本地状态机（同步语义的唯一规范）

每张本地卡片的同步状态只有三个字段，`packages/sync` 里的纯 TS 状态机是唯一实现，UI 不得自行推断：

| 字段 | 含义 | 谁改它 |
|---|---|---|
| `server_rev` | 本地当前内容（或本地编辑所基于的版本）在服务端的 rev；0 = 还没上过云 | push 回执；pull 且 `dirty=0` 时 |
| `dirty` | 是否有尚未被服务端确认的本地修改 | 本地任何正文/置顶/删除/附件引用的修改置 1；push 回执且 `editSeq` 未变时置 0 |
| `local_edit_seq` | 本地编辑计数器，每次修改 +1 | 本地修改 |

规则：

1. **新建卡片**：`server_rev = 0, dirty = 1, local_edit_seq = 1`。`mutationId` 在首次入队时生成并**持久化在本地待发队列**，此后的重试、重启、换网络都用同一个。
2. **本地编辑**：`dirty = 1, local_edit_seq += 1`；**不动 `server_rev`**。
3. **选批**：`dirty = 1` 且附件已传完（或没有附件）；按 `server_rev` 升序；每次取 `pushLimit` 条；同一卡片只取一次（发最新状态）。
4. **发起 push**：记录每条 mutation 的 `editSeq = local_edit_seq`、`baseRev = server_rev`。
5. **回执**：按 §6.4「客户端如何应用响应」处理。**任何情况下都不把服务端快照直接盖到 `dirty = 1` 且 `local_edit_seq` 已变化的卡片上。**
6. **pull**：见 §6.5。`dirty = 1` 的卡片只记下「远端有更新」，不覆盖、不动 `server_rev`，循环末尾交给 push 裁决。
7. **删除未上过云的新卡**（`server_rev = 0` 且从未推送）：直接从本地移除并丢弃其待发 mutation，服务端永远不知道它存在过（不产生无用墓碑）。已推送过的新卡删除则正常产生软删除墓碑。

---

## 7. 安全、隐私与备份

- **范围**：个人单账号，无公开注册；所有数据仅本人可见。不做端到端加密（E2EE）——它会破坏 Web 端全文搜索与跨设备恢复的简洁性，收益不匹配个人自用的威胁模型。极其敏感的内容不应放入本应用；本地依赖 FileVault，云端依赖 Cloudflare 账户安全（开启 2FA）。
- **传输与存储**：全站 HTTPS/WSS；D1 与 R2 由 Cloudflare 加密静态存储；本地 Token 仅存 macOS Keychain；Web Cookie 设置 `HttpOnly`、`Secure`、`SameSite=Lax`，并校验 `Origin`。
- **渲染安全**：React 默认转义；禁止 `dangerouslySetInnerHTML`；不渲染用户 HTML/Markdown；链接协议白名单（`http`、`https`）；图片只从自己的 Worker 域加载；SVG 不允许上传。
- **上传校验（10ms CPU 内做得完的部分）**：MIME 白名单（JPEG/PNG/WebP/GIF，拒绝 SVG）+ 大小上限（原图 ≤ 10MB、缩略图 ≤ 1MB）+ 魔数前 16 字节校验 + 交由 R2 PUT 校验 `sha256`；Worker 自己不对 10MB 文件重算哈希。R2 桶不公开，不允许直接列举；下载走后端鉴权，客户端落缓存前再核一次 `sha256`。
- **服务端信任边界**：不信任客户端给的附件元数据（以 `attachments` 表为准）、不信任客户端时钟（`created_at` 夹紧，原始值只留诊断）、不信任客户端算的派生数据（标签、`search_text`、计数一律不进服务端）。
- **CSP**：`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; connect-src 'self' wss://<domain>; frame-ancestors 'none'`。Tailwind 构建为独立 CSS，不放开 `unsafe-inline` 样式（确实需要的内联样式用 nonce 或 CSS 变量）。
- **账号与口令**：客户端 Argon2id（`hash-wasm`，随机盐，m=64MiB、t=3、p=1）派生 `authKey`，Worker 只比较 `SHA-256(authKey)`；客户端校验 KDF 参数上界；D1 泄露不能直接还原口令，但不能抗 `authKey` 重放（非 PAKE，见 §5.7）。修改密码同时轮换盐并撤销其他会话。
- **备份（仅免费能力，备份工作由客户端做）**：
  1. D1 Time Travel：免费 7 天[4]，用于误操作/同步 Bug 的点恢复。
  2. **每周逻辑备份（客户端生成）**：任意一个在线且已同步到最新游标的客户端（Tauri 或 Web，主标签页）发现 `now - last_backup_at ≥ 7 天` 时，在本地把 `notes`、`note_revisions`、`settings`、`attachments` 元数据、`changes` 的当前状态（**按实体最新快照去重**，不重放历史）导出为 JSONL 并逐片 gzip（每片 ≤ 4MB），依次 `PUT /api/v1/backups/:date/parts/:n`，全部成功后 `POST .../complete` 提交 manifest（分片数、每片 sha256、卡片/字数/附件计数）。Worker 只做鉴权与转存，几乎不耗 CPU；保留最近 12 份。不备份：FTS、标签（可重建）、图片字节（已在 R2）。如果连续多周没有任何客户端打开，也不会有新数据产生，不算漏备。
  3. 用户自助导出：客户端从本地库直接打包 ZIP（不经过服务器）：`notes/YYYY-MM.md`（人类可读，含时间、正文、标签、图片相对路径）、`notes.json`（完整保真，用于恢复）、`attachments/`、`manifest.json`（schema 版本、导出时间、计数、校验和）。导出在本地完成，离线也可用。**M2 退出前必须可用。**
  4. 恢复：`pnpm backup:restore --from r2 --date YYYY-MM-DD`（或从 ZIP）把分片导入一个空实例并核对卡片数 / 字数 / 附件数 / `changes` 末尾 seq；每季度做一次恢复演练。备份只有经过恢复验证才算有效。
- **隐私**：不接第三方统计、广告、字体 CDN、错误上报 SDK；Worker 日志不记录正文、标签、图片内容。

---

## 8. 性能与质量目标

| 指标 | 目标 |
|---|---|
| 热启动到可输入（macOS） | < 800ms；全局快捷键呼出小窗到聚焦 < 200ms |
| 本地写入一张卡片 | < 50ms 内出现在时间线 |
| 搜索 2 字中文（2 万张卡片） | < 100ms（含精确后过滤）；FTS 召回 < 20ms |
| 时间线滚动（1 万张卡片） | 60fps；虚拟列表只渲染视口 + 200px 缓冲 |
| 同步延迟（两台设备都在线） | P1 实时通知启用后通常 < 1.5s；P0 页面可见时 15 秒内轮询 + 重新聚焦/联网/写入后立即同步（最差约 15s） |
| 首次同步 1 万张纯文本卡片 | 宽带**目标** < 60s（每页 50 条，约 200 页起；有编辑史/冲突副本时更多），**不作为退出硬门槛**；分页可读、可中断续传 |
| Worker 免费额度预算 | 单请求 CPU P95 < 6ms（免费上限 10ms，D1 查询执行与结果序列化计入）；M0 在真实免费账号上实测 `push(3)` / `pull(50)` / 登录 / 附件 PUT，结果写进报告 |
| 安装包 / 首屏 | Tauri DMG < 25MB；Web 壳 JS（不含懒加载 wasm）< 250KB gzip |
| 可用性 | 断网完整可用；杀进程后草稿与待同步变更不丢 |

**测试重点**

- `packages/core`：标签解析（中英标点、URL、边界、层级上限）、CJK bigram 索引与查询（**随机文本对拍暴力 `instr` 扫描，结果集合必须完全一致**）、时钟夹紧、每日回顾确定性、diff3 合并矩阵、附件集合三方合并矩阵（含并集优先与 > 9 张退回冲突）。
- `packages/db`：`LocalDb` 契约测试套件同时跑在 Rust（rusqlite）与 WASM（sqlite-wasm）两个实现上——CRUD、事务回滚、FTS 行使用 rowid 的增删改、迁移、标签重构。
- `packages/sync`：§6.7 全部场景；用内存 SQLite 模拟多设备，故障注入（提交后断响应、**请求处理中 1102 被杀**、拉取中途崩溃、乱序重试、推送途中再编辑、清理后迟到写）。
- Worker：D1 迁移从空库与旧版本升级；CAS 主键冲突（两个请求同 `baseRev`）；`mutationId` 幂等与 90 天窗口；协议版本 426；账号删除；维护接口幂等与分批；备份分片/complete/裁剪；免费层边界回归（`push 3`、`pull 50`、登录、附件 PUT 的 CPU 与查询数）。
- 自部署：在全新 Cloudflare 免费账号上跑 `pnpm selfhost` 冒烟（M0/M4），确认 D1/R2 创建成功、`/setup` 可完成、`pnpm selfhost:upgrade` 重复执行幂等、`pnpm selfhost:doctor` 输出正确、`pnpm backup:restore` 能恢复。
- Web：Playwright 覆盖记录→编辑→打标签→搜索→回顾→导出；另用一份已构建 Web 包对 Worker 做 E2E。
- macOS：Rust 单测（DB actor 事务、缩略图、Keychain）+ 手工冒烟清单（托盘、全局快捷键、失焦隐藏、深链、离线重启）。

---

## 9. 里程碑与成本

### 9.1 分阶段交付（单人 + AI 辅助估算，非承诺；v3.0 重估）

| 阶段 | 内容 | 退出标准 |
|---|---|---|
| **M0 关键路径验证（4–6 天）** | monorepo、CI、Tailwind 琥珀 token、Tauri/Web 壳；**Agent 基建**：根/包 `AGENTS.md`、`docs/` 索引与任务卡、`pnpm verify` 及 UX/预算守卫骨架、ADR-0001–0006、README/CONTRIBUTING/PR 模板；Worker + D1 + R2 绑定与 `pnpm selfhost` 最小脚本；**在真实免费账号实测** `push 3 / pull 50`、登录、附件 PUT 的 CPU 与查询数；`sqlite-wasm` sahpool 容量/扩容/配额不足/多标签接管（Chrome、Safari 17、Firefox）；Rust actor + LocalDb 契约测试骨架；客户端 KDF 登录；一条垂直切片（输入 → 本地库 → FTS 搜索 → push/pull 一台假设备 → 导出） | 实测 CPU 数字写进 M0 报告并据此**锁定**批量上限（若 3/50 超 6ms 则降到 2/30 或 1/20，不改协议）；全新免费账号部署成功；sahpool 三项实测通过、三浏览器无阻塞问题；垂直切片可演示；**新开一个 Agent 会话只读仓库与一张任务卡，能不加提示让 `pnpm verify` 变绿并交付通过 CI**（详见《Agent 协作开发与可持续迭代架构》（`docs/architecture/agent-iteration.md`）§9） |
| **M1 本地核心（10–15 天）** | 输入框、时间线、标签解析与补全/重命名合并、编辑/置顶/回收站、搜索（bigram FTS + 精确后过滤）、外观（浅/深/跟随系统）、桌面端本地模式、Web 离线库、导出 ZIP / 导入 JSON | 断网可完成全部核心记录操作；标签与搜索对拍单测全绿；LocalDb 契约测试双实现全绿；导出 → 导入后计数一致 |
| **M2 同步与云（10–15 天）** | 鉴权全流程、push/pull（默认 3/50 + 自适应）、冲突裁决与 §6.8 状态机、附件 R2 流水线、设备管理、首次同步、协议版本、维护接口、客户端每周逻辑备份 + `backup:restore` 演练 | §6.7 同步场景全部通过；两台设备（macOS + 浏览器）实测收敛；`changes` 永不裁剪验证；从 R2 备份恢复到空实例核对一致；账号删除可用 |
| **M3 回顾与快捷记录（6–9 天）** | 每日回顾、随机漫步、统计热力图、快捷小窗/托盘/全局快捷键、深链、空状态与文案 | 3 秒内完成一次快捷记录；真机走查托盘、全局快捷键、失焦隐藏、深链；视觉与可访问性走查通过 |
| **M4 加固与 P1 导入（6–10 天）** | 性能与可访问性审计；flomo HTML 导入（P1）；`selfhost:upgrade` / `doctor` 与部署文档；一周真实使用修复 + 国内网络 7 天实测；P1 可选项评估（DO 实时通知等） | 备份恢复演练通过；flomo 导出包样例导入报告与去重正确；核心清单全过；国内网络连续 7 天同步可用性记录完成 |

总量约 **36–55 个工作日（≈ 8–12 周）**，单人 + AI 辅助，非承诺。若只做「能在自己两台设备上用」的最小版（M0 + M1 + M2 的纯文本部分，暂不做图片、回顾、快捷小窗、导入），约 4–6 周。

P1 候选项：DO 实时通知、flomo HTML 导入、个人 API Token、PWA 安装引导、浏览器扩展、卡片版本历史界面、Passkey/OPAQUE、`minCursor` 快照压缩。P2：原生 iOS/Android、桌面小组件、自动更新、端到端加密附件、Deploy to Cloudflare 按钮、共享多租户（若将来要做）。

### 9.2 成本估算（个人自部署，仅 Cloudflare 免费层）

| 资源 | 免费额度（2026-12） | 本项目个人使用估算 |
|---|---|---|
| Workers | 100,000 请求/天、10ms CPU/请求（Cron 同为 10ms）、128MB 内存、50 子请求/请求；静态资源请求免费不限量；Free 每版本 20,000 文件[11][13] | 每天通常 < 500 请求；热点接口按 P95 < 6ms CPU 设计（**D1 执行与序列化计入**），M0 实测 |
| D1 | 500MB/库、500 万行读/天、10 万行写/天、5GB 账号存储、7 天 Time Travel、50 查询/调用（`batch()` 算 1 个）、100 绑定参数/查询[4][9] | 1 万张卡片 + 修订/变更日志约 20–40MB（已去 FTS/标签表）；每天写 < 1,000 行 |
| R2 | 10GB·月存储、100 万次 A 类、1000 万次 B 类、出站免费[10] | 每年 1,000 张压缩图片约 200MB + 12 份逻辑备份约 0.2–0.5GB；十年远小于 10GB |
| Durable Objects | **P0 不使用**；P1 启用实时通知时：免费计划可用（仅 SQLite 后端）、10 万请求/天、13,000 GB-s/天、存储 5GB 总量[12][20] | P0 为 0；P1 仅 WebSocket 游标提示 |
| Cron Trigger | **P0 不使用** | 0；免费账号最多 5 个[11] |
| 域名 | `*.workers.dev` 免费；自购域名约 $10/年（可选） | 先用 `workers.dev`，有需要再绑域名 |
| **合计** | **¥0/月** | 不启用 Workers Paid，无固定支出 |

**容量结论：** 按每天写 20 张、每张 200 字、每月 100 张图片估算，D1 年增约 8–15MB（精简后的表 + 修订 / 变更日志），R2 年增约 200MB 图片 + 约 0.2–0.5GB 备份；D1 500MB 与 R2 10GB 对个人使用足够多年。免费版真正的硬约束不是容量，而是 **Worker 单请求 10ms CPU** 与 **D1 7 天恢复窗口**：前者靠「计算搬回客户端 + 单 mutation 原子批 + 自适应小批量」（§5.10），后者由每周 R2 逻辑备份 + 客户端导出补齐。**如未来免费额度或策略调整导致不可用，方案不依赖付费专属 API，可按文档迁移到其他 SQLite + 对象存储后端。**

### 9.3 主要风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 免费版 Worker 单请求 10ms CPU 上限（**D1 查询执行与结果序列化计入**） | 复杂请求 1102 错误、登录失败、同步中断 | 计算搬回客户端（无服务端 FTS/标签/哈希/备份）；单 mutation 一个 batch；默认 push 3 / pull 50；M0 实测并锁定；客户端遇 1102 自动减半退避；P95 < 6ms 纳入 CI 与 staging 冒烟 |
| 免费版 D1 500MB / 7 天 Time Travel 上限 | 多年后容量不足；超过 7 天误删难恢复 | 精简表结构后多年 < 100MB；`changes` 永不裁剪（P2 预留 `minCursor` 快照）；旧 revision 按 20 个 / 90 天裁剪；每周 R2 逻辑备份保留 12 份；客户端导出；M0 即内置容量面板 |
| Cloudflare 免费层政策/额度调整 | 部署或运行受阻 | API/存储层在代码上解耦；数据导出完整且可迁移；README 记录替代后端（Supabase/自建 SQLite）迁移路径 |
| 多用户被误解为共享多租户 | 预期不符、返工 | v2/v3 明确 BYOC 单实例单账号；README 首屏说明「其他用户各自部署」；若确需共享 SaaS 另立方案 |
| 中国大陆访问 Cloudflare 的延迟/丢包不可控 | 同步慢、首次同步失败 | 本地优先，记录零等待；同步短请求 + 指数退避；P0 不依赖 WebSocket，15 秒轮询 + 聚焦/联网立即同步；上线前在家宽/移动网络各做 7 天实测。若长期不可用，再评估更换 API 托管区域（架构中 Worker/API 与存储解耦，业务代码不变） |
| Web OPFS / Safari 兼容性、sahpool 容量与多标签接管 | 部分浏览器无法本地持久化或写入失败 | 限定 Chrome 108+/Firefox 111+/Safari 17+[7]；M0 实测容量/扩容/配额不足/标签接管；不支持页明确；存储不足状态可导出；P1 再考虑 IndexedDB 快照兜底 |
| D1 单库单写、单区域延迟 | 写入延迟约 100–300ms；并发高时排队 | 个人写入量极低；push 批量提交；UI 不等服务端；不把 D1 当事务队列 |
| 同步冲突逻辑复杂、容易丢数据 | 信任崩塌 | 卡片级合并 + 冲突副本 + 软删除；显式 CAS + revision 快照；§6.8 状态机唯一实现；§6.7 全场景故障注入；每周备份与季度恢复演练 |
| 协议升级破坏旧客户端 | 旧设备写出不一致数据或静默失败 | `/api/v1` + `X-Note-Protocol` 协商，版本过旧返回 426 并提示升级；payload/settings 带 `schemaVersion`；升级 Worker 前先跑 `selfhost:upgrade` 兼容检查 |
| 客户端备份迟迟不运行 | 云端逻辑备份过期 | 任意在线客户端满足「距上次 ≥ 7 天」即自动触发；设置页一行提醒；`GET /api/v1/backups` 可在任何设备查看上次备份时间；本地导出始终可用 |
| 客户端时钟错乱（未来时间） | 卡片永久置顶、每日回顾永远跳过 | 服务端与客户端使用同一夹紧规则：`created_at = min(客户端时间, 接收时间 + 5 分钟)`，原值只留诊断 |
| 范围膨胀（想加 Markdown、AI、剪藏） | 产品失去灵魂 | §1.1 写入验收清单；任何新功能先回答「是否降低输入摩擦或提高回顾价值」 |
| 首次同步变更日志较大（有编辑史 / 冲突副本） | 新设备慢 | 每页 50、快照 upsert、渐进展示、可中断续传；目标 < 60s 但不作硬门槛；监控 `changes` 体积与页数 |
| 单账号密码遗忘/泄露 | 无法访问或隐私风险 | `pnpm recovery:owner` 清空凭据后凭 `SETUP_TOKEN` 重设（并轮换 Token）；强密码 + 限流 + 设备撤销；Cloudflare 账户开 2FA；不开放注册；明确 `authKey` 重放边界 |

---

## 10. 已确认决策与下一步

**v2.0 已落定、v3.0 继续有效：**

1. **产品名与主色**：产品名 `note`；主色为「暖金琥珀」；完整 token 见 §4.1（浅色 `#9C5E12` / 深色 `#E6B566`，新增 `--line-strong`）。
2. **flomo HTML 导入放 P1**：纳入 M4 交付，不影响核心同步；先做纯文本 + 标签 + 时间的本地解析与去重，图片后补。
3. **不启用 Workers Paid**：全部运行在 Cloudflare 免费层（Worker 10ms CPU、D1 500MB、R2 10GB/月）；P0 不依赖 DO / Cron，方案中不保留任何依赖 Paid 能力的假设。
4. **多用户 = Bring Your Own Cloudflare**：每个使用者用自己的 Cloudflare 账号部署自己的实例；一个实例只有一个 owner，不共享数据、配额或站点。如果你说的「供其他用户使用」实际是指「一个共享网站让多人注册」，需要重做账号、隔离与配额设计，请告诉我，当前版本不按此展开。
5. **依赖采用经过核对的当前稳定版本**：React 19.3.1、TypeScript 7.1.x、Vite 8.4.x、Tailwind CSS 4.3.5、Tauri 2.13.x、Hono 5.0.3、Wrangler 4.176.x、Kysely 0.29.10、Vitest 5.1.2、Playwright 1.66.x、Zod 4.6.x、sqlite-wasm 3.55.0-build1（§5.3，2026-12-19 核对；**M0 当天以 `pnpm up --latest` 后提交的 lockfile 为准**）。

**v3.0 新增的设计决策（已在正文落实，请确认）：**

1. **去服务端派生数据**：D1 不再有 FTS5、`search_text`、`tags`、`note_tags`；搜索与标签只在本地（§5.1、§5.8、§6.1）。
2. **P0 去掉 Durable Objects 与 Cron**：实时通知作为 P1 可选增强，P0 用 15 秒可见时轮询 + 事件触发同步（§6.6）；每周逻辑备份改由客户端本地打包分片上传，维护改为鉴权后的 `POST /api/v1/maintenance/run`（§7）。
3. **同步默认小批量并自适应**：push ≤ 3 条 mutation、pull ≤ 50 条；上限由服务端 `limits` 下发；遇 1102 / 429 / 5xx 自动减半退避（§6.3、§5.10）。
4. **同步语义显式化**：`note_revisions` 主键作 CAS；`server_rev / dirty / local_edit_seq` 状态机（§6.8）；附件参与三方合并（并集优先）；物理清理后的迟到写返回 `gone` 并生成冲突副本；`changes` 永不裁剪、`notes.created_at` 时钟夹紧（§6.4–§6.6）。
5. **中文搜索改为确定性 CJK bigram 索引 + 精确后过滤**（§5.8）。
6. **桌面端本地模式 + 按 Worker origin 分库**（§5.5、§3.10）。
7. **协议版本化**：`/api/v1/*` + `X-Note-Protocol`，过旧返回 426（§5.7）。
8. **排期重估为 36–55 个工作日**，M0 从「骨架」改为「关键路径验证」并放在一切功能之前（§9.1）。

**下一步：** 确认以上决策无误后从 M0 开始，顺序不要变：

1. 建 monorepo 骨架、**Agent 上下文层**（根/包 `AGENTS.md`、`docs/README.md`、任务卡与 ADR、`pnpm verify` 骨架，见《Agent 协作开发与可持续迭代架构》（`docs/architecture/agent-iteration.md`）§9）与 `pnpm selfhost` 最小脚本，在**真实免费 Cloudflare 账号**上测 `push 3 / pull 50`、登录、附件 PUT 的 CPU 与查询数（依据：D1 执行计入 Worker CPU；若超 6ms 就降到 2/30 或 1/20，不改协议）；
2. 测 `sqlite-wasm` sahpool 的容量/扩容/配额不足/多标签接管（Chrome、Safari 17、Firefox），以及 Rust `LocalDb` 契约测试骨架；
3. 打通垂直切片：输入 → 本地库 → FTS 搜索 → 导出；然后才进入 M1 本地核心、M2 同步。

M0 报告应包含：实测 CPU 表、确定的批量上限（写入服务端 `limits` 默认值）、sahpool 容量上限与扩容策略、已知风险清单。完整审查依据见《Note-方案审查意见-v2.md》。

---

## 资料来源

[1] flomo 101 · 设计哲学：https://help.flomoapp.com/about-us/about-us/design-concept.html
[2] flomo 101 · flomo 的源起：https://help.flomoapp.com/about-us/flomo-origin.html
[3] flomo 101 · 快速记录（含「不会做的记录功能」）：https://help.flomoapp.com/basic/quick-input.html
[4] Cloudflare D1 · Limits：https://developers.cloudflare.com/d1/platform/limits/
[5] SQLite · FTS5（本地全文索引语法；v3.0 起 D1 不再使用 FTS5）：https://www.sqlite.org/fts5.html
[6] Cloudflare Durable Objects · What are Durable Objects（v3.0 起仅 P1 可选实时通知使用）：https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/
[7] SQLite · WASM Persistent Storage Options（OPFS）：https://www.sqlite.org/wasm/doc/trunk/persistence.md
[8] Cloudflare D1 · Query D1（batch 事务与条件原子更新）：https://developers.cloudflare.com/d1/best-practices/query-d1/
[9] Cloudflare D1 · Pricing（免费计划行读写额度、Time Travel、2026-10-30 起的限额说明）：https://developers.cloudflare.com/d1/platform/pricing/
[10] Cloudflare R2 · Pricing（免费额度与出站免费）：https://developers.cloudflare.com/r2/pricing/
[11] Cloudflare Workers · Limits（免费版 10ms CPU、10 万请求/天、Cron 限制）：https://developers.cloudflare.com/workers/platform/limits/
[12] Cloudflare Durable Objects · Pricing（免费计划与 SQLite 后端）：https://developers.cloudflare.com/durable-objects/platform/pricing
[13] Cloudflare Workers · Pricing（静态资源请求免费不限量）：https://developers.cloudflare.com/workers/platform/pricing
[14] TypeScript · Announcing TypeScript 7.0（原生编译器）：https://devblogs.microsoft.com/typescript/
[15] React · Versions：https://react.dev/versions
[16] Vite · Announcing Vite 8.4（Rolldown）：https://vite.dev/blog/announcing-vite8-4
[17] Tauri · Releases（2.13）：https://tauri.app/release/tauri/
[18] Tailwind CSS · v4.3 发布公告：https://tailwindcss.com/blog/tailwindcss-v4-3
[19] npm 版本页（2026-12-19 查询 `latest`；设计稿只记录核对结果，补丁号以 M0 当天 `pnpm up --latest` 后的 lockfile 为准）：Hono https://www.npmjs.com/package/hono 、Kysely https://www.npmjs.com/package/kysely 、Zod https://www.npmjs.com/package/zod 、Vitest https://www.npmjs.com/package/vitest 、Playwright https://www.npmjs.com/package/@playwright/test 、Wrangler https://www.npmjs.com/package/wrangler 、@cloudflare/vitest-plugin https://www.npmjs.com/package/@cloudflare/vitest-plugin 、@sqlite.org/sqlite-wasm https://www.npmjs.com/package/@sqlite.org/sqlite-wasm
[20] Cloudflare Durable Objects · Limits（每调用 CPU 限制与 Worker 相同，P1 参考）：https://developers.cloudflare.com/durable-objects/platform/limits/
[21] W3C · WCAG 2.2 Understanding 1.4.11 Non-text Contrast（控件边界 ≥ 3:1 的依据）：https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html

> 事实核对日期：2026-12-19。Cloudflare 免费额度、CPU 计量口径（D1 执行与序列化计入 Worker CPU）与 npm 版本均按当日官方文档 / registry 核对；免费层政策可能变化，上线前与 M0 当天各复核一次。审查发现与逐条对照见《Note-方案审查意见-v2.md》。
> （注：部分内容由豆包 AI 生成）