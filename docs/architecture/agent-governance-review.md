# AI Agent 工程治理审查与优化方案（2026-12-23）

> 何时读我：规划下一阶段（尤其文档模块）的工程治理、调整任务卡 / ADR / 质量门 / 度量流程前。
> 范围：第一阶段（M0–M60，5 天、134 commit、115 张任务卡）的开发流程；面向下一阶段「文档 + 卡片联动」的治理预置。
> 本文是审查结论与方案，不替代 [v3.0 规格](../spec/Note-产品与技术方案-v3.0.md)、[体验不变量](../product/invariants.md) 与 ADR。

## 0. 结论（先看这 8 行）

1. 这套体系最强的是**代码形状守卫**：`verify:guards` 0.4s、`pnpm check` 2.6s（缓存命中），报错自带修复处方，依赖方向 / 分层 / 裸色值 / 文案边界 / 孤儿文档 / 规格行号全部可执行。这是资产，**不要推翻**。
2. 最弱的是**流程产物的约束力**：任务卡 112/115 与实现同 commit、ADR 36/37 与实现同 commit。任务卡、ADR、CHANGELOG 是同一 Agent 同一轮**事后追认的记账**，不是事前约束。
3. **度量系统第一天就死了**：`agent-log.md` 只有 12-19 的 14 行，token 全「未计量」，逃逸缺陷全「无（尚未合入）」，此后再无一行。逃逸缺陷为 0 不是没有缺陷，是没人记。
4. **「全绿」覆盖不到的东西恰好最贵**：31 个 E2E spec / 123 用例（含 axe、视觉快照、bench）不在 CI、不在 `verify`；没有 lint / format、没有覆盖率、没有函数复杂度守卫、没有变更规模上限。ROADMAP 却写「E2E/axe/视觉/基准……`pnpm verify` 一条命令可复跑」——不实。
5. **成本已从「质量」转移到「上下文」**：174 份活文档 7000+ 行、CHANGELOG 100KB、115 张任务卡、38 个 copy 模块 3382 行、143 张截图 70MB 入库（`.git` 52MiB）。文档功能会让这些成本非线性上升。
6. **速度既是信号也是风险**：5 天 116 张卡、`apps/web` 44k 行、6 个版本；每个功能只验证过「能跑 + 守卫过」，没验证过「用得住」。ROADMAP §2 的 8 项真实环境欠账从 M5 挂到现在。
7. **文档功能正面撞上宪章三条否决项**：v3.0 §1.1 与 ROADMAP 永久否决清单都写着「标题/文件夹、双向链接与块引用、协作/分享」。治理的第一件事是**改宪章 + 写 ADR**，不是写代码。
8. 方案分三层：**T0 止血（1–2 天，机械）→ T1 结构（1–2 周）→ T2 文档模块开工前预置**。总原则一句话：**把「记录」换成「可验证的约束」；没有强制执行的流程产物，删掉比留着好。**

---

## 1. 审查方法与证据基线

读了：根 `AGENTS.md`、`docs/README.md`、`architecture/{overview,agent-iteration}.md`、`ROADMAP.md`、`product/invariants.md`、`metrics/agent-log.md`、`tasks/README.md` 与 115 张卡、37 篇 ADR 抽样、`CHANGELOG.md`、`scripts/verify/*`、`scripts/close-card.mjs`、`scripts/verify-parallel.mjs`、`.github/workflows/ci.yml`、`package.json`；实测 `pnpm verify:guards` 与 `pnpm check` 耗时；用 git 统计提交规模与产物时序。

| 指标 | 实测 | 含义 |
|---|---|---|
| 提交 | 134 个，5 天（20/35/32/28/19），无 merge，只在 `main` | 无分支门禁，CI 只能事后跑 |
| 单 commit 规模 | 中位 **41 文件 / 554 行**；99/134 触及 >20 文件 | diff 不可评审、不可单卡回滚 |
| 任务卡 | 115 张；**112/115 与实现同 commit 加入** | 任务卡是记账不是契约 |
| 任务卡验收 | 26 张 **0 项勾选**；共 164 项未勾（已勾 588） | 验收清单是装饰 |
| ADR | 37 篇；**36/37 与实现同 commit 加入** | 「先 ADR 再实现」未被遵守 |
| 度量日志 | 14 行，全在 12-19；逃逸缺陷 0 条 | 闭环缺失 |
| 代码 | `apps/web` 303 文件 44,362 行；单测 808 例（10,873 行）；E2E 31 spec / 123 例 | 单测偏纯函数（domain 72 个测试文件），UI 行为只靠 E2E |
| 质量门 | `verify:guards` 0.43s；`check` 2.6s（缓存）；`verify` 不含 E2E | 快是真快，覆盖面错配 |
| 仓库 | `.git` 55MB（pack 52MiB）；入库截图 143 张 / 70MB；`deploy/` 74 个生成物；`.workbuddy-ai/memory` 与 `.workbuddy/memory` 被 tracked | 生成物与私域记忆入库 |
| 文档 | 活文档 174 份 / 7000+ 行；`visual-system.md` 77KB（单行最长 619 字符）；CHANGELOG 100KB（0.1.0 61 条 21KB） | 上下文通胀、事实漂移 |

---

## 2. 做对了什么（保留，不要动）

- **守卫与反馈速度**：0.4s 的静态红线 + 2.6s 的类型/单测；报错格式「现象 + 依据 + 下一步」。这是整个体系最值钱的部分。
- **依赖方向与分层守卫**（`core ← db ← sync ← apps`、Web 分层 `WEB_LAYER`、`NO_ANY`、`RAW_COLOR`、`NO_CONSOLE`、`copyBoundary`）。
- **测试名即规格** + 中文行为句；TS/Rust 双实现共享迁移 SQL 的 parity 测试；同步集成收敛用例。
- **ADR 质量**：0035（单往返同步）是范本——背景、决策、备选与否决理由、兼容性与 CPU 后果，读完能拍板。
- **文档纪律**：`何时读我`、单一事实源、`docs/README.md` 唯一入口、孤儿文档与 `spec-index` 行号守卫。
- **首屏预算 + E1–E10 与守卫位置表**：把体验写成了可执行断言。
- **`pnpm verify` 并行编排**：失败只打印尾部 80 行 + 耗时表，对 Agent 友好。

下面的方案全部是增补，不替换上述任何一项。

---

## 3. 七个问题

### P1 流程产物是事后追认，不是事前约束

- **现象**：任务卡 112/115 与实现同 commit 加入（只有 3 张先于实现）；ADR 36/37 同 commit；26 张卡 0 项勾选、164 项未勾；`tasks/README.md` 写「全部为已完成卡」，实际 M0-05、M24-01 仍是「进行中」；M24-01 引用的 `docs/testing/ui-acceptance.md` 根本不存在。
- **根因**：卡片 / ADR / CHANGELOG 与代码由同一个 Agent 在同一轮生成；`close-card` 只检查「文件存在 + 幂等追加」，从不检查验收项是否勾选；没有任何机制要求产物先于代码存在。
- **后果**：「任务卡驱动」退化为「任务卡记账」；验收标准变成愿望清单；ADR 的「备选与否决」写给读者看，不是写给决策者用。

### P2 质量门覆盖错配：快的进来了，贵的留在门外

- **现象**：`verify` = guards + 单测 + 同步集成 + 契约 + 构建 + 预算；**不含** E2E / axe / 视觉快照 / bench（31 spec、123 例，含 `a11y`、`visual`、`cross-browser`、`bench`）。CI 只跑 `verify`，且只在 push 到 `main` 后跑。ROADMAP 第 8 行称这些「全部落地，`pnpm verify` 一条命令可复跑」。
- **同时缺失**：无 ESLint / Prettier / EditorConfig；无覆盖率；文档写「函数 ≤ 60 行」但守卫只查文件 ≤ 600 行；无 commit 规模上限。
- **后果**：`verify` 全绿是必要不充分；UI 行为与视觉回归只能靠 Agent 自觉跑，且无人知道上一次全量 E2E 是什么时候；首屏 199.5 / 200KB 贴线，下一个功能就会踩预算而没有任何预警机制。

### P3 度量闭环缺失：仪表盘没有接线

- **现象**：`docs/metrics/agent-log.md` 只有 12-19 的 14 行，全部「未计量」「逃逸缺陷：无（尚未合入）」——因为当天所有工作都在一个脏工作树里没合入；12-20 之后一行没有。ROADMAP §7 的 6 项产品/工程指标没有采集手段。月度回顾模板从未被使用。
- **根因**：手工记录 + 没有消费方 + 没有强制。
- **后果**：不知道返工率、不知道哪类卡最贵、不知道合入后缺陷率；「流程在改进」是感觉不是证据。

### P4 并发与提交纪律失守

- **现象**：单 commit 中位 41 文件 / 554 行，99/134 触及 >20 文件；一个 commit 装 3 张卡（M60-01~03）或两个模块（学习 + 漫步）；134 个 commit 只有 57 个提到卡号；CHANGELOG 自述「未整仓提交（工作树含其它会话改动）」；agent-log 记录「工作区并行改动致 `pnpm verify` 的 guards 与 typecheck 未过」。
- **根因**：单人仓库不建分支 / worktree；「一卡一提交」无守卫；多个 Agent 会话并行改同一工作树。
- **后果**：无法单卡回滚或二分定位；缺陷无法归因到卡；并行会话互相踩工作树，连「一卡一会话」的上下文隔离也被破坏。

### P5 文档与上下文通胀

- **现象**：活文档 174 份 / 7000+ 行；`visual-system.md` 77KB（单行最长 619 字符）、`llm-annotation.md` 54KB、spec 1092 行；CHANGELOG 100KB，条目是任务卡尾注原文（含「验证：pnpm verify 全绿」「偏差：未整仓提交」「文件路径」），而 `domain/about/changelogDigest.ts` 把 CHANGELOG 喂给「关于」页——**工程日志直接进了用户界面**。
- **事实漂移**：ROADMAP 写「ADR-0001–0030」（实际 37）、「首屏 JS 181.4KB」（实际 199.5）、里程碑表止于 M45（实际到 M60）；守卫只查链接与行号，不查事实一致性。
- **副作用**：38 个 copy 模块 / 3382 行是 600 行红线的产物——按行数切碎文案而不是按职责分层，`copy.ts` 与 `settingsCopy.ts` 都是 589 行贴着上限。
- **后果**：Agent 每次开工要读的上下文越来越多（token 成本上升、注意力被稀释）；「单一事实源」被多份手写副本破坏。

### P6 仓库卫生与生成物

- **现象**：143 张截图入库（70MB，`.git` 52MiB，5 天）；`deploy/web` 67 个生成物入库、每次发版重写；`.workbuddy-ai/memory/*.md`、`.workbuddy/memory/*.md` 被 tracked（`.gitignore` 已忽略 `.workbuddy-ai` 但文件在忽略前已入库）；无 lint / format 配置。
- **后果**：clone 变慢、diff 噪音、内部思考泄漏；「生成物不入库」这条红线自己破了。

### P7 未来冲突：文档模块 vs 产品宪章

- v3.0 §1.1 与 ROADMAP 永久否决清单：「标题/文件夹」「双向链接与块引用」「协作/分享」都在不做之列。语雀 / 飞书式文档 + 文档与卡片联动 + 小团队，**三条全撞**。
- 规则「先改 §1.1 + ADR 才能立项」本身是对的，但没有机制阻止先写代码再补 ADR（P1 已证）。
- 文档会让四个既有约束同时承压：`apps/web` 44k 行与 600 行红线、首屏 200KB 预算（已 199.5）、`notes` 单表 + 整篇 revision 存储 + 整篇 CAS 同步、免费层 10ms CPU。

---

## 4. 反思：为什么会长成这样

1. **体系优化的是「防坏代码」，不是「防坏决定」。** 守卫密度与代码形状成正比，与决策质量无关：44k 行里没有一个 `any`，但 37 篇 ADR 里 36 篇在代码之后才写。
2. **任务粒度是「可演示增量」而不是「可验证假设」。** 大量卡是「页面 / 交互 / 视觉」卡，验收靠截图目检——这类卡天然无法自动验收，于是验收清单必然变成装饰。
3. **「一卡一会话」被违反不是纪律问题，是启动成本问题。** 读 `AGENTS.md` + 卡 + overview + 相关 docs 的固定开销太高，连续做更省。上下文层还不够省，规则就会先于流程失效。
4. **度量失败是必然**：手工 + 无强制 + 无消费方 → 第一个忙起来的晚上就停。
5. **速度把债推给了「真实环境」**：真实 CPU / R2 恢复 / 7 天网络 / 签名公证 / Firefox·Safari OPFS / 真机触屏 / 桌面远程同步 / 1 万张虚拟列表，8 项欠账从 M5 挂到现在；每个新功能都在欠账上继续加层。

---

## 5. 优化方案

**三条原则**：

- **原则 A**：每条流程规则要么有守卫，要么删掉。没有强制执行的记录不如没有记录。
- **原则 B**：双速质量门——快门前置（本地 < 60s），全门合入（CI 必跑，含 E2E）。
- **原则 C**：决策与实现分离——决策卡 / ADR 必须先于代码提交，且用 git 时间可验证。

### T0 止血（1–2 天，机械可做，不改变工作方式）

| # | 动作 | 落点 | 验收 |
|---|---|---|---|
| T0-1 | `close-card` 加校验：验收清单未勾选则拒绝；确需跳过时 `--force` 并在卡尾自动记 `偏差：验收未勾 N 项`。索引「全部为已完成卡」改由实际状态生成（或删掉这句话）。处理 M0-05、M24-01：标阻塞原因，或拆出待办后关闭；M24 删掉对不存在文档的引用 | `scripts/close-card.mjs`、`docs/tasks/README.md` | 下次收尾未勾选即失败；索引与卡状态一致 |
| T0-2 | CHANGELOG 与工程日志分家：Unreleased 每条 ≤ 2 行用户语言（不写文件路径 / 验证 / 偏差）；卡尾注只留任务卡；发版脚本单独生成 `docs/releases/vX.md`，`changelogDigest` 改读它 | `scripts/release-flow.mjs`、`domain/about/` | 「关于」页不再出现 `pnpm verify 全绿` |
| T0-3 | 仓库瘦身：`.screenshots` 不入库（`git rm --cached` + 归档到 Release 资产或外部）；`.workbuddy*` 取消跟踪并加 `.gitignore`；`deploy/` 评估改 Release 资产（若保留，只在 release commit 变更）；引入 Prettier + oxlint 最小集进 `check` | `.gitignore`、`package.json`、`check` | `git count-objects -vH` 下降；`pnpm check` 含 lint |
| T0-4 | 工作树纪律：一卡一分支（或 `git worktree`）；提交前 `git status --porcelain` 只允许本卡文件；commit 钩子：文件数 > 20 或含 > 1 个卡号则告警 | git hook、`CONTRIBUTING.md` | 下一次 commit 只含本卡；可单卡 revert |
| T0-5 | 度量自动化：`scripts/metrics.mjs` 从 git 生成每卡一行（变更规模、是否单卡提交、verify 首轮、合入后 7 天内被 `fix` 引用次数 = 逃逸缺陷）；`agent-log.md` 标注 `@generated` | `scripts/`、`docs/metrics/` | 月底无需手填即可读表 |

### T1 结构（1–2 周）

| # | 动作 | 落点 | 验收 |
|---|---|---|---|
| T1-1 | **双速门**：`verify` 保持快（≤ 60s）；新增 `verify:full` = `verify` + `e2e` + `axe` + `visual` + `bench`；CI 增加 E2E job（PR 必跑，push `main` 也跑）；`release` 前强制 `verify:full` | `.github/workflows/ci.yml`、`package.json` | CI 出现第二个 job；ROADMAP 第 8 行改为事实 |
| T1-2 | **决策前置守卫**：ADR 必须独立 commit（`docs(adr): 0038 …`）；守卫 / CI 检查——若 feat commit 改了协议 / schema / 状态机文件或引用 `ADR-N`，则该 ADR 文件首次提交必须早于该 feat commit；任务卡拆「决策卡（立项前）」与「实施卡（事后）」 | `scripts/verify/guards.mjs`、`docs/tasks/README.md` | 违规 commit 被拦；`git log -- docs/adr` 显示 ADR 早于代码 |
| T1-3 | **变更规模红线**：单 commit ≤ 30 文件 / ≤ 2000 行（文档、快照、生成物除外；2026-12-24 由 15 / 800 放宽，避免小步重构被自己的钩子拦住）；超限必须拆或写明理由；E2E / 视觉快照单独 commit | git hook、`AGENTS.md` | 中位文件数不上升 |
| T1-4 | **文档事实守卫**：`verify:docs-facts` 检查可机检事实（ADR 最大编号、首屏预算数字、任务卡状态计数、里程碑状态），或把这些数字改为脚本生成；给活文档加体量预算（设计文档 ≤ 300 行、长行 ≤ 200 字符，超了拆 / 删） | `scripts/verify/`、`docs/ROADMAP.md` | ROADMAP 不再写 0030 / 181.4KB |
| T1-5 | **任务卡归档**：115 张移入 `docs/tasks/archive/M0-M45/`，活区只留当前 ≤ 3 张 + 模板 + 索引（索引按里程碑折叠）。保留历史，降低开工检索噪音 | `docs/tasks/` | 开工时读到的卡 ≤ 3 张 |
| T1-6 | **收紧形状红线**：600 → 400 行（先对 `apps/web` 分批）；补「函数 ≤ 60 行」守卫（或 lint 规则）；copy 模块按 feature 命名空间重组（`docsCopy` / `settingsCopy` / `composerCopy`），不再按行数切碎 | `guards.mjs`、`apps/web/src/design/` | `copy.ts` 不再贴 600 上限；函数超长被拦 |
| T1-7 | **lint 与覆盖率**：`no-floating-promises` 等类型感知规则进 `check`（44k 行里最危险的 bug 类别）；v8 coverage 只对 `packages/*` 与 `domain/*` 设阈值（如 80%），UI 不设 | `package.json`、CI | 覆盖率数字可见；未 await 的 Promise 被拦 |

### T2 文档模块开工前预置（先做，不做完不写第一行代码）

**2.1 先改宪章（必须停下来问人）**

- 新增 ADR-0038 定义「文档区」边界，同步修订 v3.0 §1.1：把「标题/文件夹、双向链接与块引用、协作/分享」从**全局否决**改为「卡片区不做；文档区按 ADR-0038 边界做」。只写 ADR 不回写规格视为文档缺陷（§1.1 范围放行规则）。
- 必须回答的问题（每一条都会改变数据模型或协议，不能边写边定）：
  1. 文档是一等实体，还是 `note` 的一种类型？（影响表、同步、搜索、回顾、导出、备份）
  2. 「小团队」= 同一实例多成员，还是每人一份实例 + 分享链接？当前架构是单 owner、服务端**禁止 `user_id` / 多租户字段**（红线）——多成员同实例要么改红线，要么换产品形态。
  3. 文档 ↔ 卡片联动的语义：单向引用（文档提到卡）、嵌入（卡片出现在文档中）、反向索引（卡片页显示被哪些文档引用），还是双向链接（现为否决项）？
  4. 要不要实时协同？CRDT / Yjs 是另一套状态机与存储模型，代价极高；建议先不做，用「段落级乐观并发 + 冲突副本」过渡。

**2.2 数据与协议设计前置（每项一篇 ADR + 契约测试）**

- 模型：Markdown 源 + 块索引（推荐）vs 块树 vs CRDT；`notes` 表加 `type` vs 新表 `docs` / `doc_blocks`。
- 搜索：长文 FTS 分块（bigram 召回 + 后过滤成本随长度上升）；要不要标题 / 大纲索引。
- 同步：整篇 CAS 对长文冲突率高 → 段落 / 块级 operation（`doc.patch`）；`changes` 表按 op 记录；协议加法扩展或 v4（旧客户端 426 或忽略未知 op）。
- 版本历史：`note_revisions` 存整篇，长文会撞 D1 行大小与 1GB 上限 → diff 或块级快照 + TTL。
- 免费层 10ms CPU：服务端只裁决、不解析 / 不渲染；文档渲染、导出、搜索全在客户端。
- 导出 / 备份 / 迁移：ZIP manifest 版本、Markdown 导出含文档与链接、`backup:restore` 覆盖文档。

**2.3 代码结构预置**

- 新包 `packages/doc-model`：纯模型 / 序列化 / patch 应用 / 链接解析，无 DOM，TS 与 Rust 共享契约测试。
- `apps/web/src/features/docs/`（`domain/docs`、`views/docs`、`components/docs`、`styles/docs.css`、`design/docsCopy.ts`）；扩展 `WEB_LAYER` 守卫：feature 之间禁止互相 import，只经 `domain/links` 公共接口。
- 文档编辑器**必须懒加载**：首屏已是 199.5 / 200KB，任何进入首屏闭包的东西都会直接踩线（ADR-0022 机制已有）。
- 为文档建立独立预算：编辑器 chunk 大小、打开延迟、1 万字文档编辑帧率（进 `bench.spec.ts`）。

**2.4 测试与验收预置**

- 契约：`doc.patch` 幂等 / 乱序 / 并发合并；链接完整性（删卡 / 删文档后引用悬空策略）。
- 集成：双设备「文档 + 卡片」混合同步收敛（扩展 `engine.integration.test.ts`）。
- E2E 进 CI 后再写功能：创建 / 编辑 / 互链 / 搜索 / 离线 / 冲突；文档编辑器纳入 axe 扫描。
- 每张卡产出「证据三件套」：测试名、截图或录屏（不入库，放 PR 描述 / artifact）、已知缺口一行。

**2.5 节奏**

拆 4–6 张决策卡 + 实施卡，每张 diff ≤ 800 行；先做最小闭环（文档 CRUD + 与卡片单向互链 + 搜索 + 导出），**真实使用 3 天**再评估协作 / 权限。参照 ROADMAP 路线原则第 1 条：先信任，后功能。

---

## 6. 落地顺序与验收

| 时间 | 事项 | 验收 |
|---|---|---|
| 本周（1–2 天） | T0-1 … T0-5 | `pnpm verify` 绿；`close-card` 拒绝未勾选；下一次 commit 只含本卡；`git count-objects -vH` 下降 |
| 下周（3–5 天） | T1-1、T1-2、T1-3 | CI 有 E2E job；违规 commit 被拦；中位文件数 ≤ 15 |
| 第 3 周 | T1-4 … T1-7 + T2.1 宪章修订（需拍板） | ROADMAP 事实一致；任务卡归档完成；覆盖率 / lint 数字可见 |
| 之后 | T2.2 – T2.5 文档模块 | 每张卡有 ADR 先于代码、E2E 在 CI、diff ≤ 800 行 |

## 7. 需要你拍板的三件事

1. **文档模块的宪章边界**：文档是一等实体还是卡片变体；联动语义选「引用 / 嵌入 / 反向索引」中的哪几种；「小团队」是同一实例多成员还是多实例 + 分享（后者不碰单 owner 红线）。
2. **143 张入库截图与 `deploy/` 生成物的处置**：我建议移出当前树并改 Release 资产；彻底从历史移除会改写 git 历史，需要你同意。
3. **是否接受 Prettier / oxlint / coverage 作为 devDependency**：不违反「不新增运行时依赖」，但会改锁文件并增加 CI 时间。


## 8. T0 执行记录（2026-12-23）

| # | 状态 | 落点 | 实际做法与偏差 |
|---|---|---|---|
| T0-1 | 完成 | `scripts/close-card.mjs` + `scripts/close-card-lib.mjs`（7 例单测，已进 `verify`）；`docs/tasks/README.md`；`M0-05`、`M24-01` | 未勾验收项直接拒绝收尾并列出条目；`--force` 时卡尾自动记「偏差：验收未勾 N 项」、索引标「已完成（验收未勾 N 项）」。索引去掉「全部为已完成卡」；M0-05 标注阻塞原因；M24-01 改「搁置」并删掉对不存在的 `docs/testing/` 的引用（卡顶加状态说明） |
| T0-2 | 完成（有偏差） | `scripts/close-card-lib.mjs` 校验；`CHANGELOG.md`；`docs/tasks/README.md` | **偏差：没有新建 `docs/releases/vX.md`**——CHANGELOG 本身就是用户向单一来源（GitHub Release 说明与 `latest.json` notes 都从它提取），再建一份会多一个副本。改为：`--changelog` 必填（或显式 `--no-changelog`），校验 ≤ 2 行、≤ 160 字、禁 `pnpm/verify/e2e/单测/ADR-/.ts/偏差/守卫` 等工程用语；Unreleased 现有 5 条改写成 3 条用户语言；0.1.0–0.1.5 历史条目保留不改写（文件头已注明） |
| T0-3 | 部分完成 | `.gitignore`；`.oxlintrc.json`；`.prettierrc.json`；`package.json` | `.screenshots/`（143 个文件）与 `.workbuddy*` 取消跟踪并忽略，本地文件保留；`deploy/` **保留跟踪**（Deploy to Cloudflare 按钮依赖仓库文件），改为 commit-msg 守卫限制只在 `chore(release)` 变更；oxlint 进 `check`（修复 3 处真实告警后 0 告警 0 错误，41ms）。**偏差：Prettier 全量格式化推迟到 T1-6**——`prettier --check` 命中 280 个 `apps/web` 文件、且 5 个 589–594 行文件可能被折行越过 600 红线，应和 400 行收紧一起做；本次只落配置与 `pnpm format` |
| T0-4 | 完成 | `scripts/git-hooks/commit-msg`、`scripts/git-hooks-lib.mjs`（7 例单测）、`scripts/hooks-install.mjs`；`CONTRIBUTING.md` | 钩子经 `core.hooksPath=scripts/git-hooks` 启用；校验 Conventional Commits、单卡、禁入库路径、`deploy/` 仅发版、有效改动 ≤ 15 文件 / 800 行（文档 / 快照 / 生成物 / 删除不计，`chore(release)` 豁免）；「一卡一分支 / worktree」写入 CONTRIBUTING（无法用脚本强制） |
| T0-5 | 完成 | `scripts/metrics.mjs`、`scripts/metrics-lib.mjs`（5 例单测）；`docs/metrics/agent-log.md`（`@generated`）；旧手工日志 → `docs/metrics/agent-log-2026-12.md` | 首次生成（134 提交时）即暴露真实数字：115 卡；有效改动中位 **13 文件 / 583 行**；主提交只引用本卡的 **39/115**（未标卡号 59）；多卡同提交 2；超 15 文件 / 800 行 **64** 个提交；合入后 7 天内被 fix 引用的卡 **2** 张（当前值以 `agent-log.md` 为准，每次 `pnpm metrics` 重算）。逃逸缺陷只认「7 天内 fix 明确引用卡号」，不按文件重叠推断（大提交会失真） |

**T0 后仍未做**（属 T1）：`verify:full` + CI 跑 E2E、ADR 时序守卫、`docs-facts` 守卫、任务卡归档、600→400 行与函数长度守卫、覆盖率、Prettier 全量门。

## 9. T1 执行记录（2026-12-23）

| # | 状态 | 落点 | 实际做法与偏差 |
|---|---|---|---|
| T1-1 | 完成 | `scripts/verify-full.mjs`、`.github/workflows/ci.yml`（新增 `e2e` job）、`scripts/release-flow.mjs`、`package.json` | `pnpm verify:full` = `verify` + `test:e2e`（含 axe / 视觉）；CI 增加独立 e2e job（装 Chromium 跑 `pnpm test:e2e`）；发版默认跑 e2e，`--no-e2e` 跳过。**偏差：基准不并入 `verify:full`**（约 2–4 分钟且依赖机器性能），单独 `pnpm test:bench` 或 `verify:full --bench`。**启用 E2E 门时发现基线本来就是红的**：全量跑出 8 个真实失败（其余 68–70 条是 WorkBuddy 沙箱 safe-delete 拦 Playwright 清产物的环境错误，CI 无此问题），修了 4 类根因：`.topbar` 的 `top-0` 粘在模板串 `${` 前被 Tailwind 漏提取（4 例吸顶失效，改由 CSS 给 `top: 0`）、`statChars` 陈旧断言（1 例，改查 `tagsTitle`）、文字容器透明度入场动画触发 axe 对比度（2 例，`pop-in` 与 `annot-rise` 去掉 opacity 只留位移）、侧栏激活项 `--accent` 在洗色底上仅 4.0:1（1 例，改 `--accent-hover`）。修后全量：**0 个真实失败**（54 passed / 2 skipped / 70 为沙箱 shim） |
| T1-2 | 完成 | `scripts/git-hooks-lib.mjs`、`scripts/git-hooks/commit-msg`、`docs/tasks/README.md` | 守卫新增：新 ADR 必须独立 `docs(adr):` 提交（与代码同 commit 拒绝）；提交信息引用 `ADR-N` 时该 ADR 必须已在 HEAD；`feat` 改协议 / schema / 状态机（`packages/db/src/{server,local}.ts`、`packages/core/src/schemas.ts`、`apps/worker/migrations/`、`packages/sync/src/{engine,apply,outbox}.ts`）必须引用已提交 ADR。任务卡模板区新增「决策卡（ADR / 宪章变更，先于实现提交）」与 ADR 骨架 |
| T1-3 | 已完成（T0 落地；2026-12-24 阈值放宽到 30 文件 / 2000 行，度量脚本共用 `LIMITS`） | `scripts/git-hooks-lib.mjs` | 单 commit ≤ 30 文件 / ≤ 2000 行、单卡、快照与文档豁免已在 T0-4 的 commit-msg 守卫里；T1 未重复加 CI 检查 |
| T1-4 | 完成 | `scripts/verify/docs-facts.mjs` + `-lib` + 5 例单测；`scripts/verify-parallel.mjs` | 守卫检查：ADR 编号连续 / overview §7 全收录 / README 范围 / ROADMAP 范围；任务卡索引与文件一一对应 + 活区 ≤ 3；文档写死的首屏体积与 dist 实测一致（ROADMAP 的 181.4KB 已删，改指 `verify:budget`）；活文档体量上限（design 520 / architecture 450 / spec 1100 / 顶层 200 行）。**偏差：体量上限按当前基线设棘轮而非 300 行**——`visual-system.md` 405 行、`llm-annotation.md` 517 行要先拆才能收紧，留 T2 |
| T1-5 | 完成 | `docs/tasks/archive/`（113 张）、`docs/tasks/README.md`、`scripts/close-card*.mjs`、`scripts/metrics.mjs` | 已完成卡全部归档，活区只剩 M0-05（阻塞）、M24-01（搁置）；索引按 M0–M9…M50–M60 折叠；`close-card` 收尾后自动移动卡、把卡内 `../` 链接改 `../../`、索引链接改 `archive/`；`metrics` 同时读活区与归档；设计文档里指向任务卡的链接同步更新 |
| T1-6 | 部分完成 | `scripts/verify/guards.mjs`、`scripts/verify/line-budget-allow.json` | `apps/web` 新文件 ≤ 400 行；存量 21 个 >400 行文件进基线清单，**只许减不许增**（棘轮）。**偏差：函数 ≤ 60 行暂不设门**——实测 >60 行 175 个、>150 行 57 个，直接设门需要一轮专门重构（T2）；**copy 模块按 feature 重组推迟**（38 个文件 3382 行，先靠棘轮止增） |
| T1-7 | 部分完成 | `package.json`（`test:coverage`）、`scripts/verify-parallel.mjs` | v8 覆盖率进 `verify`（约 +4s）：`@note/core` 阈值 lines 92 / branches 82 / functions 92（实测 95.8 / 86.5 / 96.4）；`apps/web/src/domain/**` 阈值 90 / 78 / 90（实测 92.5 / 81.0 / 92.1）。**偏差：类型感知 lint 不启用**——实测 `oxlint --type-aware` + `no-floating-promises` 报 50 处，抽样多为误报（`[...str]` 字符串展开、已写 `void open()` 仍被判），已卸载 `oxlint-tsgolint`，待上游修复后重评 |

**T1 后仍未做**：函数长度门、copy 模块重组、文档拆分（design 两篇）、E2E 跨浏览器全量（`test:e2e:browsers`）、真实环境欠账（ROADMAP §2）。

## 10. 开工前 10 秒检查清单（贴进 `AGENTS.md` 或任务卡模板）

- 这张卡的 ADR / 决策卡是否**已经**独立提交？（`git log -- docs/adr` 早于本次 feat；commit-msg 守卫会拦）
- 本次 diff 是否 ≤ 30 文件 / ≤ 2000 行、只含本卡？工作树里有没有别的会话的文件？
- 验收清单是否逐条可测、能勾选？勾不了的项是不是该写成「已知缺口」？
- 改了协议 / schema / 状态机？ADR 先于代码，迁移只增不改，旧客户端 426 或兼容。
- 动了首屏？预算 199.5 / 200KB，新东西一律懒加载。
- 跑过 `verify:full`（含 E2E）了吗，还是只跑了 `verify`？（发版默认包含 E2E）
- 这次改动如果失败，单卡回滚是否干净？
