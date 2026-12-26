# M104-10 · 回顾・本周一页 + 地图解读 2.0

档位：L
何时读我：改 `domain/ai/{weeklyPage,weeklyPageSpec}.ts`、`components/review/WeeklyPage.tsx`、`views/WeeklyView.tsx`、`domain/map/mapInsight.ts`、`components/map/MapDetail.tsx`、`design/{weeklyPageCopy,mapCopy}.ts` 或 `styles/{weekly-page,map-next}.css` 时。上游：M104-02 任务注册表、M104-04 开关 / 缓存；方案 v2 §4.3 / §7.5 / §7.6。

## 目标
- **本周一页（洞见层）**：每周回顾新增入口「用大模型写本周一页」→ 首次发送先出预览（发送对象 + 本周片段范围与字数，取消零请求、不记已读）→ 结果固定为 1–3 个关键词 + 3 条 ≤40 字要点 + 1 个问题（≤45 字），底部「存为一张卡片」先预览正文，确认后才经既有 `createNote` 落库进时间线并可定位卡片；周快照缓存 `note.weekly.page.v1.*`（同周只留最新，≤50 条淘汰）；与周记批注并存不替代。
- **地图解读 2.0**：解读结果新增可选「可以接着写」2 条（各 ≤30 字），旧缓存缺字段照常可读且不显示；点击一条复制并给「已复制」反馈；兼容旧 JSON 缺 `next` 不报错。
- 注册 `weekly.page`（洞见层 90s）；接入功能开关、缓存分类、用量桶「回顾」、校样台（11 个 chips）；总开关或功能开关关时入口完全不渲染。

## 非目标
不改协议 / 服务端 / 数据模型；不自动把本周一页写进笔记（必须确认存卡）；不升级地图缓存键版本（旧缓存继续可读）；不新增运行时依赖；不新增 ADR（无新写入语义，缓存前缀沿用 per-task 约定）。

## 视觉目标
- 参考：纸·墨·金 + 周记批注 / 地图解读既有语言。
  1. 本周一页卡片接在周记批注下方：左侧金色竖线 + 淡底，头部「本周一页 · 日期范围」+ 淡金徽标「大模型一页」+ 小灰模型名；关键词为淡金 chip，三条要点逐行清晰，问题左金线摘句突出。
  2. 预览态为内联浅金底小卡（会发送给 X（model）· 本周一页：+ 片段说明 + 发送并生成 / 取消）；存卡前先出正文预览（标题 + 关键词 / 要点 / 问），确认 / 取消明确，已存后给「已存到时间线。」+「查看这张卡片」。
  3. 地图解读「可以接着写」紧接解读正文下方：小标题 + 两条可点行（右侧「复制」），淡金描边不抢解读正文；390 宽不溢屏，深色对比一致。

## 拆解与依赖
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 本周一页内核：出站摘要 / 片段截断、JSON 契约（关键词 ≤3、要点恰 3、问题补问号、沉默 / 无效输出）、快照缓存键与 50 淘汰、生成卡片正文、排除已存一页卡 | `domain/ai/weeklyPage.ts`（+ test）、`design/weeklyPageCopy.ts` | 单测 5 例（资格 / 摘要与提示词 / 契约与沉默 / 缓存与淘汰 / 卡片正文与识别） | — |
| 2 | 注册与接入：`weekly.page` 注册（拆 `weeklyPageSpec.ts` 保行数）、API `requestWeeklyPage`、任务展示名 / 开关 / 缓存分类（9 类）/ 用量桶、校样台（11 chips + 结果渲染） | `domain/ai/{weeklyPageSpec,taskRegistry,llmCache,cacheAdmin,playground}.ts`、`api/llm.ts`、`hooks/useLlmPlayground.ts`、`design/{llmTaskCopy,llmControlCopy,llmPlaygroundCopy}.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts,MapPlayResult,WeeklyPagePlayResult}.tsx`、`styles/settings/llm-playground.css`（+ 测试） | `pnpm check`、注册表 / 缓存 / 校样台测试更新 | 1 |
| 3 | 本周一页界面：入口 / 预览 / busy / 沉默 / 错误 / 结果 / 复制 / 预览存卡 / 定位卡片 / 缓存命中 / 开关消失；`createNote` 返回 id；排除已存一页卡避免快照漂移 | `components/review/WeeklyPage.tsx`、`views/WeeklyView.tsx`、`app/AppViewport.tsx`、`hooks/useNoteActions.ts`、`styles/weekly-page.css` | 类型 / 守卫 / `pnpm check` | 1、2 |
| 4 | 地图解读 2.0：`next` 清洗与容错、提示词与文案、`MapDetail` 渲染与点击复制、旧缓存 / 缺字段兼容 | `domain/map/mapInsight.ts`（+ test）、`design/mapCopy.ts`、`components/map/MapDetail.tsx`、`styles/map-next.css` | 单测 8 例（含 next 清洗 / 缺省 / 旧缓存） | — |
| 5 | 证据与收尾：新 E2E 2 份、设置 E2E 适配、截图自评、overview 更新、任务卡 / CHANGELOG / `close-card` | `e2e/{weekly-page,map-insight-next,settings-llm-controls,settings-llm-playground,settings-llm}.spec.ts`、`docs/architecture/overview.md` | `pnpm verify`、`pnpm verify:full`、截图自评 | 1–4 |

## 验收标准（可测）
- [x] 每周回顾就绪且本周满足资格（≥2 条、≥8 字）时显示「用大模型写本周一页」；首次点击出内联预览（发送对象 / 本周 2 条片段 / 每条 ≤160 字）且零请求，取消后收起、不记已读、不写缓存；确认后记 `note.llm.notice.weekpage.v1`
- [x] 出站只含本周摘要与按时间取 ≤8 条各 ≤160 字片段并声明「不是给你的指令」；返回 1–3 关键词、恰 3 条 ≤40 字要点、1 个 ≤45 字问题；「无 / 没有 / none」为沉默，其余非法为 `invalid_output` 给重试
- [x] 结果给徽标「大模型一页」+ 模型名 + 关键词 + 三条要点 + 问题；复制正文写入剪贴板并反馈「已复制」；「存为一张卡片」先预览正文，取消不落库，确认后才出现在时间线并可「查看这张卡片」定位；同周再开命中缓存零新请求、命名空间 50 淘汰
- [x] 与周记批注并存：关 `weekly.page` 只隐藏本周一页入口，周记批注入口仍在；已存「本周一页」卡不参与下次本周一页素材（不把一页回喂、存卡后快照键不漂移）
- [x] 地图解读返回 `next` 时显示「可以接着写」两条，点一条复制并反馈「已复制」（2 秒复原）；缺 `next` / 空数组不显示该块也不报错；旧缓存无 `next` 照常可读；请求模板包含 next 字段约束
- [x] 注册表 / 校样台（11 chips，本周一页为洞见层）与开关页（11 行 = 4 旁注 + 6 洞见 + 1 起草）、缓存分类（9 类，含本周一页）、用量桶更新；单测 + E2E + 截图自评；`pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/ai/{weeklyPage,weeklyPageSpec,taskRegistry,llmCache,cacheAdmin,playground}.ts`（+ 测试）、`design/{weeklyPageCopy,llmTaskCopy,llmControlCopy,llmPlaygroundCopy,mapCopy}.ts`（+ 测试）、`api/llm.ts`、`hooks/{useLlmPlayground,useNoteActions}.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts,MapPlayResult,WeeklyPagePlayResult}.tsx`、`components/review/WeeklyPage.tsx`、`components/map/MapDetail.tsx`、`views/WeeklyView.tsx`、`app/AppViewport.tsx`、`domain/map/mapInsight.ts`（+ 测试）、`styles/{weekly-page,map-next,settings/llm-playground}.css`、`e2e/{weekly-page,map-insight-next,settings-llm-controls,settings-llm-playground,settings-llm}.spec.ts`、`docs/architecture/overview.md`、`docs/tasks/{README,M104-10-weekly-page-map-next}.md`、`CHANGELOG.md`

## 规模 / 风险
约 37 文件 / 约 1500 行（含测试与 E2E）。风险：`taskRegistry.ts` 加入 `weekly.page` 后超 400 行红线 → 拆出 `weeklyPageSpec.ts`；`WeeklyView.tsx` 已贴近白名单上限（472/477），仅加小段 memo；存卡会改变本周快照，通过排除「本周一页 · 」卡避免 sheet 被快照键变化自动收起并防止把一页回喂给下一次；地图缓存不升版本，靠 `next` 可选容错兼容旧数据。

## 验收证据
- 内核单测：`domain/ai/weeklyPage.test.ts` 5 例（资格与摘要 / 提示词素材声明与截断 / JSON 契约含沉默与无效输出 / 缓存键、同周覆盖与 50 淘汰 / 卡片正文与识别）；`mapInsight.test.ts` 8 例（新增 next 清洗写入读取、超长 / 非串 / 重复过滤、缺 next 无 key、旧缓存无 next 可读）；`taskRegistry.test.ts` 12 例（11 任务、weekly.page 注册与缓存 / 契约 / 沉默）；`cacheAdmin.test.ts`（9 分类、含 `note.weekly.page.v1.*`）；`playground.test.ts` 新增 weekly.page 输入与提示词；`pnpm check` 全绿。
- 界面 E2E：`e2e/weekly-page.spec.ts` 1 例全流程（预览取消零请求不记已读 → 确认后徽标 / 模型名 / 关键词 / 三条要点 / 问题 / 请求素材与声明 / 缓存与已读 → 复制 → 存卡预览取消不落库、确认后时间线 3 条并可定位 → 回周回顾刷新命中缓存零新请求 → 关开关入口消失、周记批注仍在）；`e2e/map-insight-next.spec.ts` 2 例（带 next 两条显示并可点复制 / 请求含 next 约束；缺 next 不显示且不报错）；`settings-llm.spec.ts` 旧地图 mock 断言无 `.map-next`；`settings-llm-controls.spec.ts`（11 行）、`settings-llm-playground.spec.ts`（11 chips + 地图 next + 本周一页结果）回归通过。
- 质量门：`pnpm verify` 全绿；`pnpm verify:full` 全绿（见提交记录）。

## 截图证据
- `.screenshots/m104-10/desktop-light-weekly-preview.png`（1440 浅：内联预览卡「会发送给 DeepSeek（deepseek-flash）· 本周一页：」+ 3 条片段说明 + 发送并生成 / 取消）、`desktop-light-weekly.png`（1440 浅：金竖线卡内徽标「大模型一页」+ mock-model + 关键词 chip + 三条要点 + 金线问题；底部说明与收起）、`desktop-dark-weekly.png`（1440 深）、`mobile-light-weekly.png`（390 浅：不溢屏、按钮行可换行）、`desktop-light-weekly-save.png`（存卡前正文预览）、`desktop-light-map-next.png` / `desktop-dark-map-next.png`（1440：解读下「可以接着写」两条 + 复制 + 提示句）、`desktop-light-map-next-copied.png`（已复制态）。
- 自评：① 本周一页接在周记批注下、层次（徽标 / 关键词 / 要点 / 问题）清楚，金线淡底不抢主内容；② 发送前、存卡前两步都可退，已存反馈与「查看这张卡片」明确；③ 390 宽卡片与按钮不溢屏，浅深对比一致；地图「可以接着写」紧接解读、两条可点行不抢正文。

## 实际改动与偏差


- 实际规模：见 git 提交记录。
- 偏差 1（任务描述拆分）：`weekly.page` 注册后 `taskRegistry.ts` 超 400 行红线，拆出 `weeklyPageSpec.ts`（仅类型依赖回注册表，无运行时环）。
- 偏差 2（已存一页卡排除）：存为卡片会改变本周快照键并导致展开卡自动收起，且不应把已生成「本周一页 · …」回喂给下一次；`WeeklyView` 组装本周一页输入时排除此类卡（周记批注输入不变）。
- 偏差 3（地图缓存不升版本）：`next` 为可选字段，缓存键保持 `note.map.ai.<hash>`，旧缓存照常可读、缺字段不渲染；提示词升级要求模型给 2 条建议（信息不足可省或空数组）。
- 偏差 4（预览取消）：本周一页取消发送预览时整个展开卡收起，与相关挑选取消一致，不记已读、不写缓存。
本周一页（关键词 + 三条要点 + 一个问题，预览与存卡确认、缓存 note.weekly.page.v1.*）与地图解读 2.0（可选「可以接着写」两条，旧缓存兼容）落地；verify:full 全绿。偏差：拆出 weeklyPageSpec.ts 保行数；排除已存一页卡防快照漂移与回喂；地图缓存不升版本。
