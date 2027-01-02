# ADR-0033 · 「大模型批注」：批注内核、页边朱批与入口边界

状态：采纳（2026-12-23）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

ADR-0032 已接通 L1 可选大模型接缝：漫步「沿途一问」可按需点「让大模型批注」→ `buildGuidePrompt` → 本机缓存 `note.walk.guide.*` → 徽标「大模型批注」。但探索（[`docs/design/llm-annotation.md`](../design/llm-annotation.md)）盘出五个问题：

1. **概念未独立**：类型、缓存、提示词都叫 `walk.guide`，卡片与回顾无法复用；
2. **边界不合规**：`buildGuidePrompt` 原样外发整张卡片与上一张（违背「最少片段」）；关闭总开关后已缓存的大模型批注仍会显示（违背「关闭后行为与没有该功能一致」）；缓存键不含提示词版本、无上限、删卡不清理；
3. **没有质量标尺**：提示词说 40 字、`normalizeGuideText` 却允许 300 字，且允许「提醒」而非纯提问；没有「不值得批注就沉默」的通道；
4. **不透明、无出口**：点击直接外发；不喜欢只能清全部缓存，无法「再问一句」或清除单条；
5. **视觉与哲学**：虚线圆角框像占位区而不是纸页眉批；产品里没有一处讲清「批注是什么、什么时候不该出现」。

## 决策

1. **批注独立成内核（`domain/ai/annotation.ts` + `api/llm.ts` 的 `requestAnnotation`）**
   - 四类问法（追问 / 具体化 / 反证 / 对读）+ 质量标尺 + **沉默哨兵「无」**（不写缓存、不报错）；输出契约 `parseAnnotationReply`：去思考块 → 首行 → 去引号/前缀 → 沉默词 → `looksLikeQuestion` 问句校验（非问句判 `invalid_output`，不自动重试）→ 限长 60 字（优先截到限内最后一个问号/句号）。
   - `ANNOTATION_PROMPT_VERSION = 2` 进入缓存键：单卡 `note.annot.v2.<noteId>.<正文哈希>`；对读 `note.annot.v2.pair.<noteId>.<相关卡 id>.<两卡正文哈希>`（M56-01 补记，独立命名空间，不与单卡槽位互相覆盖）；单卡同一张卡只保留最新正文的批注，对读同一对卡只保留最新正文；单卡 + 对读合计全设备最多 100 条按 `at` 淘汰最旧；提供 `removeAnnotation` / `removeAnnotationForInput` / `removeAnnotationsForNote`（删卡时清单卡 + 本卡作为任一侧的对读）；读/写失败一律安全回落。旧 `note.walk.guide.*` 不再读取，只保留在 `LLM_CACHE_PREFIXES` 里继续可清。
   - `domain/walk/guide.ts` 只保留本机确定性提示；`WALK_GUIDE_PROMPT`、`readLlmGuide` / `writeLlmGuide` / `buildGuidePrompt` / `requestGuideAnnotation` 迁移删除。
2. **六条信条写成守卫**：只提问不代笔（提示词 + 问句校验）；旁注不入正文（只写 `localStorage`，不进 `notes` / FTS / 导出 / 同步 / 备份）；被邀请才出现（`readActiveLlmConfig()` 闸门；**`useLlmReady()` 为假时不读、不显示已缓存批注**）；沉默合法；忘了也好（哈希 + 版本失效、清单条、一键清空）；归因诚实（恒显「大模型批注」署名签，模型名在「关于批注」浮层可读，触屏不依赖 hover）。
3. **最小片段截断（纯函数常量，单测锁定）**：当前卡 ≤ 1200 字（超过取前 800 + 中略 + 后 400）；上一张 ≤ 240 字；共享线索 ≤ 3 条短语 + ≤ 3 标签；**对读（M56-01 已落地）每张 ≤ 800 字（前 800 字）+ 共同标签（≤3）+ 相关度，且使用独立 `ANNOTATION_PAIR_PROMPT.system`（只允许「对读」类，不含其它问法）**；「再问一句」只附上一句批注 ≤ 60 字。首次点击出现**行内发送预览**（发送对象 + 片段清单 + 约多少字；对读显示两张卡字数、共同标签数、相关度），确认一次后写 `note.llm.notice.v1` 不再拦。
4. **视觉「页边朱批」（`components/AnnotationNote.tsx` + `styles/annotation.css`）**：去掉虚线框与胶囊徽标；左侧 2px 金色竖线 + 衬线正文 14px + 「✦ 大模型批注」署名签（按钮，打开「关于批注」浮层：三行信条 + 本次模型/时间 + 发送片段摘要 + 清除这条批注 + 去设置 › 智能）；操作行「再问一句 / 看本机提示 / 回到批注」为 12px 文字按钮；沉默用中性色；错误 `--danger` 行内提示 + 再试一次，不弹 Toast。浮层复用 `useMenuPopover`。令牌只用既有 CSS 变量，无裸色值。样式随批注组件加载，步行视图懒加载不进首屏；若未来首屏引入需过 `verify:budget`。
5. **入口边界**：P0 只深化漫步「沿途一问」（本机提示与批注同位置；有批注时默认显示批注，可切回本机提示；「再问一句」携带上一句并替换旧批注）。P1 才加时间线卡片「…」菜单（`请它批注 / 查看批注`，不做悬停按钮）与每日/每周回顾；P2 相关笔记双栏「对读批注」（已落地：右栏每张相关卡工具栏小字入口，左栏本笔记下方显示，窄屏切回本笔记页签）；周记批注属 L2 另立 ADR。**输入台/写作中与批量/自动批注永不进入**。
6. **哲学露面**：设置 › 智能 › 大模型增强 总开关说明下方一行静态小字（「大模型批注只在你点它的时候出现：它提一句问题，不替你写；你看不见它的时候，它不会出现。」）；批注本体「关于批注」浮层；首次发送预览。
7. **数据边界**：批注只在本机 `localStorage`，不入导出 ZIP、周备份、同步协议、SQLite / D1；Worker 不新增路由、不存密钥、不落库；不新增运行时依赖、不改 schema 与迁移。

## 后果

- **好处**：批注有自己的契约与生命周期，后续卡片/回顾/对读入口只接 `AnnotationNote` 与 `useLlmReady()`；单测锁定「问句、沉默、截断、版本、淘汰、关开关不读」；与 v3.0 §3.15 五条红线逐条对齐。
- **成本与风险**：提示词 v2 需用真实模型跑一次黄金集校准；旧版漫步缓存作废（属预期，可直接在设置清除）；首屏 CSS 余量极窄（14.9 / 15 KB），时间线入口（P1）上线前必须处理样式加载方式；提示词对「问句」的约束可能偶发触发 `invalid_output`（界面可重试，不自动重发）。
- **验证**：`domain/ai/annotation.test.ts`、`api/llm.test.ts`、`domain/ai/llmCache.test.ts`、`hooks/useLlm` 相关、`e2e/settings-llm.spec.ts`、`e2e/walk.spec.ts`（含 axe）、`e2e/llm-annotation*.spec.ts` 与 `e2e/related-dialog.spec.ts`；`pnpm verify` 全绿。

## 补记 · M56-01 对读批注（2026-12-23）

- **右栏多卡的对读对象**：设计表写「右栏工具栏『对读批注』」；实际右栏可能同时列出多张相关卡，因此入口落在**每张右栏相关卡的工具栏**（每张卡一个「对读批注」小字按钮），点哪张就与左栏本笔记组成这一对，避免额外选择器与默认 top-1 的歧义。
- **缓存**：对读键 `note.annot.v2.pair.<noteId>.<pairNoteId>.<hash(content + '\n' + pairContent)>`（仍以 `note.annot.` 开头，设置页清除、100 条上限与 `entryTimestamp` 淘汰全部复用）；同一对卡换任一正文失效，换相关卡互不影响；删除本卡或相关卡时 `removeAnnotationsForNote` 都会清掉对应键。
- **提示词与摘要**：`ANNOTATION_PAIR_PROMPT.system` 只保留对读一类；`clipPairContent` 严格取前 800 字；`annotationSendSummary` 增 `pairChars/relation`，`annotPreviewBody` 增对读版式（两张卡、共同标签 N 个、相关度 R%）。
- **自动邀请**：`AnnotationNote` 的 `autoAsk` 改为**每次挂载只自动发起一次**（不再随 stageKey 变化重发）：保存编辑、后台正文变化或用户取消预览后都不再偷偷计费，符合「被邀请才出现」。
- **窄屏**：窄屏在相关笔记页签点「对读批注」自动切回本笔记页签，等批注挂载后滚进可视区；弹窗样式与入口样式都在 `related.css`（打开弹窗时内联注入，不占首屏预算）。
## 补记 · M104-05 批注视角（lens）与提示词 / 缓存 v3（2026-12-26）

- **视角**：单卡批注新增 `lens: 'ask' | 'blindspot' | 'action' | 'connect'`（提问 / 盲点 / 行动 / 连接）；缺省 / 非法值回落 `ask`，对读固定 `ask` 且忽略该字段。四个视角**共用原输出契约**——仍只输出一句 ≤45 字的问题，沉默哨兵 / 注入防护 / 拒收与截断规则都不变；视角只改 system 末尾追加的取向段（`ANNOTATION_LENS_PROMPT`），`ask` 段为空（与 v2 提示词逐字一致）；`ANNOTATION_PROMPT_VERSION` 升到 3。
- **入口与交互**：批注结果的操作区在「再问一句」右侧新增「换个视角」菜单（`AnnotationLensMenu`，`role=menu` + 四个 `menuitemradio`，当前视角带勾）；徽标仍是「大模型批注」，非提问视角在其右侧追加视角小字（`annot-lens`）。选视角后：命中该视角缓存直接换文案；未命中按既有首次发送预览流程发起（预览标题追加「 · 盲点视角」等后缀，每台设备仅一次的通知标记与单卡共用）；Esc 只关菜单并把焦点还给触发按钮。对读不显示该菜单。
- **缓存 v3**：前缀升为 `note.annot.v3.`（对读 `note.annot.v3.pair.`）；单卡键 `note.annot.v3.<noteId>.<lens>.<cueToken>.<hash(content)>`（`cueToken` 为边线索哈希，无线索为 `0`）。同卡同视角同来路的槽位共享前缀，写新正文只清同槽旧哈希；**不同视角 / 不同来路各占一槽互不清除**，因此换回已看过的视角直接命中缓存。旧 `v2` 缓存不再读取，但仍在 `note.annot.` 前缀内，可按「旧版缓存」分类或全部清除；周记 v1 同理。
- **验证**：`annotation.test.ts`（四视角提示词差异 / 对读忽略 / 视角分槽与互不清除 / 输出契约反例 / 预览后缀）、`copy.test.ts`、`cacheAdmin.test.ts`（v3 分类 + 旧 v2 归 legacy 可清）、`e2e/llm-annotation-entries.spec.ts`（换视角 E2E）、`e2e/llm-annotation*.spec.ts`、`e2e/settings-llm*.spec.ts`；`pnpm verify` / `pnpm verify:full` 全绿。
