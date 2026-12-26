# M104-04 · 设置 › 智能 · 功能开关 + 配置摘要态 + 缓存与用量

档位：L
何时读我：改 `domain/ai/{taskFlags,usageLedger,cacheAdmin}.ts`、`domain/prefs/llmPrefs.ts`、`hooks/useLlm.ts`、`components/settings/{SettingsLlm,SettingsLlmFeatures,SettingsLlmCacheUsage,SettingsSmart}.tsx`、`design/llmControlCopy.ts`、`styles/settings/llm-controls.css` 或正式入口门控时。上游：M104-02 注册表与 `runLlmTask`、M104-03 校样台、审定方案 v2 §4.1 / §6 / §7.2 / §7.4；设计稿：`设计稿-智能页-v2.html`、`设计稿-v2-01/02/04`。

## 目标
- 配置摘要态：配置有效且已开启时「大模型增强」收起为一行摘要（服务商 / 模型 / 掩码 Key / 最近连接状态与耗时 +「修改配置」），改坏配置自动展开并标「待完成配置」；「清除大模型缓存」移出配置区。
- 大模型功能：每项一个开关（当前 4 个注册任务：单卡批注 / 对读批注 / 周记批注 / 地图解读，行首层标签 旁注 / 洞见）；关闭后对应正式入口立即隐藏、缓存保留，重开恢复读取。
- 缓存与用量：按类型统计与清除（大模型批注 / 对读 / 周记 / 地图 / 旧版缓存）+ 全部清除；本机用量账本（每次真实请求含调试记 1 条；次数、tokens（无 usage 不估算）、按任务分布、按天近 30 天；本月展示次数 / tokens / 分布 + 重置；只存本机、不进同步备份）。

## 非目标
不新增 / 修改注册任务、提示词、输出契约或缓存键（文档要点等后续任务属 M104-05–10）；不新增依赖；不改 Worker / DB / 同步；不做人民币估算、预算上限或自动降级；不迁移旧缓存内容。

## 视觉目标
- 参考图：`设计稿-v2-01-大模型增强与试一试.png`、`设计稿-v2-02-功能开关与用量.png`、`设计稿-v2-04-缓存与用量.png`。
  1. 配置摘要：卡片头部保留图标 / 标题 / 状态胶囊 / 开关；摘要行单行排 服务商 · 模型 · 密钥掩码 · 连接状态（金 / 灰小字）·「修改配置」文本按钮；下方隐私说明仍只出现一次。
  2. 大模型功能：一个 `--surface` 纸卡内多行，行首小标签（旁注 / 洞见，浅金底）+ 标题 + 一行说明 + 右侧开关；组标题右侧灰色提示「关掉某一项只隐藏它的入口，缓存保留」。
  3. 缓存与用量：纸卡内上半「本机缓存」（共 N 条 · 约 N KB +「全部清除」+ 分类型 chip 带数量与「清除」，空态一行中性字）；下半细分隔线后「本月用量」+「只在这台设备」小徽标 +「重置」，大字等宽 `N 次 · N tokens` 与任务分布；卡外一行脚注说明只本机记账；390 宽纵向收拢无横向溢出。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 纯逻辑：任务开关存储、用量账本（聚合 / 30 天裁剪 / 月切换 / 损坏值）、缓存分类统计与分类型清除、连接状态存储 | `domain/ai/{taskFlags,usageLedger,cacheAdmin}.ts`、`domain/prefs/llmPrefs.ts`（+ 测试） | 单测：缺省关闭/默认开、损坏值、20 条 / 2KB 上限、月份切换、分类准确 | M104-02 |
| 2 | 统一记账：`runLlmTask` 非缓存返回（含 debug）记入账本（调试桶），不写缓存行为不变 | `api/llm.ts`（+ 测试） | 单测 / E2E：成功、沉默、失败、debug 各记一次次数；缓存命中不重复计 | 1 |
| 3 | 文案与入口门控：摘要 / 开关 / 缓存 / 用量文案与格式化；`useLlmTaskReady` 接 6 个正式入口（卡片菜单 / 批注 / 对读 / 周记 / 地图 / 回顾问句） | `design/llmControlCopy.ts`（+ 测试）、`design/llmPlaygroundCopy.ts`、`hooks/useLlm.ts`、`components/review/{AnnotationNote,AnnotationEntry,WeeklyAnnotation}.tsx`、`components/notes/AnnotationMenuItem.tsx`、`views/{RelatedDialog,CognitiveMapView,ReviewView}.tsx` | 单测 + E2E：关开关入口消失、重开恢复缓存 | 1、2 |
| 4 | 设置界面：配置摘要 / 展开与改坏自动展开；大模型功能分组；缓存与用量分组（分类型清除、账本展示、重置）；移除旧清缓存按钮 | `components/settings/{SettingsLlm,SettingsLlmFeatures,SettingsLlmCacheUsage,SettingsSmart}.tsx`、`styles/settings/llm-controls.css`、`styles/settings.css` | E2E：摘要 / 修改配置 / 改坏展开 / 开关 / 分类型清 / 全部清除 / 用量重置 / 刷新持久；axe 0 serious | 3 |
| 5 | 证据与收尾：更新既有 E2E 适配新流程、新 E2E、截图（1440 浅 / 深 + 390）自评、overview、CHANGELOG、`close-card` | `e2e/{settings-llm,settings-llm-playground,settings-llm-controls}.spec.ts`、任务卡与索引、`docs/architecture/overview.md` | `pnpm check`、`pnpm verify`、`pnpm verify:full`、截图自评 | 1–4 |

## 验收标准（可测）
- [x] 配置摘要态展示服务商 / 模型 / 掩码 Key / 最近连接状态与耗时 +「修改配置」；点开回到表单，改坏配置自动展开并标「待完成配置」
- [x] 4 个当前任务开关默认开、可关；关某项后其正式入口完全不渲染、重开即恢复已有缓存；行首层标签与说明齐全
- [x] 缓存与用量按类型统计准确并可按类型 / 全部清除，清后统计归零；关闭的任务在缓存行标「已关闭」；空态文案正确
- [x] 本机用量账本每次真实请求（含调试桶）计 1 次，tokens 有 usage 才累加、无 usage 显示未提供，月度 / 按任务 / 近 30 天按天聚合，可重置，刷新仍在且 localStorage 体积 < 2KB、不落同步 / 备份
- [x] 「清除大模型缓存」已从配置区迁到缓存与用量；单测覆盖存储缺省与损坏值；E2E 覆盖摘要 / 开关 / 清缓存 / 用量；截图自评 1440 浅 / 深 + 390；axe 0 serious
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/ai/{taskFlags,usageLedger,cacheAdmin}.ts`、`domain/prefs/llmPrefs.ts`、`api/llm.ts`、`hooks/useLlm.ts`、`design/{llmControlCopy,llmPlaygroundCopy}.ts`、`components/review/{AnnotationNote,AnnotationEntry,WeeklyAnnotation}.tsx`、`components/notes/AnnotationMenuItem.tsx`、`views/{RelatedDialog,CognitiveMapView,ReviewView}.tsx`、`components/settings/{SettingsLlm,SettingsLlmFeatures,SettingsLlmCacheUsage,SettingsSmart}.tsx`、`styles/settings/llm-controls.css`、`styles/settings.css`、`e2e/{settings-llm,settings-llm-playground,settings-llm-controls}.spec.ts`、`docs/tasks/{M104-04-llm-controls,README}.md`、`docs/architecture/overview.md`、`CHANGELOG.md`（+ 各测试）

## 规模 / 风险
约 18–22 文件 / 1100–1500 行（含测试与 E2E）。风险：既有 `settings-llm.spec.ts` 流程随摘要收起变化需同步适配（非弱化断言）；`runLlmTask` 单测在 Node 无 localStorage 需安全降级；关闭总开关或某功能开关后缓存不删、入口不渲染（禁止灰按钮）。

## 验收证据（L 档必填）
- 纯逻辑与文案单测：`domain/ai/taskFlags.test.ts`（3）、`usageLedger.test.ts`（4）、`cacheAdmin.test.ts`（4）、`design/llmControlCopy.test.ts`（4）、`domain/prefs/llmPrefs.test.ts`（5）、`api/llmTask.test.ts`（新增「每次非缓存运行（含调试、沉默、失败）计入本机用量；缓存命中不重复计」），6 文件 28 用例全过；`runLlmTask` 记账单测覆盖成功 / 缓存命中 / 调试 / 沉默 / 500 失败，缓存命中不重复计，无 usage 计 missing 不估算。
- 摘要与展开 E2E（`e2e/settings-llm-controls.spec.ts`）：摘要展示服务商 / 模型 / `••••••••7c1d` / 尚未测试连接；「修改配置 / 收起配置」往返；测试连接后收起显示 `连接正常 · …`，刷新仍在；清空模型自动展开、胶囊变「待完成配置」、缺项提示与字段错误可见、无收起按钮；恢复模型后连接状态失效回到「尚未测试连接」；axe 0 serious。
- 功能开关 E2E：4 项行、层标签 3 旁注 + 1 洞见；关闭「大模型批注」落 `note.llm.taskFlags`，缓存计数保留且 chip 标「已关闭」；刷新后卡片菜单不再渲染「请它批注 / 查看批注」；重开开关入口恢复、点「查看批注」直接读缓存且请求数仍为 1。
- 缓存与用量 E2E：5 类种子缓存统计「共 5 条」，按类清「对读」反馈 `已清除 1 条对读缓存。` 且其余保留；校样台调试运行后用量区显示 `1 次 · 368 tokens` / `调试 1` / `只在这台设备`，刷新仍在；重置后 `0 次 · 0 tokens` 且账本键移除；全部清除反馈 `已清除 4 条大模型缓存。`、空态与 `共 0 条`，`note.other.keep` 与 API Key 保留；axe `.llm-cache-body` / `.llm-usage-row` / `.llm-feature-row` 0 serious。
- 文档与历史 E2E 适配：`e2e/settings-llm.spec.ts`（测试连接前先「修改配置」，清缓存在「缓存与用量」点「清除大模型批注」断言 `已清除 1 条大模型批注缓存。`）、`e2e/settings-llm-playground.spec.ts`（摘要显示模型，点「修改配置」核对原值）；`e2e/settings-llm.spec.ts`、`settings-llm-playground.spec.ts`、`settings-smart.spec.ts`、`settings-llm-controls.spec.ts` 全过。
- 质量门：`pnpm check` 全绿（typecheck + 单测 + oxlint 0 error）；`pnpm verify` 全绿（10.3s）；`pnpm verify:full` 全绿（221 passed / 5 skipped，156.8s，含视觉快照）。

## 截图证据（UI / 样式卡必填）
- 目录 `.screenshots/m104-04/`（脚本：工作目录 `m104-04-shots.cjs`）：`desktop-light-{summary,controls,cache}.png`、`desktop-dark-{summary,controls,cache}.png`、`mobile-light-{summary,controls,cache}.png`（1440×900 浅 / 深，390×844 浅）。
- 自评：① 摘要行与头部胶囊 / 开关同一张纸卡，标签用浅灰小字、值用正文与等宽，连接正常为金色带 ✓，右侧「修改配置」退为文本按钮，信息层级与 v2-01 一致；② 功能行小标签浅金底（旁注）/ 纸底（洞见）不抢标题，四行开关纵向对齐，分隔发丝线贯穿卡片；③ 缓存与用量同卡内：计数 chip 紧凑、用量大字为衬线体 + 灰色分布，「只在这台设备」小徽标不喧宾；深色下对比与层级正常，390 宽摘要折两行、卡片无横向溢出、按钮可达。

## 实际改动与偏差


- 实际规模：约 33 文件 / 新增约 1850 行（含测试、E2E、样式与文档）；按提交守卫拆为两个同卡提交（逻辑与门控 → 设置界面 / E2E / 文档 / close-card）。
- 偏差 1（分期）：功能开关按当前任务注册表只实现 4 项（大模型批注 / 对读批注 / 周记批注 / 认知地图解读）；设计稿 v2-02 的「本周一页 / 文档 AI / 想起另一条 · 大模型挑选 / 标签建议」属 M104-05–10，注册后补文案行即可自动出现在本分组。
- 偏差 2（文案）：摘要沿用现有表单标签「API Key」（非设计稿「密钥」），保持同卡上下文一致；配置脚注（`llmFootNote`）只在展开表单显示，摘要态不重复说明，隐私边界仍由分组脚注常驻。
- 偏差 3（记账边界）：`runLlmTask` 对配置不完整（`config` / `off`）不发请求不记账；真实发出的失败响应记 1 次但 tokens 计 missing；沉默也记 1 次；缓存命中不记账。关闭功能开关只隐藏入口，不拒绝缓存读取以外的运行时调用（入口已不可触发）。
- 偏差 4（可访问性）：用量徽标与「已关闭」小标签的灰字从 `--ink-muted` 提到 `--ink-muted-strong`，修复 axe 在 `--panel` 底上 4.48:1 的 serious 对比度违规。
设置 › 智能：配置摘要收起、任务级功能开关门控、按类型缓存统计清除与本机用量账本（含调试桶），补齐单测与 E2E
