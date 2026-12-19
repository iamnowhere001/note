# Notebook 产品与技术设计方案

> 一个复刻 flomo 产品哲学的本地优先卡片笔记：macOS + Web，单人自用，Cloudflare 云存储与多端同步，不做 AI。
>
> 版本：v1.0 · 2026-12-19 · 工作名：Notebook（正式名称上线前自定）

---

## 0. 一页结论

**产品主张：** 不做「第二大脑」，只做一张安静的书桌。把「记下来 → 以后找得到 → 愿意回头看」这一条回路做到极致，其余一律克制。

**方案要点**

| 维度 | 决定 |
|---|---|
| 端 | macOS（Tauri 2）+ Web（响应式 SPA，可安装为 PWA）；首发不做原生 iOS/Android |
| 体验核心 | 单输入框、无标题、纯文本 + `#标签` + 图片条；全局快捷键、菜单栏快捷记录 |
| 数据策略 | 本地优先：Tauri 用本机 SQLite，Web 用 SQLite WASM + OPFS，断网可完整读写 |
| 云端 | Cloudflare Worker（API + 静态资源）、D1（主库 + FTS5）、R2（图片与备份）、Durable Object（仅做实时通知） |
| 同步 | 追加式变更日志 + 服务端游标；卡片级乐观并发；三方合并，合不干净就保留「冲突副本」，绝不静默丢内容 |
| 明确不做 | 标题/文件夹、Markdown/LaTeX/富文本、双向链接图谱、待办/日历、协作/分享、收藏剪藏、AI、签到徽章 |
| 成本 | 免费额度足够个人使用；建议 Workers Paid（$5/月）换取 30 天 D1 时间旅行与更高配额，可选 |
| 最大风险 | 中国大陆访问 Cloudflare 的网络质量不稳定；用本地优先 + 后台同步把影响降到「同步慢」，而不是「记不了」 |

**三条不可妥协**

1. **记录不被网络阻塞**：点发送即落本地库，界面立刻出现。
2. **内容不被静默丢弃**：任何同步冲突都保留双方内容，回收站保留 30 天。
3. **不替用户做整理**：没有必填分类、没有自动标签、没有未经请求的「智能」建议。

**与 flomo 的关系：** 只学习其产品哲学与交互范式，不复制品牌名、Logo、插画、文案或像素级视觉。参考边界见文末资料来源。

---

## 1. 产品哲学：flomo 真正值得复刻的是什么

flomo 的公开设计理念里，有几句几乎可以直接当作本项目的宪法：拒绝做完美的产品；尽量少地设计；尽量少的颜色和个性；尽量少的有 ego，「做好一个安静的容器」[1]。它的源起也明确说，大多数工具在解决「如何写文档、如何整理知识」，但真正缺的是「更多记录与更多有效思考」[2]。

把这些翻译成可执行的设计约束：

| 设计法则 | flomo 的启发 | Notebook 的具体做法 |
|---|---|---|
| 1. 输入先于整理 | 像聊天窗口一样记录，不思考标题和排版，控制单条长度以降低压力[2][3] | 打开即输入；无标题、无分类必填；`Enter` 换行、`⌘ + Enter` 发送；草稿自动保存；发送后焦点留在输入框 |
| 2. 一张卡片只放一个想法 | 拒绝 Markdown、LaTeX、图文混排、自定义标题等排版功能，保持朴素[3] | 纯文本 + 文内 `#标签` + 文末图片条；不渲染 Markdown；2000 字软提示、10000 字硬上限 |
| 3. 结构从标签里长出来 | 不做文件夹，用 `#标签` 和层级标签形成可生长的结构[2] | 输入 `#` 即补全；`#父/子` 最多 4 层；标签可重命名、合并；支持无标签筛选 |
| 4. 记录的价值在回顾 | 每日回顾、随机漫步、热力图；量化反馈但不做分享和签到激励[2] | 每日回顾（确定性算法，无 AI）、随机漫步、热力图与统计；不展示「连续中断」的惩罚 |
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
| AI 摘要、语义搜索、相关笔记、AI 标签、对话 | 本期明确排除；「相关」交给随机与人的联想 |
| 网页剪藏、批量收藏、导入外部文章 | 收藏不等于理解；只保留「迁移自己已有卡片」的导入器 |
| 签到、徽章、排行榜、连续天数惩罚 | 用外部奖励扭曲记录动机；只做温和的积累可视化 |

### 1.2 自用产品的验收问题

不设增长指标，只问三个问题：

- **3 秒内能不能记下？** 从按快捷键到光标进入输入框，热身状态下目标 < 200ms；从发送到卡片出现 < 50ms。
- **一个月后愿不愿意回看？** 每日回顾默认 5 张，读完不超过 3 分钟；换一批不重复刷屏。
- **换设备会不会丢？** 离线改、删、加图后联网，两台设备最终一致；任何冲突都能找回双方内容。

---

## 2. 用户与典型场景

只有一位用户：项目所有者。设备通常是 MacBook Air + 浏览器（本机或另一台电脑）+ 手机浏览器应急访问；同一时间同一账号，不做多租户。

| 场景 | 用户动作 | 设计回应 | 成功信号 |
|---|---|---|---|
| 读书/看文章时有想法 | 按 `⌘ ⇧ Space` 呼出快捷记录，写两句，`⌘ Enter` 关闭 | 菜单栏常驻 + 无边框小窗；保留草稿；发送后短暂显示「已记下」再收起 | 全程不打开主窗口，不打断阅读 |
| 在另一台电脑上 | 打开 Web 版，登录 | 自动增量同步；新设备显示首次同步进度，不阻塞阅读已同步部分 | 登录后 10 秒内看到最近卡片 |
| 晚上想翻旧账 | 点「每日回顾」 | 每天固定 5 张 7 天前的旧卡片；可「换一批」；可按标签限定范围 | 3 分钟内看完，不焦虑 |
| 只记得一个词 | `⌘ K` 搜索，或点标签 | 本地全文 + 标签 + 日期筛选；中文 1–2 字也能搜到 | 输入后 100ms 内出结果 |
| 没网 | 照常记录、编辑、打标签、加图 | 全部写本地；顶栏只显示「离线 · 2 条待同步」，不弹错 | 联网后自动补齐，无需手动处理 |
| 两台设备改了同一张卡片 | 例如 Mac 离线改了一半，Web 又改了 | 能自动三方合并就合并；合不干净就保留冲突副本并轻提示 | 两张内容都在，用户可自行合并/删除 |

---

## 3. 信息架构与关键界面

### 3.1 路由

| 路由 | 页面 | 说明 |
|---|---|---|
| `/` | 全部卡片 | 主时间线；顶部输入框；置顶区；按天分组 |
| `/review` | 每日回顾 | 当天旧卡片组；换一批；进入标签范围设置 |
| `/random` | 随机漫步 | 单张卡片居中，随机翻看，可限定标签 |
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
│ Notebook        ⌘K   │  此刻在想什么？                                 │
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
- `Enter` 换行，`⌘ Enter` 发送；输入法组合期间（`compositionstart` 到 `compositionend`）不触发发送与标签补全。
- 空白内容不发送；只有图片也可以发送。
- 发送即写入本地库并乐观插入时间线；清空输入框，焦点留在原处；不弹成功弹窗，只在快捷小窗里显示 600ms「已记下」。
- 草稿按入口分别保存（主输入框 / 快捷小窗），重启或崩溃后可恢复。
- 输入 `#` 且前一个字符是行首、空白或左括号时，弹出标签补全（最近使用 + 前缀匹配 + 「创建新标签」）；上下键选择，`Enter` 接受，`Esc` 关闭。不会自动贴标签。
- 粘贴图片或拖入图片直接进入附件条；最多 9 张；粘贴大段富文本只取纯文本，不保留样式。
- 字符数：2000 字时显示轻提示「这张卡片有点长了，要不要拆成两张？」，不阻止发送；10000 字硬上限。

**标签解析规则**

- 起始：行首或空白、`(`、`（`、`，`、`。` 之后的 `#`；URL 片段（前面紧挨非空白字符）不算。
- 主体：Unicode 字母、数字、汉字、`_`、`-`、`/`；遇到空白或标点结束；最多 4 层、32 字。
- `#` 后紧跟空白不算标签；重复标签在数据库中只记一次，展示保留首次写法。
- 展示时标签为强调色文字，不套胶囊底色；点击即进入标签页。编辑时始终显示原始文本。

### 3.4 卡片（Memo）

**结构**：时间（`16:32`，悬停显示完整日期）→ 正文 → 标签（正文内高亮）→ 图片条（1 张最大 420px 宽；2–4 张两列；5–9 张三列）→ 悬停操作（置顶、编辑、删除、复制链接）。卡片之间用 `1px` 细线分隔，不用阴影盒子。

**规则**

- 按 `created_at` 倒序；按本地日期分组（今天 / 昨天 / 12月17日 周三）；滚动时日期吸顶，但样式极轻。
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

中文搜索方案见 §5.8。关键点：不依赖分词服务，用 `Intl.Segmenter` 生成 `search_text`，FTS5 索引；少于 2 个字符或 FTS 无结果时回退 `LIKE` 子串扫描。个人数据量（1–5 万张卡片）下足够快。

### 3.6 每日回顾（无 AI）

- 默认每天 5 张；范围默认「全部」，可限定某个标签；卡片需创建于 7 天前，且未删除。
- **确定性选卡**：对每张候选卡片计算 `hash(noteId + ":" + userId + ":" + 本地日期)`（64 位整数），取哈希最小的 N 张。同一天、同一批数据下，各设备得到的回顾组一致；当天新写的卡片不进入池子，所以结果稳定。
- 「换一批」：本地盐值 +1 后按同一算法重选，仅影响本机当天；不写回服务器。若候选不足 N 张，就展示现有的。
- 页面：标题「今天的回顾」+ 日期 + 卡片列表；每张卡片可点击定位到原时间线；底部「换一批」与「范围设置」。没有点赞、连续天数、分享。
- 提醒：设置一个本地时间；应用运行时到点发系统通知；未运行时在下次启动后以一条轻提示出现。Web 端仅在页面打开时提醒。不做服务端推送（避免引入邮件/微信/推送服务）。
- 不做「相关笔记」「主题聚合」等任何 AI 或伪 AI 功能。

### 3.7 随机漫步

单张旧卡片居中显示，顶部「随机漫步 · 全部」或「随机漫步 · #读书」，底部「下一条」「回到时间线」。本地维护最近 20 条已展示 ID，避免短期重复；均匀随机，不做「热门」加权。它是没有算法推荐的「旧地重游」。

### 3.8 统计

- 顶部三个数字：卡片总数、总字数（去空白后的字符数）、记录天数（至少写过一张卡片的自然日数，不强调连续）。
- 热力图：最近 365 天，按本地日期聚合；5 档：0、1–2、3–4、5–7、8+ 张；颜色为强调色不同透明度。
- 月度趋势：最近 12 个月柱状图；标签分布：前 8 个标签的卡片数与占比条；点击跳转对应标签页。
- 不展示「你已超过 87% 的用户」这类比较数据。

### 3.9 快捷记录（macOS 专属）

- 菜单栏图标 + 全局快捷键 `⌘ ⇧ Space` 呼出/收起无边框小窗（约 420 × 260），位于鼠标所在屏幕的右上角；失焦自动隐藏但保留草稿。
- 小窗内是同款输入框的紧凑版：文本域、标签、图片、发送。`⌘ Enter` 发送并收起，`Esc` 收起。
- 发送后主窗口若打开，通过本地事件总线立即刷新；无需等待同步。
- URL Scheme：`notebook://capture?text=...`，打开小窗并预填文本；供 Shortcuts / Alfred / Raycast 一类工具调用（P1 可加个人 API Token）。

### 3.10 设置

- **外观**：浅色 / 深色 / 跟随系统。
- **快捷键**：显示与修改全局快捷键（冲突检测）。
- **同步与设备**：当前同步状态、最近同步时间、设备列表（名称、平台、最后同步、撤销会话）、「立即同步」。
- **回顾**：范围标签、每日数量（3/5/7）、提醒时间、最短卡片年龄（3/7/30 天）。
- **数据**：导出全部（ZIP）；导入 Notebook 备份；导入 flomo HTML 导出包（P1）；清空本地缓存（不删除云端，需重新拉取）。
- **账号**：修改密码、退出登录、删除云端数据（二次确认，输入 `DELETE`）。

### 3.11 状态与文案

| 状态 | 表现 |
|---|---|
| 离线 | 顶栏一个细小的「离线 · 2 条待同步」文本，不弹窗、不打断输入 |
| 同步中 | 图标轻微旋转；不显示百分比（首次同步除外） |
| 首次同步 | 主区域显示进度「正在同步 1,240 / 5,400」，已同步的卡片可立即浏览 |
| 首次使用 | 「这里还很安静。写下第一张卡片，它会留在这里。」输入框聚焦 |
| 搜索为空 | 「没有找到。试试更短的关键词，或只搜一个标签。」 |
| 回顾无候选 | 「还没有足够旧的卡片。过几天再来看看。」 |
| 同步冲突 | 卡片顶部一行轻提示：「另一台设备也修改过这张卡片。保留了冲突副本，去查看。」 |
| 错误 | 明确说人话 + 一个下一步按钮；不显示错误码堆栈（设置页可复制诊断信息） |

---

## 4. 视觉与交互规范

### 4.1 色彩

不是照搬 flomo 的绿色，而是自建一套「纸与墨」的安静色板：暖白纸面、近黑墨色、唯一强调色「竹青」。

| Token | 浅色 | 深色 | 用途 |
|---|---|---|---|
| `--bg` | `#F7F6F2` | `#131513` | 应用背景（纸面） |
| `--surface` | `#FFFFFF` | `#1C1F1C` | 输入框、浮层、弹窗 |
| `--ink` | `#1E2421` | `#E9ECE6` | 正文主色 |
| `--ink-muted` | `#6C746E` | `#98A19A` | 时间、说明文字 |
| `--line` | `#E6E3DB` | `#2B302B` | 分隔线、输入框描边 |
| `--accent` | `#2F6B57` | `#84B8A2` | 标签、主按钮、热力图 |
| `--accent-soft` | `#E6EFEA` | `#203029` | 选中态、标签悬停底色 |
| `--danger` | `#B4533C` | `#E08A76` | 仅用于永久删除，不做提醒红点 |

- 强调色只出现在：发送按钮、标签文字、当前导航项、热力图、焦点环。其余全部是墨色与灰阶。
- 不使用渐变、玻璃拟态、彩色卡片背景；图片本身提供色彩即可。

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

- 所有可交互元素有可见焦点环（`2px` 强调色外扩 `2px`）；对比度正文 ≥ 7:1，次要文字 ≥ 4.5:1。
- 时间线使用语义化列表；新卡片插入通过 `aria-live="polite"` 告知读屏「已记录」。
- 触屏 Web：点击区域 ≥ 44px；底部悬浮「＋」打开底部抽屉输入，侧栏为抽屉。

---

## 5. 技术架构

### 5.1 原则

1. **本地数据库是 UI 的唯一数据源。** 界面永远读本地，不直接读服务器；同步引擎在后台搬运。
2. **三种 SQLite，一套逻辑结构。** Tauri 本机 SQLite、浏览器 SQLite WASM、Cloudflare D1 使用同一套表结构与查询语义；FTS 索引是派生数据，可随时重建。
3. **服务端只做四件事：** 鉴权、同步中继与冲突裁决、图片存储、备份。实时通知是增强项，不参与正确性。
4. **能不用分布式系统就不用。** 单用户、卡片粒度、不需要 CRDT；冲突用「三方合并 + 保留副本」解决。

### 5.2 总体拓扑

```text
┌────────────── Tauri macOS ──────────────┐      ┌──────────── Web ─────────────┐
│ React UI  ←  TS core（标签/搜索/回顾）   │      │ React UI ← TS core           │
│        ↕ LocalDb 接口（invoke）          │      │        ↕ LocalDb 接口（RPC）  │
│ Rust：rusqlite（单写者）+ 附件文件 + Keychain │      │ Worker：sqlite-wasm + OPFS   │
│        附件缓存（AppData）                │      │        附件缓存（OPFS）       │
└──────────────────┬──────────────────────┘      └──────────────┬───────────────┘
                   │       HTTPS：/api/sync、/api/files、WS       │
                   └──────────────────────┬──────────────────────┘
                                          ▼
                         Cloudflare Worker（Hono + 静态资源）
                    ┌─────────────────────┼─────────────────────┐
                    ▼                     ▼                     ▼
                   D1                    R2              Durable Object
         notes / changes / FTS5     images / thumbs /     UserSyncHub（单用户）
                                   backups              仅广播「有新游标」，不存业务数据
```

### 5.3 技术选型

| 层 | 选择 | 理由 |
|---|---|---|
| 桌面壳 | Tauri 2 + Rust | 体积小、内存低；需要 SQLite、全局快捷键、托盘、Keychain 等系统能力 |
| 前端 | React 19 + TypeScript（strict）+ Vite + Tailwind CSS v4 | 生态成熟；Tailwind 用 CSS 变量定义 §4 的 token，桌面与 Web 共用 preset |
| 路由 / 状态 | React Router（或 TanStack Router）+ Zustand（仅 UI 状态）+ 自定义 `useLiveQuery` | 数据以本地库为准，不把服务器当 Query Cache；本地事务提交后通知订阅者刷新 |
| 本地 SQL | Kysely + 原生 SQL（迁移为手写 `.sql`） | 同一查询构建器可接 Tauri 连接与 WASM/D1 方言；FTS5 用原生 SQL 更直接 |
| 校验 | Zod（API 入参、导入导出、变更 payload） | shared schema 同时给 Worker 与客户端 |
| API | Hono on Cloudflare Workers | 轻、路由直观；与 Worker 绑定配合好 |
| 测试 | Vitest（core/合并/协议）+ Playwright（Web）+ Rust 单测 | 同步冲突与导入导出必须自动化；Tauri 的 macOS 壳做冒烟清单 |
| 工程 | pnpm workspace + Turborepo + GitHub Actions | 单仓库多包；CI 跑类型检查、单测、Web 构建、Worker 部署预检 |

### 5.4 单仓库结构

```text
notebook/
├─ apps/
│  ├─ desktop/                 # Tauri 2 壳 + React 入口
│  │  ├─ src/                  # 前端入口，复用 packages/ui
│  │  └─ src-tauri/            # Rust: db actor、attachments、keychain、tray、shortcut
│  ├─ web/                     # React SPA + sqlite-wasm worker
│  └─ worker/                  # Hono API + D1 迁移 + DO 类 + 静态资源
├─ packages/
│  ├─ core/                    # 领域模型、标签解析、search_text、每日回顾、diff3、日期
│  ├─ db/                      # 逻辑 schema、迁移 SQL、本地仓库、Kysely 类型
│  ├─ sync/                    # 同步状态机、push/pull、冲突应用（纯 TS，可单测）
│  └─ ui/                      # 组件、Tailwind preset、图标封装
├─ tests/
│  ├─ fixtures/                # 多设备同步场景、flomo 导出样例（脱敏）
│  └─ e2e/
└─ wrangler.toml
```

### 5.5 macOS（Tauri）实现要点

- **SQLite 由 Rust 单写者持有**：`rusqlite`（bundled，启用 FTS5）放在一个 actor 中；JS 只通过 `db_query` / `db_exec` / `db_batch`（后两者支持事务）调用。避免 `tauri-plugin-sql` 连接池下跨调用事务语义不清的问题。WAL 模式、`foreign_keys=ON`、`busy_timeout=5000`。
- **数据库位置**：`~/Library/Application Support/<bundle-id>/notebook.db`；迁移按 `PRAGMA user_version` 顺序执行，启动时先备份一份 `.bak` 再升级。
- **附件**：`attachments/orig/<id>`、`attachments/thumb/<id>.webp`、`attachments/outbox/<id>`；上传成功后把 outbox 移入 orig。Rust 用 `image` crate 生成 480px 缩略图并剥离 EXIF；Web 用 `createImageBitmap` + `OffscreenCanvas`。
- **系统集成**：托盘左键切换快捷记录窗；`tauri-plugin-global-shortcut` 注册 `⌘ ⇧ Space`；无边框小窗 `decorations:false`、`alwaysOnTop:true`、失焦隐藏；`tauri-plugin-deep-link` 处理 `notebook://`。
- **凭据**：会话 Token 存 macOS Keychain（Rust `security` 或 `keyring` crate），内存中只留当前 Token；Web 不接触 Token（HttpOnly Cookie）。
- **发布**：个人自用阶段只需本地 `pnpm tauri build` 产出 DMG，无需 Apple Developer 签名；系统提示「未验证开发者」时右键打开。自动更新（签名 + updater）放 P2。

### 5.6 Web 实现要点

- **专用 Worker 持有 SQLite**：官方 `@sqlite.org/sqlite-wasm` 在 Web Worker 中运行，使用 OPFS 的 `opfs-sahpool` VFS（不要求 COOP/COEP 跨源隔离），数据库文件持久化在浏览器源私有文件系统[7]。
- **多标签页**：用 Web Locks 选出唯一「主标签页」打开数据库；其他标签页通过 `BroadcastChannel` 把查询/事务 RPC 给主标签页。主标签页关闭后，等待锁的其他标签页接管并重新打开数据库（最多延迟 500ms 提示「正在接管本地数据」）。
- **兼容性**：要求支持 OPFS 同步访问句柄的现代浏览器（Chrome/Edge 108+、Firefox 111+、Safari 17+）。不满足时显示明确的升级提示，不静默降级成「在线文档」导致体验分裂。
- **静态资源**：与 Worker 同源部署（Workers Static Assets），`/api/*` 走 Worker，其余走 SPA fallback；同源避免 CORS 与第三方 Cookie 问题；CSP 允许 `worker-src 'self'` 与 `wasm-unsafe-eval`。
- **移动浏览器**：同一套响应式界面可用；首次加载后请求 `navigator.storage.persist()`。iOS 浏览器存储可能被系统回收，所以 P0 不承诺手机离线可靠；P1 再评估 PWA 安装与提示。
- **加载策略**：先渲染应用壳与登录/缓存界面，再懒加载 sqlite-wasm（约 1MB 级）并初始化；冷启动目标 < 2s（宽带）。

### 5.7 Cloudflare 资源

| 资源 | 绑定/名称 | 用途 | 备注 |
|---|---|---|---|
| Worker | `notebook-api` | API + 静态 Web + WebSocket 入口 | Hono；`/api/auth/login` 配 Cloudflare Rate Limiting 规则 |
| D1 | `notebook-db` | 主库：notes、changes、devices、sessions、FTS5 | FTS5 受 D1 支持[5]；单库 10GB（Paid）/500MB（Free）[4] |
| R2 | `notebook-files` | `orig/`、`thumb/`、`backups/` | 图片无公开读；Worker 鉴权后流式返回；免费 10GB·月、出站免费[10] |
| Durable Object | `UserSyncHub` | 每用户一个实例，仅维护 WebSocket 连接并广播游标 | 不存业务数据；使用 Hibernatable WebSockets[6]；丢失只影响实时性，不影响同步 |
| Cron Trigger | 每周一次 | 生成逻辑备份到 R2；清理孤儿图片 | 备份为 JSONL+gzip，不依赖 D1 导出虚拟表 |

**API 一览**

| 方法 | 路径 | 说明 |
|---|---|---|
| `POST` | `/api/auth/setup` | 首次初始化，校验 `SETUP_TOKEN`，创建唯一账号，随后永久关闭 |
| `POST` | `/api/auth/login` | 邮箱 + 密码；Web 由 Worker 写 `HttpOnly; Secure; SameSite=Lax` Cookie；桌面客户端返回 Token 存 Keychain |
| `POST` | `/api/auth/logout` | 撤销当前会话 |
| `GET` | `/api/me` | 当前账号与设备信息 |
| `POST` | `/api/sync/push` | 批量提交本地变更（每批 ≤ 50 张卡片） |
| `GET` | `/api/sync/pull?after=<seq>&limit=500` | 拉取游标之后的变更 |
| `PUT` | `/api/files/:attachmentId?kind=orig\|thumb` | 上传原图/缩略图；要求 `X-Content-SHA256`，服务端校验 |
| `GET` | `/api/files/:attachmentId?kind=orig\|thumb` | 鉴权下载；支持 `ETag` 与浏览器缓存 |
| `POST` | `/api/realtime/ticket` | 换取 60 秒有效 WebSocket 票据 |
| `GET` | `/api/realtime?ticket=...` | 升级 WebSocket，转发到 `UserSyncHub` |
| `GET` / `DELETE` | `/api/devices`、`/api/devices/:id` | 设备列表与撤销会话 |
| `POST` | `/api/account/password` | 修改密码并撤销其他会话 |

**鉴权（单账号、无邮件依赖）**

- 首次部署：`wrangler secret put SETUP_TOKEN`，打开 `/setup` 输入 Token 与邮箱/密码（≥ 12 位）；成功后服务端拒绝再次 setup。
- 密码：Argon2id（`hash-wasm`，随机盐）；会话 Token 为 256 位随机数，D1 只存 SHA-256 哈希。
- 会话：90 天滚动过期；每次写请求校验设备未被撤销；Web 端校验 `Origin`。
- 忘记密码：不依赖邮件，提供本地运维脚本 `pnpm recovery:owner`，用 Wrangler 调 D1 重置密码哈希并撤销全部会话。
- 登录限流：Cloudflare Rate Limiting 规则（如同 IP 5 次/分钟），失败响应统一为「邮箱或密码不正确」。
- 不引入 Cloudflare Access：个人自用无需额外身份层，也避免 Tauri 端登录流程复杂化。

### 5.8 全文搜索

- 写入/更新卡片时生成 `search_text`：规范化（NFKC、转小写）→ 把标签中的 `/` 拆成空格 → 用 `Intl.Segmenter` 按词切分并以空格连接。中文词被切成独立 token，英文按词切分；1–2 字的词也能成为 token。
- D1 与本地都建 FTS5 表（`unicode61 remove_diacritics 2`），索引 `search_text`；查询用同一套分词逻辑生成 `"词"* AND "词"*`，按 `bm25()` 排序，时间倒序作次序。
- 兜底：查询去空白后少于 2 个字符，或 FTS 结果为空时，使用 `content LIKE '%q%' ESCAPE '\'`（转义 `%`、`_`、`\`）；个人数据量下可接受。标签条件走 `note_tags` 关系表。
- FTS 表是派生数据：启动时若缺失或版本变化，可从 `notes` 全量重建；不进入备份，不参与同步。

### 5.9 图片与附件

- 允许 JPEG / PNG / WebP / GIF；每条卡片最多 9 张；单张压缩前 ≤ 20MB、压缩后 ≤ 10MB。
- 客户端发送前：长边缩放到 2560px（小图不放大）、移除 EXIF/GPS、生成 480px 缩略图；原名不保留，不展示文件名。
- **先传文件、再推卡片**：附件有客户端生成的 UUIDv7 与 SHA-256；`PUT /api/files/:id` 幂等（同 ID 同哈希返回 204，不同哈希返回 409）。R2 key：`u/owner/a/<id>/orig`、`.../thumb.webp`。
- 卡片变更 payload 只带附件元数据数组（id、mime、bytes、width、height、sha256），不带二进制。任一张图片未上传成功，该卡片保持待同步，避免其他设备看到「有卡片无图」。
- 其他设备拉到变更后，先显示占位框，再按 `GET /api/files/:id?kind=thumb` 懒加载并写入本地缓存；点开灯箱才取原图。本地缓存按 SHA-256 命名，LRU 上限 2GB（Tauri 可在设置里清理）。
- 孤儿文件：每周 Cron 删除 R2 中超过 7 天未被任何未删除/回收站卡片引用的对象。

---

## 6. 数据模型与同步协议

### 6.1 D1 核心表（SQLite 方言）

```sql
-- 单账号：表里只允许一行
CREATE TABLE account (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE notes (
  id            TEXT PRIMARY KEY,          -- UUIDv7，客户端生成
  user_id       TEXT NOT NULL DEFAULT 'owner',
  content       TEXT NOT NULL,             -- 原始纯文本（含 #标签）
  search_text   TEXT NOT NULL DEFAULT '',  -- 派生的分词文本
  created_at    INTEGER NOT NULL,          -- 用户写下它的时间（UTC 毫秒）
  updated_at    INTEGER NOT NULL,          -- 服务端接受变更的时间
  pinned        INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  deleted_at    INTEGER,                   -- 软删除；NULL 表示正常
  conflict_of   TEXT,                      -- 冲突副本指向原卡片；正常为 NULL
  rev           INTEGER NOT NULL DEFAULT 1,
  last_device_id TEXT NOT NULL
);
CREATE INDEX idx_notes_created ON notes(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notes_pinned  ON notes(pinned, created_at DESC) WHERE deleted_at IS NULL AND pinned = 1;

-- 每次被服务端接受的变更留一份快照，用于三方合并与误删找回
CREATE TABLE note_revisions (
  note_id    TEXT NOT NULL,
  rev        INTEGER NOT NULL,
  content    TEXT NOT NULL,
  pinned     INTEGER NOT NULL,
  deleted_at INTEGER,
  updated_at INTEGER NOT NULL,
  device_id  TEXT NOT NULL,
  PRIMARY KEY (note_id, rev)
);

-- 追加式变更日志：客户端游标的唯一来源
CREATE TABLE changes (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL DEFAULT 'owner',
  entity_type TEXT NOT NULL,               -- 'note' | 'setting'
  entity_id   TEXT NOT NULL,
  op          TEXT NOT NULL,               -- 'upsert' | 'delete'
  rev         INTEGER NOT NULL,
  payload     TEXT NOT NULL,               -- JSON 快照（卡片字段 + 附件元数据）
  created_at  INTEGER NOT NULL,
  UNIQUE (entity_type, entity_id, rev)
);
CREATE INDEX idx_changes_user_seq ON changes(user_id, seq);

-- 幂等：同一 mutationId 重试直接返回上次结果，避免重复生成冲突副本
CREATE TABLE mutation_results (
  mutation_id   TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL DEFAULT 'owner',
  response_json TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE attachments (
  id         TEXT PRIMARY KEY,
  note_id    TEXT NOT NULL,
  user_id    TEXT NOT NULL DEFAULT 'owner',
  r2_key     TEXT NOT NULL,
  mime       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  width      INTEGER,
  height     INTEGER,
  sha256     TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_attachments_note ON attachments(note_id);

-- 标签是内容的派生物；服务端存一份用于筛选和校验，重命名时同步改写 notes.content
CREATE TABLE tags (
  id       TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL DEFAULT 'owner',
  name     TEXT NOT NULL,
  name_key TEXT NOT NULL,                  -- NFKC + 小写，用于大小写不敏感去重
  UNIQUE (user_id, name_key)
);
CREATE TABLE note_tags (
  note_id  TEXT NOT NULL,
  tag_id   TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (note_id, tag_id)
);
CREATE INDEX idx_note_tags_tag ON note_tags(tag_id, note_id);

CREATE TABLE settings (
  user_id    TEXT PRIMARY KEY DEFAULT 'owner',
  value_json TEXT NOT NULL,                -- 回顾偏好等需要跨设备一致的设置
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL DEFAULT 'owner',
  name         TEXT NOT NULL,
  platform     TEXT NOT NULL,              -- macos | web
  last_seen_at INTEGER,
  last_cursor  INTEGER NOT NULL DEFAULT 0,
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
  revoked_at   INTEGER
);

CREATE VIRTUAL TABLE notes_fts USING fts5(
  note_id UNINDEXED, search_text,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

本地 SQLite 使用完全相同的 `notes` / `note_revisions` / `note_tags` / `tags` / `attachments` / `notes_fts` 结构，另加同步专用列与表：

- `notes.local_dirty INTEGER`、`notes.base_rev INTEGER`（只存在于本地；同步确认后清零/更新）。
- `local_meta(key, value)`：`last_cursor`、`device_id`、`schema_version`、`review_salt_<date>`。
- `drafts(key, content, updated_at)`：主输入框与快捷小窗草稿。
- `review_seen(note_id, shown_on)`（可选，仅用于本地回顾去重，不参与同步）。

### 6.2 为什么不用 CRDT

- 单作者、卡片独立、几乎不存在「两人同时编辑同一段」；Yjs/Automerge 带来的二进制存储、调试成本与历史膨胀不划算。
- 用户对「合并结果」的理解成本高于「保留两份」：一张卡冲突时，明确给出冲突副本，比字符级乱序合并更可预期。
- 将来若要多人协作或块级同时编辑，再引入 CRDT；数据模型中的 ID 与变更日志可平滑迁移。

### 6.3 推送（push）

客户端把本地待同步变更按 `noteId` 聚合（同一卡片只发最新状态），每批最多 50 条；每条携带 `mutationId`（UUIDv7）、`noteId`、`baseRev`、payload 与 `clientAt`。`baseRev=0` 表示本地新卡片。

```json
{
  "deviceId": "dev_...",
  "cursor": 1024,
  "mutations": [{
    "mutationId": "019...",
    "type": "note.put",
    "noteId": "019...",
    "baseRev": 3,
    "payload": {
      "content": "读书时看到的一句话…… #读书/认知",
      "createdAt": 1766100000000,
      "pinned": false,
      "deletedAt": null,
      "conflictOf": null,
      "attachments": [{"id": "019...", "mime": "image/jpeg", "bytes": 182344,
                       "width": 1280, "height": 960, "sha256": "..."}]
    },
    "clientAt": 1766100123456
  }]
}
```

服务端对每条 mutation 在 **一个 D1 `batch()` 事务**中完成：校验 → 条件写入 `notes`（`WHERE id=? AND rev=?` 实现乐观并发）→ 写 `note_revisions` → 写 `changes`（`RETURNING seq`）→ 写 `mutation_results`。D1 的 `batch()` 按顺序执行并原子提交[8]；个人单写者场景下不存在高并发争用。

响应按 mutation 返回 `applied` / `merged` / `conflict` / `duplicate` 及最终卡片快照与最新 `cursor`。写成功后 Worker 再尽力调用 `UserSyncHub.publish(cursor)`；通知失败不影响数据。

### 6.4 冲突裁决

设 `base = note_revisions[baseRev]`，`remote = notes[id]` 当前版本，`local = mutation.payload`。

| 情况 | 裁决 |
|---|---|
| 新卡片（`baseRev=0`）且 ID 不存在 | 创建，`rev=1`，接受 |
| 新卡片但 ID 已存在（重试） | 视为 `duplicate`，返回现有卡片；不重复创建 |
| `remote.rev == baseRev` | 直接接受，`rev+1` |
| 双方仅 `pinned` / `deletedAt` 变化，正文相同 | 字段级合并：正文取任一方，状态按「删除优先、置顶后写优先」 |
| 双方正文都变了，且能取到 `baseRev` 快照 | 服务端跑行级三方合并（`diff3`）：无冲突 → `merged`，`rev = max(remote.rev, baseRev)+1`；有冲突 → 保留远端为新 `rev`，另建**冲突副本**（新 ID、`conflict_of=原ID`、`rev=1`）保存本地完整内容 |
| 本地修改，但远端已删除 | 远端保持删除；另建一张**正常状态**的冲突副本保存本地内容，`conflict_of=原ID`，不丢修改 |
| 本地删除，远端正文有更新 | 以远端最新正文为准写入删除墓碑（`deleted_at` 更新，正文不退回旧版本），`rev = remote.rev+1`；内容仍在回收站 30 天，可恢复 |
| 双方都删除 | 幂等接受墓碑，`rev+1` |
| 取不到 `baseRev` 快照（被清理） | 不猜：保留远端，另建冲突副本 |

冲突副本在界面上有轻提示和「合并到原卡片 / 删除副本 / 保留两者」三个操作；合并动作本质上是用户编辑，不再自动裁决。

> 删除是软删除且进入回收站，所以「本地删除 + 远端更新」不会造成数据丢失；30 天足够个人发现误删。

### 6.5 拉取（pull）与本地应用

1. 客户端启动、网络恢复、本地变更防抖 800ms、每 30 秒（页面可见时）、收到 WebSocket 提示时触发同步；同一时刻只允许一个同步循环（互斥锁）。
2. 先 push 本地 dirty 变更，再 pull。若 push 遇到冲突，先应用服务端返回的卡片与冲突副本，再拉取。
3. pull 按 `seq > last_cursor` 分页取 `changes`（limit 500）。对每条 `note` 快照：
   - 本地无此卡片 → 插入，`local_dirty=0`；
   - 本地有且 `local_dirty=0` → 若 `incoming.rev >= local.rev` 则覆盖；
   - 本地有且 `local_dirty=1` → **不覆盖本地编辑**；若 `incoming.rev > local.rev` 立即触发 push，让服务端裁决；
   - `setting` 快照 → 仅在本地无未同步设置修改时覆盖。
4. 每页应用与 `last_cursor` 更新在同一个本地事务中提交；中途崩溃则从头拉该页，幂等。
5. 本地应用 `payload.content` 后重新解析标签、重建该卡片的 `search_text` 与 FTS 行。附件元数据入库，图片懒加载。

### 6.6 首次同步与实时

- 新设备：`last_cursor=0` 开始分页拉取全部 `changes`。由于 changes 是快照日志，同一卡片的多条历史会依次 upsert，最终得到最新状态；界面按页渐进显示。
- Durable Object 仅按 `userId` 分片保存 WebSocket 连接；客户端拿 60 秒票据连接，收到 `{type:"cursor", cursor}` 后调用 pull。每 30 秒的轮询是兜底，所以 DO 重启、休眠或通知丢失都不影响最终一致。
- 游标是全局自增 `seq`，按 `user_id` 过滤；D1 单库串行提交保证同一用户看到的 `seq` 顺序与提交顺序一致[4]。

### 6.7 同步边界测试（必须自动化）

| 场景 | 期望 |
|---|---|
| 同一 mutation 重试 3 次（网络超时） | 只产生 1 个版本、最多 1 个冲突副本 |
| 服务端已提交但响应丢失，客户端重试 | 返回 `duplicate` 与相同结果，不重复 |
| Mac 离线改正文，Web 在线改同一张正文 | 能合并则合并；不能则原卡片 + 冲突副本，两段文字都在 |
| Mac 离线改正文，Web 删除该卡片 | 回收站有远端最新内容；Mac 修改成为正常冲突副本 |
| Mac 离线删除，Web 改正文 | 卡片进回收站且正文为 Web 最新；恢复后内容完整 |
| 拉取期间用户正在编辑 | 本地 dirty 不被覆盖；push 后被正确裁决 |
| 首次同步到一半关 App | 重开后从最后提交页继续，无重复无丢失 |
| 本地库损坏/被删 | 重新登录全量拉回；图片懒加载 |
| 系统时钟错乱（改到 2030 年再改回） | `created_at` 只影响展示；同步顺序依赖 `rev` 与 `seq`，不依赖客户端时钟 |

---

## 7. 安全、隐私与备份

- **范围**：个人单账号，无公开注册；所有数据仅本人可见。不做端到端加密（E2EE）——它会破坏 Web 端全文搜索与跨设备恢复的简洁性，收益不匹配个人自用的威胁模型。极其敏感的内容不应放入本应用；本地依赖 FileVault，云端依赖 Cloudflare 账户安全（开启 2FA）。
- **传输与存储**：全站 HTTPS/WSS；D1 与 R2 由 Cloudflare 加密静态存储；本地 Token 仅存 macOS Keychain；Web Cookie 设置 `HttpOnly`、`Secure`、`SameSite=Lax`，并校验 `Origin`。
- **渲染安全**：React 默认转义；禁止 `dangerouslySetInnerHTML`；不渲染用户 HTML/Markdown；链接协议白名单（`http`、`https`）；图片只从自己的 Worker 域加载；SVG 不允许上传。
- **上传校验**：MIME 白名单 + 大小上限 + 服务端校验 `X-Content-SHA256`；R2 桶不公开，不允许直接列举。
- **CSP**：`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; connect-src 'self' wss://<domain>; frame-ancestors 'none'`。Tailwind 构建为独立 CSS，不放开 `unsafe-inline` 样式（确实需要的内联样式用 nonce 或 CSS 变量）。
- **备份**：
  1. D1 Time Travel：Free 7 天、Paid 30 天[4]；用于误操作/同步 Bug 的点恢复。
  2. 每周 Cron：把 `notes`、`note_revisions`、`settings`、`attachments` 元数据导出为 `backups/YYYY-MM-DD.jsonl.gz` 写入 R2，保留 12 份；FTS 不备份（可重建）。
  3. 用户自助导出：客户端从本地库直接打包 ZIP（不经过服务器）：`notes/YYYY-MM.md`（人类可读，含时间、正文、标签、图片相对路径）、`notes.json`（完整保真，用于恢复）、`attachments/`、`manifest.json`（schema 版本、导出时间、计数、校验和）。导出在本地完成，离线也可用。
  4. 每季度做一次恢复演练：从 R2 备份导入空库并核对卡片数/字数/附件数。
- **导入**：`notes.json` 可完整恢复；flomo HTML 导出包导入器（P1）只读取用户的导出文件，解析卡片时间、正文与标签，按「创建时间 + 内容哈希」去重，先预览再写入；HTML 结构变化时只跳过无法解析的条目并生成报告，不中断已有条目导入。
- **隐私**：不接第三方统计、广告、字体 CDN、错误上报 SDK；Worker 日志不记录正文、标签、图片内容。

---

## 8. 性能与质量目标

| 指标 | 目标 |
|---|---|
| 热启动到可输入（macOS） | < 800ms；全局快捷键呼出小窗到聚焦 < 200ms |
| 本地写入一张卡片 | < 50ms 内出现在时间线 |
| 搜索 2 字中文（2 万张卡片） | < 100ms；FTS 命中 < 20ms |
| 时间线滚动（1 万张卡片） | 60fps；虚拟列表只渲染视口 + 200px 缓冲 |
| 同步延迟（两端在线） | 通常 < 1.5s 看到对方变更；最差 30s 轮询兜底 |
| 首次同步 1 万张纯文本卡片 | 宽带下 < 20s；分页可读 |
| 安装包 / 首屏 | Tauri DMG < 25MB；Web 壳 JS（不含懒加载 wasm）< 250KB gzip |
| 可用性 | 断网完整可用；杀进程后草稿与待同步变更不丢 |

**测试重点**

- `packages/core`：标签解析（中英标点、URL、边界、层级上限）、搜索分词、每日回顾确定性、diff3 合并矩阵。
- `packages/sync`：§6.7 全部场景；用内存 SQLite 模拟多设备，故障注入（提交后断响应、拉取中途崩溃、乱序重试）。
- Worker：D1 迁移从空库与旧版本升级；条件更新并发（两个请求同 `baseRev`）；`mutationId` 幂等。
- Web：Playwright 覆盖记录→编辑→打标签→搜索→回顾→导出；另用一份已构建 Web 包对 Worker 做 E2E。
- macOS：Rust 单测（DB actor 事务、缩略图、Keychain）+ 手工冒烟清单（托盘、全局快捷键、失焦隐藏、深链、离线重启）。

---

## 9. 里程碑与成本

### 9.1 分阶段交付（单人 + AI 辅助估算，非承诺）

| 阶段 | 内容 | 退出标准 |
|---|---|---|
| M0 骨架（2–3 天） | monorepo、CI、Tailwind token、Tauri/Web 壳；Worker + D1 迁移 + 单账号登录；本地 SQLite/WASM 双适配器冒烟 | Web 与 macOS 均可登录；本地写入/读取一张卡片；`sqlite-wasm` FTS5 与 Safari 17 验证通过 |
| M1 核心回路（5–7 天） | 输入框、时间线、标签解析与补全、编辑/置顶/回收站、搜索（FTS + LIKE 兜底）、外观 | 断网可完成全部核心记录操作；标签解析单测全绿；2 字中文搜索可用 |
| M2 同步与云（5–7 天） | push/pull、冲突裁决、R2 图片流水线、DO 实时提示、设备管理、离线队列、首次同步 | §6.7 同步场景全部通过；两台设备（macOS + 浏览器）实测收敛 |
| M3 回顾与打磨（4–5 天） | 每日回顾、随机漫步、统计热力图、快捷小窗/托盘/全局快捷键、导出/备份、空状态与文案 | 3 秒内完成一次快捷记录；导出 ZIP 可重新导入且计数一致；视觉走查通过 |
| M4 加固（3–5 天） | 性能优化、可访问性、Cron 备份与恢复演练、flomo HTML 导入（P1）、一周真实使用修复 | 核心清单全过；国内网络连续 7 天同步可用性记录完成 |

总量约 19–27 个工作日；若只做「能用」的 M1+M2 最小版，可在 2 周内跑通。P1 候选项：flomo HTML 导入、个人 API Token、PWA 安装引导、浏览器扩展、卡片版本历史界面、标签批量合并预览。P2：原生 iOS/Android、桌面小组件、自动更新、端到端加密附件。

### 9.2 成本估算（个人使用）

| 项目 | 免费方案 | 建议方案 |
|---|---|---|
| Workers | 免费额度（10 万请求/天）足够 | Paid $5/月，提高 CPU 与配额 |
| D1 | 500MB/库、10 万行写/天、500 万行读/天、7 天 Time Travel[4] | 10GB/库、5000 万行写/月、30 天 Time Travel[4] |
| R2 | 10GB·月存储、100 万次 A 类、1000 万次 B 类、出站免费[10] | 同左，超出按量；个人几乎用不到 |
| 域名 | 可用 `*.workers.dev`（国内访问不稳定） | 自购域名约 $10/年（可选） |
| 合计 | ¥0 | 约 $5/月（Cloudflare）+ 域名 |

按每天写 20 张、每张 200 字、每月 100 张图片估算：D1 年增约 15MB 文本与日志，R2 年增约 200MB，免费额度绰绰有余。**真正需要付费的理由是 30 天时间旅行与更稳的配额，不是容量。**

### 9.3 主要风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 中国大陆访问 Cloudflare 的延迟/丢包不可控 | 同步慢、首次同步失败、WebSocket 断 | 本地优先，记录零等待；同步短请求 + 指数退避；WebSocket 仅作提示，30s 轮询兜底；上线前在武汉家宽/移动网络各做 7 天实测。若长期不可用，再评估更换 API 托管区域（架构中 Worker/API 与存储解耦，业务代码不变） |
| Web OPFS / Safari 兼容性 | 部分浏览器无法本地持久化 | 限定 Chrome 108+/Firefox 111+/Safari 17+[7]；M0 先做兼容性冒烟；给出明确不支持页；P1 再考虑 IndexedDB 快照兜底 |
| D1 单库单写、单区域延迟 | 写入延迟约 100–300ms；并发高时排队 | 个人写入量极低；push 批量提交；UI 不等服务端；不把 D1 当事务队列 |
| 同步冲突逻辑复杂、容易丢数据 | 信任崩塌 | 卡片级合并 + 冲突副本 + 软删除；revision 快照；故障注入测试；每周备份与季度恢复演练 |
| 范围膨胀（想加 Markdown、AI、剪藏） | 产品失去灵魂 | §1.1 写入验收清单；任何新功能先回答「是否降低输入摩擦或提高回顾价值」 |
| 首次同步变更日志过大 | 新设备慢 | 每页 500、快照 upsert、渐进展示；定期压缩 payload（去空白）并监控 `changes` 体积 |
| 单账号密码遗忘/泄露 | 无法访问或隐私风险 | 运维脚本重置；强密码 + 限流 + 设备撤销；Cloudflare 账户开 2FA；不开放注册 |

---

## 10. 待确认的三个小决策

1. **产品名与强调色**：本文用工作名 Notebook 与「竹青」色板；如已有偏好可替换，不影响结构。
2. **flomo HTML 导入放 P0 还是 P1**：若你已有大量 flomo 卡片，建议把导入器提前到 M2 之后先做最小版（只处理纯文本与标签，图片后补）。
3. **是否启用 Workers Paid**：建议 M2 上线前开通一个月，用于 30 天 Time Travel 与更宽配额；若纯体验可先用免费层，但把 7 天恢复窗口记在心上。

---

## 资料来源

[1] flomo 101 · 设计哲学：https://help.flomoapp.com/about-us/about-us/design-concept.html
[2] flomo 101 · flomo 的源起：https://help.flomoapp.com/about-us/flomo-origin.html
[3] flomo 101 · 快速记录（含「不会做的记录功能」）：https://help.flomoapp.com/basic/quick-input.html
[4] Cloudflare D1 · Limits：https://developers.cloudflare.com/d1/platform/limits/
[5] Cloudflare D1 · SQL statements（支持 FTS5）：https://developers.cloudflare.com/d1/sql-api/sql-statements/
[6] Cloudflare Durable Objects · What are Durable Objects：https://developers.cloudflare.com/durable-objects/concepts/what-are-durable-objects/
[7] SQLite · WASM Persistent Storage Options（OPFS）：https://www.sqlite.org/wasm/doc/trunk/persistence.md
[8] Cloudflare D1 · Query D1（batch 事务与条件原子更新）：https://developers.cloudflare.com/d1/best-practices/query-d1/
[9] Cloudflare D1 · Pricing：https://developers.cloudflare.com/d1/platform/pricing/
[10] Cloudflare R2 · Pricing（免费额度与出站免费）：https://developers.cloudflare.com/r2/pricing/