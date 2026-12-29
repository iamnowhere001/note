# AI 交互壳审计（M127-01 · 2026-12-27）

> 何时读我：规划下一轮大模型交互统一、新增 AI 任务或评估抽共享请求壳前。范围：`domain/ai/taskRegistry.ts` 已登记的 **11 个任务**与 10 个前端入口。方法：只读代码走查 + 对照 `docs/spec/Note-产品与技术方案-v3.0.md` §3.15 五条统一红线与 `docs/design/llm-annotation.md`；**不改变任何行为**。

## 1. 结论摘要

- **信任底线 11/11 成立**：全部经 `taskRegistry` + `api/llm.ts` 的 `runLlmTask` 统一执行；默认关闭、未配置不渲染入口、零请求；只读结果不写库；写入类入口全部先预览再确认并走既有 mutation。**不需要重做交互。**
- 用户可见差异收敛为 **3 条**：
  1. **地图解读（`map.insight`）没有首次发送预览**（其余 10 个任务都有），与 v3.0 §3.15「每次调用由用户主动点击触发（首次先出送前预览）」口径不一致。
  2. **请求进行中没有可用的取消**：`chatCompletion` 的 `AbortController` 只服务超时（30–60s），signal 未透出；唯一例外是相关挑选「回到本机」（`useRelatedPick.backLocal` 用序号作废迟到结果，网络请求仍会跑完）。
  3. **错误态呈现口径不一**：文档家族用 `role="alert"`，其余用 `role="status"`；`invalid_output` 在相关挑选/标签建议用任务专属文案，其余走通用 `llmErrorText`；地图错误只有文字、没有显式重试按钮（靠原入口按钮重按）。
- **工程层**：只有批注家族（single / pair / weekly）共用 `useAnnotationRequest`；文档 4 件套、相关挑选、标签建议、本周一页各自维护 busy / error / notice / retry。11 个任务已稳定，**不建议为统一而大改**；新增任务时再抽共享请求钩子。
- **其余维度均已对齐**：预览三要素（服务商 / 模型 / 约字数与条数）、发送内容可展开核对、缓存按类清除、写入确认与撤销、关闭开关后不读不显示。

## 2. 任务 × 维度矩阵

图例：✓ 具备；△ 部分 / 形态不同；✗ 缺失。证据均为 `apps/web/src/` 下路径（函数名定位）。

| 任务（入口组件） | 预览 | 范围 / 模型 | 取消 | 失败呈现 | 无配置引导 | 写入确认 | 缓存 / 清除 |
|---|---|---|---|---|---|---|---|
| `annotation.single` / `annotation.pair`（`AnnotationEntry`、`AnnotationNote`、`AnnotationMenuItem`） | ✓ 共用 `note.llm.notice.v1`（设计明文） | ✓ 标题含服务商+模型+视角，正文含字数/上一张/线索 | ✗ busy 禁用操作，可收起但请求继续 | ✓ 行内 `role=status` + 重试（`llmErrorText`） | △ 入口整块隐藏；仅「关于批注」浮层有「去设置 › 智能」 | — 只读 | ✓ 单条清除 + 设置按类清 |
| `annotation.weekly`（`WeeklyAnnotation`，共用 `useAnnotationRequest`） | ✓ 独立 `note.llm.notice.week.v1` | ✓ 同批注家族 | ✗ | ✓ 行内 + 重试 | ✗ 仅隐藏入口 | — 只读 | ✓ 按类清 |
| `map.insight`（`CognitiveMapView.askLlm` → `MapDetail.ReadingBlock`） | ✗ 点按即发请求，无 notice | ✗ 无预览；结果徽标 `title` 才见模型 | ✗ | △ `role=status` 仅文字；重试靠原按钮 | ✗ 仅隐藏入口 | — 只读 | ✓ 按类清 |
| `doc.selection`（`DocAskDrawer`） | ✓ 与下方三任务共用 `note.llm.notice.doc.v1` | ✓ 动作 + 字数 + 模型 | ✗ | ✓ `role=alert` + 重试 | ✗ 仅隐藏入口 | — 只读（相关卡只作候选） | ✓ 类 `doc.selection` |
| `doc.qa`（`DocQaPanel`） | ✓ 共用 doc 标记 | ✓ 命中段数 + 字数 + 模型 | ✗ | ✓ `role=alert` + 重试 | ✗ 仅隐藏入口 | — 只读 | ✗ 不落缓存（现问） |
| `doc.digest`（`DocDigestDrawer`） | ✓ 共用 doc 标记 | ✓ 字数 + 模型 | ✗ | ✓ `role=alert` + 重试 | ✗ 仅隐藏入口 | ✓ 「插入文档」先看 Markdown 预览再确认；经 `insertMarkdown` 事务可 ⌘Z | ✓ 类 `doc.digest` |
| `doc.polish`（`DocPolishPanel`） | ✓ 共用 doc 标记 | ✓ 片段字数 + 动作 + 模型 | ✗ 关闭面板不改正文，请求继续 | ✓ `role=alert` + 重试 / 重新生成 | ✗ 仅隐藏入口 | ✓ `DiffView` 原文/改写 diff →「替换」才写，事务可 ⌘Z；Esc/放弃不改正文 | ✗ 不写缓存（设计） |
| `related.pick`（`RelatedPickControls` + `useRelatedPick`） | ✓ 独立 `note.llm.notice.related.v1` | ✓ 候选条数 + 字数 + 模型 | △「回到本机」序号作废迟到结果（不 abort 网络） | ✓ `role=status` + 重试（`invalid_output` 专属文案） | ✗ 仅隐藏入口 | — 只读建议 | ✓ 按类清 |
| `tag.suggest`（`TagSuggestPanel` + `TagSuggestHost`） | ✓ 独立 `note.llm.notice.tags.v1` | ✓ 标签范围 + 字数 + 模型 | ✗ 可关面板，请求继续 | ✓ `role=status` + 重试（`invalid_output` 专属文案） | ✗ 仅隐藏入口 | ✓ 点 chip 才加，走批量加标签通道（整批可撤销） | ✗ 不落缓存 |
| `weekly.page`（`WeeklyPage`） | ✓ 独立 `note.llm.notice.weekpage.v1` | ✓ 本周卡片数 + 字数 + 模型 | ✗ | ✓ 行内 + 重试（固定 `WP.error`） | ✗ 仅隐藏入口 | ✓「存为一张卡片」先看正文预览再确认，走既有建卡通道 | ✓ 按类清 |

## 3. 差异与缺口（按优先级）

| 级别 | 差异 | 证据与影响 | 建议 |
|---|---|---|---|
| **P1** | 地图解读无首次发送预览 | `CognitiveMapView.tsx` `askLlm` 直接读配置 → `requestMapInsight`；`MapDetail.tsx` `ReadingBlock` 只有按钮与错误文字。其它 10 个任务均实现 notice。影响：唯一绕开「先看再发」的入口，出站内容只有高地名/线索词/代表摘录（`buildMapPrompt`），风险有限但口径不齐 | **M127-02（S）**：在 `ReadingBlock` 首次点击前插入同一两行预览（服务商+模型+高地名/摘录数与约字数）+ 发送/取消，复用 `note.llm.notice` 模式与 `llmErrorText`；不抽壳。无需拍板（已在 §3.15） |
| **P1** | 请求进行中不可取消 | `api/llm.ts` `chatCompletion` 内部 `AbortController` 只绑超时，`ChatOptions` 无 `signal`；10 入口 busy 时禁用。影响：慢模型 / 弱网最长等 30–60s；离开页面请求仍跑完，仍记用量、仍写缓存 | **M127-03（M/L）**：`ChatOptions.signal` 透出 + 入口统一「停止」动作；先定语义（停止后是否记用量、是否写缓存、错误码是否新增 `aborted`）。**需拍板** |
| **P1** | 错误态 role / 文案不统一 | 文档 4 件套 `role=alert`（`Doc*Drawer/Panel`），批注/地图/相关挑选/标签建议 `role=status`；`invalid_output` 在 `RelatedPickControls` / `TagSuggestPanel` 用任务专属「没读懂」文案，其余走 `llmErrInvalidOutput`；地图无显式重试键 | **M127-04（S）**：统一错误行 `role=status` + `aria-live=polite`（避免 alert 抢读），保留任务专属 `invalid_output` 文案，地图补「再试一次」按钮。可与 M127-02 合并 |
| **P2** | 预览标记粒度不一 | 文档 4 任务共用 `note.llm.notice.doc.v1`（先做过文档问答，之后要点/润色/选区问都不再预览）；批注单卡+对读共用 `note.llm.notice.v1`（设计明文）；周记/本周一页/相关挑选/标签建议各自独立 | 是否按发送形态拆 doc 侧 key：**需产品口径确认**；只多一个 localStorage key，不涉协议 |
| **P2** | 无配置时全应用只一处「去设置 › 智能」 | `useLlmTaskReady` 为假时入口一律不渲染（符合默认关闭零请求）；该链接只在 `AnnotationNote` 的「关于批注」浮层。文档/标签建议/相关挑选/周记/地图没有就地引导 | 克制的默认判断：**不加**额外入口引导，维持设置 › 智能 单一入口；如要加，先定文案与位置 |
| **P2** | 状态机实现碎片化 | 仅批注家族共用 `useAnnotationRequest`；`DocAskDrawer` / `DocQaPanel` / `DocDigestDrawer` / `DocPolishPanel` 各写一套 busy/error/notice/retry；`TagSuggestPanel`、`WeeklyPage` 内联 | 11 任务已稳定，**暂不抽共享壳**；新增第 12 个任务时先抽 `useLlmTaskRequest` 再接入 |
| **P2** | 缓存分类不含三类无缓存任务 | `cacheAdmin.ts` `LLM_CACHE_CATEGORIES` 8 类 + legacy；`doc.qa` / `doc.polish` / `tag.suggest` 按设计不缓存 | 设置 › 智能 缓存区可加一句「问答、润色与标签建议不落缓存」说明，纯文案观察，不阻塞 |

## 4. 已对齐、无需改动的项

- **默认关闭零请求**：`useLlmReady` / `useLlmTaskReady` + `domain/ai/taskFlags.ts` 11/11 任务粒度开关；关闭后不读缓存、不渲染入口。
- **统一执行入口**：`taskRegistry.ts` 11/11 任务登记（超时、思考策略、输出契约、缓存读写），`runLlmTask` 统一走 `chatCompletion`（`credentials: 'omit'`、`no-referrer`、错误只回分类码）。
- **预览三要素**：10/11 任务标题含服务商+模型、正文含约字数/条数；文档 / 标签建议 / 相关挑选可展开看将发送的提示词全文，批注可在「关于批注」看发送摘要。
- **写入边界**：`doc.polish`（diff + 替换 + ⌘Z）、`doc.digest`（Markdown 预览 + 插入事务）、`weekly.page`（正文预览 + 存卡）、`tag.suggest`（点选 + 整批撤销）4 个写入类入口全部满足「先预览再确认、走既有 mutation」。
- **缓存 / 清除 / 校样台**：缓存按类统计与清除（8 类）、用量台账、设置 › 智能 任务开关与校样台覆盖全部 11 任务。

## 5. 后续卡建议

| 顺序 | 建议 | 建议大小 | 是否需拍板 |
|---|---|---|---|
| 1 | M127-02 地图解读补首次发送预览 + 显式重试（可并入错误态对齐） | S | 否（§3.15 已有口径） |
| 2 | M127-04 错误态 role 与 `invalid_output` 文案统一（可与上合并） | S | 否（只对齐读屏语义） |
| 3 | M127-03 请求中止能力（`signal` 透出 + 入口「停止」+ 迟到结果/用量/缓存语义） | M/L | **是** |
| 4 | 文档预览标记是否拆 key、无配置引导是否补入口 | S | **是**（产品口径） |
| — | 抽共享 AI 请求钩子 | L | 暂缓：新增 AI 任务时再做 |
## 6. 落地进度（2026-12-27 回填）

- P1-1 地图首次发送预览与显式重试：已由 M131-01 落地（`note.llm.notice.map.v1`）。
- P1-3 错误态读屏语义与通用 `invalid_output` 文案：已由 M132-01 对齐（文档四面板改 `role=status`，周页显真实失败原因）。
- P1-2 请求中可取消：已由 M135-01 落地（ADR-0060）：11 入口加「停止」= 停止等待，后台跑完照常记用量、写缓存，停止后重试优先命中缓存。§2 矩阵为 2026-12-27 审计快照，落地进度以本节为准；P2 项维持原建议，未动。
