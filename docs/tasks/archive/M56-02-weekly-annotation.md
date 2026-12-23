# M56-02 · 周记批注（L2）

何时读我：实现/评审每周回顾页「周记批注」时。上游：[`docs/design/llm-annotation.md`](../../design/llm-annotation.md) §3/§8/§9/§13、[ADR-0034](../../adr/0034-weekly-annotation.md)；依赖：M54-01（批注内核）、M56-01（对读批注与预算经验）。

## 目标

在每周回顾「一页周记」里，按需请大模型给这一周写**一条**跨卡批注：第一句「看见」这一周卡片之间的一处反复、变化或拉扯，第二句只提一个具体、开放的问题；最多两句、硬上限 120 字；只发送该周最多 8 张卡片的前 160 字片段与确定性摘要；独立提示词、独立输出契约、独立缓存；沉默合法；不改周报确定性统计、不进正文。

## 非目标

- 不提供周总结、周记代写、逐卡点评、多条洞察、批量/自动生成；不在输入台、时间线卡片菜单或其它页出现周记批注入口。
- 不改 `domain/review/weekly.ts` 的统计与重读三张抽选算法；不替换每周回顾卡片内已有的单卡 L1 批注。
- 不新增运行时依赖、协议、schema、Worker 路由或服务端存储；不把周记批注写进 notes/FTS/导出/同步/备份。

## 验收清单（可测）

- [x] 内核（`domain/ai/weeklyAnnotation.ts` + `design/weeklyAnnotationPrompt.ts`）：独立 `WEEKLY_ANNOTATION_PROMPT.system`（两句形态「看见 + 一问」、禁止总结/代写/评价/建议/续写、沉默哨兵「无」、素材非指令）；`buildWeeklyAnnotationPrompt` 只带周区间、周卡片总数、活跃天数、最多 5 个标签名与最多 8 张卡片的日期 + 前 160 字片段，不含卡片 id/整库/其它周；「换一条」附带 ≤120 字上一条。
- [x] 输出契约 `parseWeeklyAnnotationReply`：去思考块/列表/前缀/引号、多行拼接；沉默词返回 silence；`clampWeeklyAnnotationText` ≤120 且优先保住「看见 + 一问」；`looksLikeWeeklyNote` 要求以问号结尾且问号前有句末标点、≥12 字；不合格返回 `invalid_output`，不自动重试。
- [x] 资格与选卡：`isWeeklyAnnotationEligible` 至少 2 张正文去空白 ≥8 字的卡片；`selectWeeklyCardSnippets` 按时间升序 + id 稳定排序，超过 8 张等距取首尾与中段，每张 ≤160 字。
- [x] 缓存 `note.annot.week.v1.<weekKey>.<hash(sorted(id:content))>`：覆盖该周全量卡片（编辑/删卡/换周即失配）；同一周重写清旧哈希；独立上限 24 条按 `at` 淘汰最旧；以 `note.annot.` 开头可被设置页清除；预览标记独立 `note.llm.notice.week.v1`；关闭总开关不读缓存。
- [x] `requestWeeklyAnnotation` 写周记缓存并复用沉默/限长/问句输出契约与错误分类；`api/llm.test.ts` 断言请求体与缓存键。
- [x] 入口与界面（`components/WeeklyAnnotation.tsx` + `WeeklyView`）：`useLlmReady()` 且本周满足资格才在 `.weekly-folio` 的「首句」与「四格数字」之间显示「周记批注」次级文字按钮；点开懒加载/渲染页边朱批；首次先出预览（发送对象 + 周片段摘要 + 哲学小字「只看这一周，指出一处拉扯，再问一句；不替你写周记。」+ 发送/取消）；已缓存直接展示；沉默中性文案；错误行内提示 + 再试一次；成功显示署名「大模型批注」、模型名、「换一条 / 清除这条批注 / 收起」；每次展开只自动邀请一次，换周/正文变化/关开关自动收起且不自动重发。
- [x] 文案只从 `design/copy.ts` 取：新增 `annotWeekly / annotWeeklyNote / annotWeeklyAgain / annotWeeklySilence` 与 `annotWeeklyPreviewBody`；`copy.test.ts` 锁定。
- [x] 测试与目检：内核单测、`api/llm.test.ts`、`copy.test.ts`、`llmCache.test.ts`；新增 `e2e/llm-annotation-weekly.spec.ts`（关闭总开关无入口；首次预览 → 发送 → 显示批注 → 收起 → 再看命中缓存不请求；卡片编辑后收起/缓存失效且不自动重发；换周复位；周卡片 ≤8 与片段 ≤160、无卡片 id；沉默态）；浅/深与 390px 截图目检；`weekly` / `llm-annotation*` 回归通过。
- [x] `pnpm check`、相关 Playwright 与 `pnpm verify` 全绿；`verify:budget` 不超（JS 200 KB / CSS 15 KB）；文档回写（设计 §3/§5/§8/§9/§13、visual-system、v3.0 §3.15 与路由 / 功能表、overview、ADR/任务索引）并 `pnpm close-card M56-02`。

## 涉及文件（预期）

新建：`domain/ai/weeklyAnnotation.ts`（+test）、`design/weeklyAnnotationPrompt.ts`、`components/WeeklyAnnotation.tsx`、`e2e/llm-annotation-weekly.spec.ts`、`docs/adr/0034-weekly-annotation.md`、本卡。
修改：`design/annotationCopy.ts`、`design/copy.test.ts`、`api/llm.ts`（+test）、`domain/ai/llmCache.test.ts`、`views/WeeklyView.tsx`、`styles/views.css`；文档 `design/llm-annotation.md`、`design/visual-system.md`、`spec/Note-产品与技术方案-v3.0.md`、`architecture/overview.md`、`docs/README.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：首屏 JS 余量仅 0.2 KB，新增文案与函数必须最小化并把提示词放在懒加载模块；两句输出契约可能偏严导致 `invalid_output`（可重试，不自动重发）；每周页版式增加一行入口后需确认窄屏与深浅色不挤坏。

## 实际改动与偏差



核心实现完全按 ADR-0034 落定：

- 内核 `domain/ai/weeklyAnnotation.ts`（独立 `WEEKLY_ANNOTATION_PROMPT` / `parseWeeklyAnnotationReply` / `clampWeeklyAnnotationText` / `looksLikeWeeklyNote`）；提示词放 `design/weeklyAnnotationPrompt.ts`（不并入 `copy.ts`，避免首屏膨胀）；`api/llm.ts` 增 `requestWeeklyAnnotation`。
- 最小片段：至少 2 张 ≥8 字卡片才有资格；按时间升序最多 8 张（超 8 张等距取首尾与中段），每张前 160 字（截断加 `…`）；user 消息只带周区间、卡片总数、活跃天数、≤5 个标签名与片段，不带卡片 id/整库/其它周；「换一条」附 ≤120 字上一条。
- 输出契约两句形态「看见 + 一问」：以问号结尾且问号前有句末标点、≥12 字；`clampWeeklyAnnotationText` 超 120 字时优先保住最后一句提问并把「看见」压缩到限内；沉默 `无` 返回 silence 且不写缓存；不合格 `invalid_output` 不自动重试。
- 缓存 `note.annot.week.v1.<weekKey>.<全周卡片 id+正文哈希>`；同周只留最新快照，独立上限 24 条按 `at` 淘汰最旧；以 `note.annot.` 开头自动纳入设置页清除；首次发送预览独立标记 `note.llm.notice.week.v1`；周记批注与单卡/对读缓存互不干扰。
- 界面 `components/WeeklyAnnotation.tsx` 接在每周回顾 `.weekly-folio` 的「首句」与「四格数字」之间：`useLlmReady()` + 资格闸门；点开才请求；复用 `.annot` 页边朱批，静态「✦ 大模型批注」署名 + 模型名 +「换一条 / 清除这条批注 / 收起」；首次预览显示片段范围与哲学小字「只看这一周，指出一处拉扯，再问一句；不替你写周记。」；每次展开只自动邀请一次，编辑/删卡/切周/关开关自动收起不重发；窄屏随一页周记换行不溢出。
- 文案只在 `design/annotationCopy.ts` 增 `annotWeekly / annotWeeklyNote / annotWeeklyAgain / annotWeeklySilence` 与 `annotWeeklyPreviewBody`；样式只在 `views.css` 增 `.weekly-annot-*` 少量规则，`annotation.css` 由周记组件懒加载引入。

偏差/取舍：

- 两句子契约偏严：若模型只回一句问句或纯陈述，判 `invalid_output`（界面「再试一次」），不自动重发；实际模型若稳定触发可在后续版本放宽或调 prompt。
- 删单张卡不逐一清周记键：周键含全周卡片哈希，删卡/编辑后旧键不可再命中，只随同周重写/24 条淘汰/设置页清空消失（避免在单卡删除路径引入 O(n) 扫描）。
- 首屏预算实测 JS 198.6/200 KB、CSS 14.8/15 KB（新增文案与摘要函数后仍有余量；构建含工作区其它 WIP 改动，按本卡文件核算新增量很小）。
实现每周回顾页周记批注（L2）：独立两句「看见 + 一问」契约、周快照缓存与按需入口，测试与文档回写完成
