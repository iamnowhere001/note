# docs 索引

> 何时读我：开工前 10 秒；按「主题 → 文件 → 何时读」进入，不要整读 docs。（最近复核：2026-12）
> 孤儿文档禁止：新增文档必须在这里登记一行；新增文档首行写「> 何时读我：…」。
> 每份文档都有唯一职责，**同一个事实只写一处**：规则看规格/ADR，现状看 `architecture/overview.md` 与 `ROADMAP.md`，命令看 `commands.md`。

| 主题 | 文件 | 何时读 |
|---|---|---|
| 架构总览与代码地图（新人入口） | [`architecture/overview.md`](architecture/overview.md) | 第一次读仓库、找某个模块在哪、加功能/改目录前 |
| 命令总表 | [`commands.md`](commands.md) | 忘了某个脚本做什么、或要跑完整质量门时 |
| 规格速查索引（先读这个） | [`spec-index.md`](spec-index.md) | 查 v3.0 任意章节前：按表跳到章节/行号，**不要整读 v3.0** |
| 产品与技术主规格（1100 行） | [`spec/Note-产品与技术方案-v3.0.md`](spec/Note-产品与技术方案-v3.0.md) | 只按 `spec-index.md` 跳读对应章节 |
| Agent 协作与可持续迭代架构（2027 · 为什么） | [`architecture/agent-iteration.md`](architecture/agent-iteration.md) | 要改协作流程、加/删规则与守卫、评估自治边界或多 Agent 并行前；理解四层架构、七条批判与 2027 三条演进线时 |
| Agent 工程治理审查与优化方案（2026-12-23，已归档） | [`archive/agent-governance-review.md`](archive/agent-governance-review.md) | 追溯 T0/T1 治理项由来时；现行方案见上行 2027 版 |
| Agent 开发治理与工程效能优化方案（2026-12-28 · 面向 2027） | [`architecture/agent-governance-2027.md`](architecture/agent-governance-2027.md) | 规划下一阶段治理、调整任务卡/质量门/度量/上下文预算、评估 Agent 自治边界与 2027 路线前 |
| 任务执行流程（分档 · 快线 · 复杂任务拆解与验收证据） | [`architecture/task-execution-flow.md`](architecture/task-execution-flow.md) | 每次开工先定档（S / M / L）；拆复杂任务、判断能否走快线、核对验收证据时 |
| 历史归档（v1 / v2 / 审查意见） | [`archive/`](archive/) | 只在追溯 v3.0 决策依据时读；规则以 v3.0 + ADR + 测试为准 |
| 部署到自己的 Cloudflare（BYOC） | [`deploy.md`](deploy.md) | 部署/升级/自检自己的 note 服务器、Deploy to Cloudflare 与排障 |
| Agent 部署指南（首次安装） | [`AGENT-INSTALL.md`](AGENT-INSTALL.md) | 让 Agent 从零部署自己的 note 服务器、验证 health 与交付初始化地址时 |
| Agent 升级指南（含协议 v3） | [`AGENT-UPGRADE.md`](AGENT-UPGRADE.md) | 让 Agent 升级已有部署、执行迁移/重置账号与保留回滚点时 |
| 发布与更新策略（草稿双阶段 · Windows 构建 · 失败续跑） | [`release.md`](release.md) | 打桌面安装包、发版流程、失败续跑与版本回滚 |
| Android 客户端构建与发布（签名密钥 · versionCode · workflow · 小米安装） | [`release-android.md`](release-android.md) | 构建 / 发布 Android 安装包、配置 Android Secrets、排查 APK 校验与覆盖升级前 |
| 应用内更新与 macOS 签名/公证路线 | [`release-app-update.md`](release-app-update.md) | 排查应用内更新、改 updater 更新源/密钥、评估 ad-hoc 与 Developer ID 路线前 |
| 迭代路线图（第三阶段定位 · 场景 · 并行轨道 · 里程碑） | [`ROADMAP.md`](ROADMAP.md) | 决定下一步做什么、分派多 Agent 并行轨道、核对真实环境欠账 |
| M8 开发规划（审慎评估） | [`M8-plan.md`](M8-plan.md) | 追溯 M8 立项与否决依据 |
| M5 报告（E2E/基准/跨浏览器/发布/7 天网络表） | [`reports/M5.md`](reports/M5.md) | 核对 M5 实测数字与待账号清单 |
| M0 报告（真实账号 CPU/D1 实测与部署冒烟） | [`reports/M0.md`](reports/M0.md) | 核对真实账号 CPU P50/P95、D1 行读写与 `LIMITS` 锁定 |
| Q5 真实环境验账记录（2026-12-29） | [`reports/2026-12-29-q5-check.md`](reports/2026-12-29-q5-check.md) | 核对 `verify:full --bench` 真实结果与 R2/真机/7 天网络待办 |
| 当前任务卡（活区 ≤ 3 张）、归档索引与模板 | [`tasks/README.md`](tasks/README.md) | 每次开工：找任务卡、复制验收清单；查历史决策看 `tasks/archive/` |
| 体验不变量 E1–E10 | [`product/invariants.md`](product/invariants.md) | 加界面状态/文案/交互/性能相关改动时 |
| 视觉系统「纸 · 墨 · 金」 | [`design/visual-system.md`](design/visual-system.md) | 改 `styles/tokens.css` 令牌、组件观感、样式模块或新增视图前 |
| 图标系统（纸墨细线） | [`design/icon-system.md`](design/icon-system.md) | 新增 / 修改图标、编辑器工具条图标、调整图标尺寸或描边前 |
| 设计系统规范（令牌 / 组件 / 状态 / 布局） | [`design/design-system.md`](design/design-system.md) | 写或改任何界面、样式、弹窗/菜单交互，或新增组件前 |
| 官网设计方案（定位 · 页面 · 免费部署，已归档） | [`archive/official-site.md`](archive/official-site.md) | 追溯官网定位、文案、版式与 Astro / Cloudflare Pages 设计依据时（现状以 `apps/site` 与 README 为准） |
| UI 交付自检清单（开工有图 · 交卷看图 · 毛坯 10 条 · 版式配方） | [`design/ui-checklist.md`](design/ui-checklist.md) | 做界面 / 布局 / 样式卡前与交付前；对照截图逐条自评时 |
| 多端同步简化与同步设置页方案（对标 yaf，已归档） | [`archive/sync-friendliness-plan.md`](archive/sync-friendliness-plan.md) | 追溯同步协议 v3 / 配对链接 / 部署初始化体验的设计依据时（规则以 ADR 与代码为准） |
| 「大模型批注」探索与深度设计（含设计哲学与页面落点） | [`design/llm-annotation.md`](design/llm-annotation.md) | 评审或实现大模型批注的定位、交互/视觉、提示词、缓存与分阶段落地前 |
| AI 交互壳审计（11 个任务 × 7 个交互维度，M127-01，已归档） | [`archive/ai-shell-audit.md`](archive/ai-shell-audit.md) | 追溯 AI 入口审计结论与后续卡依据时 |
| 思维工具「脉络」深度优化方案（九板块总图 · 板块脉络左图右读 · 卷首/尾声拆解，已归档） | [`archive/thinking-tools-atlas-optimization.md`](archive/thinking-tools-atlas-optimization.md) | 追溯板块脉络 / 总图 / 卷首尾声拆解的设计依据时 |
| 回看回路功能审查与迭代方案（每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 探索利用 / 统计 的关联与下一阶段，已归档） | [`archive/recall-loop-review.md`](archive/recall-loop-review.md) | 追溯回看事件账本与六个「看」入口的关联设计时 |
| 知识库文档模块设计方案（知识库 · Markdown 文档，对标语雀） | [`design/knowledge-base-docs.md`](design/knowledge-base-docs.md) | 评审或实现知识库 / 文档模块前（已拍板：ADR-0049–0052）：入口（侧栏「记录统计」下）、信息架构、数据模型、同步协议、Markdown 渲染与编辑器选型、里程碑与验收 |
| 知识库文档 · 粘贴/复制、写作体验与评审修订（子方案，含 Quiet 借鉴映射、语雀对标附录与测试矩阵） | [`design/knowledge-base-docs-experience.md`](design/knowledge-base-docs-experience.md) | 实现文档富文本粘贴/复制、专注/打字机/段落聚焦、本机历史与测试门前，配合主方案阅读 |
| 知识库功能产品设计优化（对标语雀三屏 · 2026-12-24） | [`design/knowledge-base-optimization.md`](design/knowledge-base-optimization.md) | 评审或实施知识库总览 / 知识库首页 / 文档页的信息层级、卡片减负、格式工具条、文档图标与继续阅读前（增量设计；冲突处以该文为准） |
| 产品体验诊断与下一阶段迭代方案（2026-12-30 修订二 · M172 后 · 0.3.0 前） | [`design/product-ux-plan-2026-12.md`](design/product-ux-plan-2026-12.md) | 决定下一阶段体验迭代优先级、评审问题清单与待拍板事项（回看台 / 回顾来由 / 桌边旧笺 / AI 可见性；M172 三项已落地）时 |
| Android 版方案（路线 C：Tauri 2 Android · 小米手机个人自用 · flomo 移动端对标） | [`design/android-mobile-plan.md`](design/android-mobile-plan.md) | 立项、评审或动手实现 Android 客户端前：技术架构、移动端体验设计、任务卡拆解、验收与风险 |
| 架构决策记录 | `adr/0001-*.md` … `adr/0067-*.md`（67 篇，逐篇索引见 [`architecture/overview.md`](architecture/overview.md) §7） | 动协议/schema/状态机/搜索/备份/桌面/工程结构/产品边界前必读 |
| Agent 质量度量（历史手工记录） | [`archive/agent-log-2026-12.md`](archive/agent-log-2026-12.md) | 2026-12-19 手工记录；月度回顾的机械指标用 `pnpm metrics` 按需生成本地报告 `.metrics/agent-log.md`（不入库） |

## 关键约定
- **活文档预算**：`docs/` 活文档上限 7200 行（`scripts/verify/docs-facts-lib.mjs`，不含 `tasks/`、`adr/`、`archive/`）；**达到 90%（> 6480 行）后禁止再上调，只能归档 / 合并 / 删减**。完成历史使命的设计 / 审计文档移入 `docs/archive/` 并从本索引改链；活文档首部用 `> 何时读我：…（最近复核：YYYY-MM）` 标出最近复核；`pnpm docs:budget` 查看最大 10 篇、90 天未改、缺复核 / 超过 6 个月未复核清单。速查

- 权威顺序：`v3.0` 主规格（产品边界与架构原则）与 ADR（已拍板的范围与实现决策）同级互证 > 本索引；两者必须同步更新，只写 ADR 不回写规格视为文档缺陷。文档与代码不一致时以代码+测试为准并回写规格/ADR（只有涉及不可逆决策时才停下来问人）。
- 测试是行为规格：先找 `*.test.ts` 的中文用例名，再读实现。
- 完成标准按任务档位与改动类型（见 [`architecture/task-execution-flow.md`](architecture/task-execution-flow.md) §1–§4）：先按改动类型跑最小验证集（文档 → `verify:docs-facts`；文案 → `verify:ux`；样式微调 → 相关场景截图 U1；版式 / 协调性 → 截图 + `ui:audit` U2；逻辑 → 红绿 + `check` + `test:e2e:affected`）；S 快线不跑 `pnpm verify`，M 跑 `pnpm verify`（T2–T4 未碰共享层可裁剪并记录），L 加 `pnpm verify:full`；M / L 跑一次 `pnpm close-card <卡ID>`（任务卡尾注、索引状态、CHANGELOG 顶部 Unreleased 一次写完）。
- `CHANGELOG.md` 只读/只改顶部 `## [Unreleased]` 段，不整读。
- 目录职责见根 `AGENTS.md`、`docs/architecture/overview.md` 与各包/应用 `AGENTS.md`（≤ 60 行，就近加载）。
- 文档守卫：`pnpm verify:guards` 会检查文档相对链接是否有效、活文档是否都能从本索引到达（孤儿文档禁止）、`spec-index.md` 的行号是否仍指向对应章节标题。