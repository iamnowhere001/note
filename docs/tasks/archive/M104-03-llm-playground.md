# M104-03 · 设置 › 智能 ·「大模型试一试」校样台

档位：L
何时读我：改 `components/settings/SettingsLlmPlayground.tsx`、`LlmPlaygroundParts.tsx`、`hooks/useLlmPlayground.ts`、`domain/ai/{playground,debugSession}.ts`、`design/{llmPlaygroundCopy,llmTaskCopy}.ts` 或 `styles/settings/llm-playground.css` 时。上游：M104-02 任务注册表与 `runLlmTask`、审定方案 v2 §4.2 / §5 / §7.1；设计稿：`设计稿-智能页-v2.html` 与 4 张 v2 截图（工作目录）；后续：M104-04 功能开关与用量账本。

## 目标
设置 › 智能新增「大模型试一试」校样台：按任务注册表渲染任务 chips，用示例 / 我的笔记 / 自己写三种素材，左页「会发出去」预览实际提示词与字数、右页「模型回的」渲染结果、耗时与 tokens；`runLlmTask(debug: true)` 运行不读写正式缓存；支持再跑 / 复制 / 本次参数（temperature、max_tokens、思考模式，仅本次）/ 调试记录（内存、最多 20 条、刷新即空）/ `⌘↵` 运行 / 移动端上下双页。

## 非目标
不做配置摘要收起、功能开关矩阵、分类型缓存统计与清除、用量账本（M104-04）；不新增或修改任何注册任务、提示词、输出契约、缓存键；不改 Worker / 数据库 / 同步；不新增依赖；文档要点 / 文档问答 / 相关挑选 / 标签建议四个后续任务不在本卡（注册后自动出现在 chips）。

## 视觉目标
- 参考图：`设计稿-智能页-v2.html` §「大模型试一试 · 校样台」与截图 `设计稿-v2-01-大模型增强与试一试.png`、`设计稿-v2-03-移动端.png`。
  1. 「对开校样」：一张 `--paper` 校样纸，左页「会发出去」右页「模型回的」，中缝由上下渐隐的发丝线，两页最小高度一致；组标题右侧渐隐线 + 灰色提示「校样台 · 不写缓存、不动笔记」只说一次。
  2. 左页提示词 11px 等宽 + 底部渐隐遮罩 +「展开全文 / 收起」，右上「约 N 字」；右页沿用页边朱批语言（2px 金线 + 衬线 15.5px 批注 + 金色描边徽标「大模型批注」），底部等宽小字 `输入 N · 输出 N tokens`。
  3. 全屏只有「运行」一个是墨色实心主按钮；激活 chip 浅金底 + 层级小字（旁注 / 洞见）；390 宽屏校样台改上下双页、运行按钮撑满、本次参数纵向排、无横向溢出。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 纯逻辑：示例素材与三来源 → 四任务输入组装、上下文摘要；调试记录（内存、20 条上限、usage 归并） | `domain/ai/playground.ts`、`domain/ai/debugSession.ts`（+ 各测试） | 单测：示例 / 自己写 / 我的笔记输入、对读配对与相关度、周次派生、地图建图与摘录、记录上限 | M104-02 |
| 2 | 文案与任务展示：任务名 / 层级、校样台全部文案与格式化（耗时、字数、tokens、调试记录、复制文本） | `design/llmTaskCopy.ts`、`design/llmPlaygroundCopy.ts`（+ 测试） | 单测：格式化与复制文本、4 任务标签层级、无成功类 Toast | — |
| 3 | 状态机 hook：配置 / 总开关订阅、三来源素材、任务 / 素材切换清结果、运行 / 再跑、调试记录、防连点与竞态丢弃 | `hooks/useLlmPlayground.ts`（+ `api/llm.ts` 的 `runLlmTask` 调 `debug: true`） | 单测 + E2E：运行 / 再跑 / 切任务清空 / 不写正式缓存 | 1、2 |
| 4 | 界面：校样台卡片（chips、来源分段、运行、对开校样、调试记录、脚注、本次参数、配置空态与总开关未开提示条）、`SettingsGroup` hint、本机试一试改名 | `components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`SettingsSmart.tsx`、`SettingsPrimitives.tsx`、`design/smartCopy.ts`、`styles/settings/{llm-playground.css,smart.css}`、`styles/settings.css` | E2E：空态 / 去填写 / 提示条 / 示例运行 / 展开全文 / 复制 / 再跑 / 地图结构化 / 我的笔记 / 自己写 / `⌘↵` / Esc / 记录清空；axe 0 serious | 3 |
| 5 | 证据与收尾：E2E 新用例、截图（1440 浅 / 深 + 390）自评、CHANGELOG、`close-card` | `e2e/settings-llm-playground.spec.ts`、`e2e/settings-smart.spec.ts`（分组改名）、任务卡与索引、`docs/architecture/overview.md` | `pnpm check`、`pnpm verify`、`pnpm verify:full`、截图自评 | 1–4 |

## 验收标准（可测）
- [x] 纯逻辑与文案：`playground.test.ts`、`debugSession.test.ts`、`llmPlaygroundCopy.test.ts` 覆盖四任务输入组装、示例 / 自己写 / 我的笔记、调试记录 20 条上限与格式化
- [x] 校样台四任务均可选并运行（chips 来自任务注册表，后续任务注册后自动出现）；示例直接可见「会发出去」提示词全文与「模型回的」结果、耗时、tokens（E2E）
- [x] 调试运行 `debug: true` 不读不写正式缓存；`localStorage` 中无 `note.annot.*` / `note.map.ai.*` 新键（E2E + 单测）
- [x] 三来源素材、展开全文 / 收起、再跑一次 / 复制、地图解读结构化（非原始 JSON）、调试记录最多 20 条且关闭设置或刷新即空、本次参数三项只作用于本次
- [x] 配置不完整空态 +「去填写」聚焦首个缺项；总开关关着可调试并有「立即启用」；`⌘↵` 运行；Esc 只收展开全文 / 本次参数不关设置弹窗；390 无横向溢出；截图自评 1440 浅 / 深 + 390；axe 0 serious
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；无新增依赖

## 涉及文件（预期）
`apps/web/src/domain/ai/{playground,debugSession}.ts`（+ 测试）、`design/{llmTaskCopy,llmPlaygroundCopy}.ts`（+ 测试）、`hooks/useLlmPlayground.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts,SettingsSmart,SettingsPrimitives}.tsx`、`design/smartCopy.ts`、`styles/settings/{llm-playground.css,smart.css}`、`styles/settings.css`、`e2e/{settings-llm-playground,settings-smart}.spec.ts`、`docs/tasks/{M104-03-llm-playground,README}.md`、`docs/architecture/overview.md`、`CHANGELOG.md`

## 规模 / 风险
约 15–18 文件 / 1100–1500 行（含测试与 E2E）。风险：新 CSS 文件受零散 px 棘轮约束（只用 tokens / rem）；地图示例需自建可解析地形（用 `buildCognitiveMap` 纯函数）；设置弹窗 Esc 与卡内 Esc 的冒泡先后（卡内 `preventDefault` 让设置弹窗让出）；`SettingsSmart` 现有 E2E 依赖「试一试」标题（本卡按审定方案改名「本机试一试」并同步断言）。

## 验收证据（L 档必填）
- 纯逻辑与文案：`pnpm --filter @note/web exec vitest run src/domain/ai/playground.test.ts src/domain/ai/debugSession.test.ts src/design/llmPlaygroundCopy.test.ts` → 3 文件 / 21 用例全过（四任务输入组装、三来源、对读配对与相关度、周次派生、地图建图与摘录、20 条上限、格式化与复制文本、4 任务层级标签）。
- 校样台四任务 / 三来源 / 参数 / 记录：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/settings-llm-playground.spec.ts` → 3 用例全过：四任务 chips 来自 `LLM_TASK_IDS`；示例运行显示提示词、约 N 字、批注正文、完成耗时、`输入 320 · 输出 48 tokens`、调试记录（任务/模型/耗时/tokens，最新在前，清空即消失）；周记 / 地图解读结构化（高地改名而非原始 JSON）；我的笔记下拉 2 条；自己写计数 12 / 500；本次参数 `temperature 0.3 / max_tokens 256 / thinking disabled` 随请求发出且不改写配置。
- 不写正式缓存：同 E2E 断言运行后 `localStorage` 中无 `note.annot.v2.*` 新键，调试记录只留内存。
- 配置空态 / 总开关提示 / `⌘↵` / Esc / 移动端：同 E2E 断言「去填写」聚焦 `#llm-api-key`、总开关关着显示提示条且「打开总开关」后消失、`Control+Enter` 再跑一次、Esc 只收展开全文与本次参数且设置弹窗仍在、390px 对开校样上下堆叠且 `scrollWidth ≤ clientWidth`。
- 守卫与回归：`pnpm check`（typecheck + 单测 + oxlint）通过；`pnpm verify:guards` 通过（1022 文件 / 317 文档，样式棘轮无新增）；`pnpm exec playwright test --config e2e/playwright.config.ts e2e/settings-llm.spec.ts e2e/settings-smart.spec.ts e2e/settings-llm-playground.spec.ts` → 10 用例全过；axe（`.llm-play`）0 serious / critical；`pnpm verify` 全绿（10.1s）；`pnpm verify:full` 全绿（`verify` + 218 passed / 5 skipped E2E，150.9s；首轮并发下既有 `docs-editor.spec.ts` 源码模式用例抖动一次，单跑通过，重跑全量通过）。

## 截图证据（UI / 样式卡必填）
- 1440 浅：`.screenshots/m104-03/desktop-light.png`；1440 深：`.screenshots/m104-03/desktop-dark.png`；390：`.screenshots/m104-03/mobile-light.png`、`mobile-light-result.png`（均配置好 mock 运行完成后截取）。
- 自评对照视觉目标：
  1. 对开校样一张纸：左「会发出去 / 约 552 字」、右「模型回的 / 完成 · 15 毫秒」，中缝上下渐隐发丝线；组标题右侧灰色提示「校样台 · 不写缓存、不动笔记」只出现一次。
  2. 左页 11px 等宽提示词底部渐隐 +「展开全文」，右页金色描边「大模型批注」+ 2px 金线衬线批注 + 等宽 `输入 486 · 输出 32 tokens`；全屏仅「运行」一个墨色实心主按钮，激活 chip 浅金底带「旁注」小字；深色主题对比度与层次同级。
  3. 390 宽校样台改上下双页、运行按钮撑满、素材卡与结果卡无横向溢出；移动端调试记录紧凑换行。

## 实际改动与偏差



- 任务 chips 按注册表动态渲染，当前注册表只有 M104-02 的 4 个任务（8 任务目标态里的文档要点 / 文档问答 / 相关挑选 / 标签建议属 M104-07/09，注册后自动出现）。
- 调试运行暂不计入用量账本（用量账本随 M104-04 落地），脚注只承诺「不写正式缓存、不改动笔记」。
- 总开关关着提示条的就地按钮文案用「打开总开关」（审定稿写作「立即启用」），避免与上方大模型配置在「测试通过」后出现的同名按钮冲突。
- Esc 收起展开全文 / 本次参数用窗口捕获阶段监听，保证运行后焦点落回 body 时也只收临时状态、不关设置弹窗。
- 新增文件：`domain/ai/{playground,debugSession}.ts`、`design/{llmTaskCopy,llmPlaygroundCopy}.ts`、`hooks/useLlmPlayground.ts`、`components/settings/{SettingsLlmPlayground,LlmPlaygroundParts}.tsx`、`styles/settings/llm-playground.css` 及 3 个单测、1 个 E2E；`styles/settings/dialog.css` 新增 `.settings-group-hint`；`design/smartCopy.ts` 分组名改「本机试一试」并同步 `e2e/settings-smart.spec.ts` 断言；`SettingsPrimitives.tsx` 的 `SettingsGroup` 增加可选 `hint`。
设置 › 智能新增「大模型试一试」校样台：四任务 chips（取自注册表）、示例 / 我的笔记 / 自己写三来源、对开校样（提示词 / 结果 / 耗时 / tokens）、再跑 / 复制、内存调试记录、本次参数、⌘↵ 与 390 纵排。
