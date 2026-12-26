# ADR-0034 · 周记批注（L2）：跨卡「看见 + 一问」、独立提示词与周快照缓存

状态：采纳（2026-12-23）

## 背景

[ADR-0033](0033-llm-annotation.md) 把 L1「大模型批注」收拢为单卡、一句、只问的页边朱批，并完成了漫步、时间线卡片菜单、每日/每周回顾的单卡入口与相关笔记「对读批注」。探索文档 [`docs/design/llm-annotation.md`](../design/llm-annotation.md) §3 把「周记批注（未来 L2）」单独划出：

> 周记批注是跨卡的、要另立规矩的；多卡聚合的「洞见」，需独立 ADR；不得直接复用单卡批注的 prompt 与「一次一问」形态。

现在每周回顾（`#/weekly`）的「一页周记」仍是纯确定性页面（`domain/review/weekly.ts`，零 AI），重读三张卡片已有单卡 `annotationEntry="inline"`。用户要的是**站在一周之上**看见跨卡的反复、变化或拉扯，而不是在每张卡旁多挂一句问句。L2 的产品边界（v3.0 §3.15）允许用户显式触发由本人卡片生成的洞见，产物是批注/建议，不自动改卡、不自动打标签、不进服务端。

## 决策

1. **形态：一周一条「看见 + 一问」，不是单卡问句，也不是周记代写**
   - 周记批注是写在「一页周记」上的一条页边旁注：**最多两句、典型 ≤80 字、硬上限 120 字**。
     - 第一句是「看见」：指出这一周卡片之间的一处**反复、变化或互相拉扯**，必须落在卡片里真实出现的词或细节上；
     - 第二句是「提问」：只提一个具体、开放的问题，可答可不答。
   - 输出契约强制两句：`looksLikeWeeklyNote` 要求文本以问号结尾，且最后一个问号前已有句末标点（`。！!；`），因此单句提问不会冒充周记批注；`WEEK_ANNOTATION_MIN_CHARS = 12`。
   - 明确不做：总结整周、复述每张卡、替用户写周记、评价写得好坏、夸奖/指责、建议怎么写、续写、补充卡片外事实、生成多条洞察或逐卡评论。
   - **沉默合法**：卡片太少、只是流水账/清单/链接，或看不出值得说的关系，模型只输出 `无`；不写缓存、不报错、不重试，界面用中性小字「这一周没有批注。」。
   - 周报的确定性统计（张数、字数、活跃天数、七日节律、活跃标签、重读三张）**保持不变**；周记批注不参与计算，也不改写任何卡片。

2. **提示词与内核独立（`domain/ai/weeklyAnnotation.ts` + `design/weeklyAnnotationPrompt.ts`）**
   - 独立 system prompt `WEEKLY_ANNOTATION_PROMPT.system`，不复用 `ANNOTATION_PROMPT` 或 `ANNOTATION_PAIR_PROMPT`；提示词单独放在 `design/weeklyAnnotationPrompt.ts`，**不并入 `copy.ts`**，避免把长提示词带进首屏包（沿用 M56-01 的预算经验）。
   - 独立输出契约 `parseWeeklyAnnotationReply`：去思考块 → 去列表/前缀/成对引号 → 多行拼成一段 → 沉默词 `无` → `clampWeeklyAnnotationText`（≤120，优先截到限内最后一个问号且保留「看见 + 一问」）→ `looksLikeWeeklyNote` 校验；不通过判 `invalid_output`，**不自动重试**（避免二次计费）。
   - 请求入口 `requestWeeklyAnnotation(config, input, options)` 走既有 `chatCompletion`（60s 超时、`credentials: 'omit'`、`no-referrer`、DeepSeek 关闭思考、错误只回分类码），成功后写周记缓存。
   - 「换一条」把上一条批注（≤120 字）附回 user 消息，要求换一个观察角度、不要重复它的观察和问法；新结果替换旧结果。

3. **最小片段：只发这一周的有限卡片片段与确定性摘要**
   - 资格：`isWeeklyAnnotationEligible` 要求该周至少 **2 张** 正文去空白 ≥8 字的卡片；空周或只有 1 张卡的周不出现入口（单卡请用卡片自身批注）。
   - 卡片集合取 `buildWeeklyReview` 的 `review.notes`（已过滤回收站、限定该周）；按 `createdAt` 升序 + `id` 稳定排序，最多取 **8 张**（`WEEK_ANNOTATION_MAX_CARDS`），超过时按时间等距取首尾与中段；每张只取前 **160 字**（`WEEK_ANNOTATION_CARD_MAX`，截断加 `…`），带日期与星期标签。
   - user 消息只含：周区间标签、该周卡片总数、活跃天数、常写标签（最多 5 个名字，`WEEK_ANNOTATION_TAG_MAX`）、上述卡片片段；**不含卡片 id、图片、上一周、其它周或整库**。首次预览如实列出「这一周 N 张中取 M 张片段（每张不超过 160 字）、常写标签 T 个」。
   - 周记批注只出现在「每周回顾」页；输入台/写作中、时间线卡片菜单、批量/自动批注永不进入。

4. **缓存：周快照命名空间（`note.annot.week.v1.`）**
   - 键：`note.annot.week.v1.<weekKey>.<hash(sorted(id:content))>`；哈希覆盖该周**全部**卡片（不只被截断的 8 张），因此任意一张卡被编辑或删除、或周切换，键自然失配。
   - 以 `note.annot.` 开头：设置页「清除大模型缓存」沿用 `LLM_CACHE_PREFIXES` 的 `note.annot.` 前缀自动清掉；不新增清理入口。
   - 独立上限 **24 条**（`WEEK_ANNOTATION_CACHE_MAX`），按 `at` 淘汰最旧；同一周重新批注时先清该周旧哈希，只留最新一条；不挤占单卡/对读的 100 条上限。删卡后的旧周键不可再命中，随淘汰或清空消失（「忘了也好」）。
   - 首次发送预览独立一档 `note.llm.notice.week.v1`（每设备一次）：周记批注发送的是多张卡片段，与单卡/对读的发送形状不同，必须让用户先看清范围；确认后才写已读标记。
   - 只写 `localStorage`，不进 `notes`、FTS、导出、同步、备份；Worker 零 AI、零新路由、零新表；不新增运行时依赖。

5. **入口与视觉：一页周记里的页边旁注**
   - 入口在 `WeeklyView` 的 `.weekly-folio` 内、「周签/首句」与「四格数字」之间：一行次级文字按钮「周记批注」（`COPY.annotWeekly`）；当 `useLlmReady()` 为假或本周不满足资格时**整块不渲染**（关闭总开关后不读缓存、不发请求）。
   - 展开后复用 `.annot` 页边朱批视觉（左侧 2px 金色竖线 + 衬线正文 + 署名签），组件懒加载于每周回顾视图内，不进入首屏包；首屏预算仍须 `verify:budget` 通过。
   - 展开态：首次先出预览（发送对象 + `annotWeeklyPreviewBody` + 哲学小字「只看这一周，指出一处拉扯，再问一句；不替你写周记。」+「发送并批注 / 取消」）；已缓存只展示；加载显示「正在批注…」；沉默显示「这一周没有批注。」；错误行内 `llmErrorText` + 再试一次；成功显示正文 + 「✦ 大模型批注」署名 + 模型名 +「换一条 / 清除这条批注 / 收起」+ 同一行哲学小字。
   - 每次展开只自动邀请一次；切换周、编辑/删除卡片导致键变化、关闭总开关或继续编辑时自动收起/失效，不在新周上残留旧批注，也不自动二次请求；窄屏随一页周记自然换行。
   - 与每周回顾已有的单卡 `annotationEntry="inline"` 明确区分：卡片内的批注仍是单卡 L1（共享单卡缓存），周记批注是整周 L2（独立缓存与独立形态）；两者可同时存在但互不影响。

6. **文案与哲学露面**
   - 新增文案只从 `apps/web/src/design/copy.ts`（`annotationCopy.ts`）取，控制新增条数以免顶破首屏 JS 预算；只增 `annotWeekly`、`annotWeeklyNote`、`annotWeeklyAgain`、`annotWeeklySilence` 与 `annotWeeklyPreviewBody`。
   - 哲学露面在既有四处（设计文档、设置 › 智能、关于批注浮层、首次预览）之外，新增每周回顾展开态的静态小字：**只看这一周，指出一处拉扯，再问一句；不替你写周记。**

## 后果

- **好处**：L2 周记批注有了独立形态、独立提示词、独立缓存与独立入口，不污染单卡批注语义；仍遵守六条信条（只提问不代笔的变体「看见但只问」、旁注不入正文、被邀请才出现、沉默合法、忘了也好、归因诚实）；周报统计保持确定性、零 AI。
- **成本与风险**：周记批注输出是两句，比单卡一句更难完全校验「第一句是看见」——用两道结构约束（必须句末标点在前、问号结尾）加提示词约束，仍可能有弱观察，需真实模型黄金集校准；「换一条」与首次预览是独立一档，旧设备首次使用周记批注会多一次确认；首屏 JS 余量仅 0.2 KB，新增 UI 文案必须逐字控制并用 `verify:budget` 守住。
- **验证**：`domain/ai/weeklyAnnotation.test.ts`（提示词/截断/等距选卡/输出契约/沉默/缓存命名与淘汰/换一条/资格）、`api/llm.test.ts`（周记请求体与缓存写入）、`design/copy.test.ts`、`domain/ai/llmCache.test.ts`（周记键可清）、`e2e/llm-annotation-weekly.spec.ts`、`e2e/weekly.spec.ts`、`e2e/llm-annotation*.spec.ts`，`pnpm verify` 全绿。

## 待后续

- L2 的其余能力（主题聚合、回顾追问、找相关卡片、起草卡片）各自独立 ADR；周记批注不自动扩张到这些入口。
## 补记 · M104-05 周记批注 v2：3 关键词 + 拉扯 + 一问（2026-12-26）

- **形态升级**：由两句自由文本升级为结构化三段——首行 **3 个关键词 chip**（1–8 字、互不相同）、一句「拉扯」（≤60 字、非问句、句末标点）、一句「提问」（≤45 字、须像问句、以问号收尾）；关键词 + 拉扯 + 提问合计 **≤120 字**。提示词改为只输出一个 JSON 对象 `{"keywords":[...],"tension":"…","question":"…"}`，宽松提取（去推理段 / 代码围栏 / 字段前缀）后逐字段校验，不合法判 `invalid_output`；沉默仍以单独「无 / 没有 / NONE」为哨兵。超长、字段缺失、关键词个数不对 / 重复、拉扯写成问句、提问不是问句、注入后不按 JSON 输出均拒收。
- **展示与换一条**：周记区先渲染关键词 chip 行，再排拉扯（次色）与提问（正文色）；「换一条」把上一条序列化为紧凑文本（`关键词：a / b / c；拉扯：…；提问：…`）回传，「每台设备预览一次」的独立标记不变。
- **缓存 v2**：前缀升为 `note.annot.week.v2.`，键仍为周键 + 该周全量笔记哈希；旧 `note.annot.week.v1.` 不再读取但可清（`note.annot.` 前缀内，归 legacy）。读取会拒绝旧两句形态的值。
- **文案量**：只新增菜单与视角相关 5 个短键（`annotLens` / `annotLensAsk` / `annotLensBlind` / `annotLensAction` / `annotLensConnect`），周记结构文案不新增长句，守住首屏 JS 预算。
- **验证**：`weeklyAnnotation.test.ts`（JSON 契约正反例 / 注入 / 总长 120 / 缓存 v2 与旧条目 / 24 条上限）、`taskRegistry.test.ts`、`api/llm*.test.ts`、`e2e/llm-annotation-weekly.spec.ts`（命中、换一条、编辑失效、沉默、390 窄屏）、`e2e/settings-llm*.spec.ts`；`pnpm verify` / `pnpm verify:full` 全绿。
