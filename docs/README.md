# docs 索引

> 何时读我：开工前 10 秒；按「主题 → 文件 → 何时读」进入，不要整读 docs。
> 孤儿文档禁止：新增文档必须在这里登记一行；新增文档首行写「> 何时读我：…」。
> 每份文档都有唯一职责，**同一个事实只写一处**：规则看规格/ADR，现状看 `architecture/overview.md` 与 `ROADMAP.md`，命令看 `commands.md`。

| 主题 | 文件 | 何时读 |
|---|---|---|
| 架构总览与代码地图（新人入口） | [`architecture/overview.md`](architecture/overview.md) | 第一次读仓库、找某个模块在哪、加功能/改目录前 |
| 命令总表 | [`commands.md`](commands.md) | 忘了某个脚本做什么、或要跑完整质量门时 |
| 规格速查索引（先读这个） | [`spec-index.md`](spec-index.md) | 查 v3.0 任意章节前：按表跳到章节/行号，**不要整读 v3.0** |
| 产品与技术主规格（1100 行） | [`spec/Note-产品与技术方案-v3.0.md`](spec/Note-产品与技术方案-v3.0.md) | 只按 `spec-index.md` 跳读对应章节 |
| Agent 协作与迭代架构（设计理念） | [`architecture/agent-iteration.md`](architecture/agent-iteration.md) | 理解上下文层、守卫、Token 效率、DoD 的由来；现状以 `architecture/overview.md` 为准 |
| AI Agent 工程治理审查与优化方案（2026-12-23） | [`architecture/agent-governance-review.md`](architecture/agent-governance-review.md) | 规划下一阶段（尤其文档模块）的治理、调整任务卡/ADR/质量门/度量流程前 |
| Agent 开发治理与工程效能优化方案（2026-12-28 · 面向 2027） | [`architecture/agent-governance-2027.md`](architecture/agent-governance-2027.md) | 规划下一阶段治理、调整任务卡/质量门/度量/上下文预算、评估 Agent 自治边界与 2027 路线前 |
| 任务执行流程（分档 · 快线 · 复杂任务拆解与验收证据） | [`architecture/task-execution-flow.md`](architecture/task-execution-flow.md) | 每次开工先定档（S / M / L）；拆复杂任务、判断能否走快线、核对验收证据时 |
| 历史归档（v1 / v2 / 审查意见） | [`archive/`](archive/) | 只在追溯 v3.0 决策依据时读；规则以 v3.0 + ADR + 测试为准 |
| 部署到自己的 Cloudflare（BYOC） | [`deploy.md`](deploy.md) | 部署/升级/自检自己的 note 服务器、Deploy to Cloudflare 与排障 |
| Agent 部署指南（首次安装） | [`AGENT-INSTALL.md`](AGENT-INSTALL.md) | 让 Agent 从零部署自己的 note 服务器、验证 health 与交付初始化地址时 |
| Agent 升级指南（含协议 v3） | [`AGENT-UPGRADE.md`](AGENT-UPGRADE.md) | 让 Agent 升级已有部署、执行迁移/重置账号与保留回滚点时 |
| 发布与更新策略（草稿双阶段 · Windows 构建 · 失败续跑） | [`release.md`](release.md) | 打桌面安装包、发版流程、失败续跑与版本回滚 |
| 应用内更新与 macOS 签名/公证路线 | [`release-app-update.md`](release-app-update.md) | 排查应用内更新、改 updater 更新源/密钥、评估 ad-hoc 与 Developer ID 路线前 |
| 迭代路线图（第三阶段定位 · 场景 · 并行轨道 · 里程碑） | [`ROADMAP.md`](ROADMAP.md) | 决定下一步做什么、分派多 Agent 并行轨道、核对真实环境欠账 |
| M8 开发规划（审慎评估） | [`M8-plan.md`](M8-plan.md) | 追溯 M8 立项与否决依据 |
| M5 报告（E2E/基准/跨浏览器/发布/7 天网络表） | [`reports/M5.md`](reports/M5.md) | 核对 M5 实测数字与待账号清单 |
| M0 报告（真实账号 CPU/D1 实测与部署冒烟） | [`reports/M0.md`](reports/M0.md) | 核对真实账号 CPU P50/P95、D1 行读写与 `LIMITS` 锁定 |
| 当前任务卡（活区 ≤ 3 张）、归档索引与模板 | [`tasks/README.md`](tasks/README.md) | 每次开工：找任务卡、复制验收清单；查历史决策看 `tasks/archive/` |
| 体验不变量 E1–E10 | [`product/invariants.md`](product/invariants.md) | 加界面状态/文案/交互/性能相关改动时 |
| 视觉系统「纸 · 墨 · 金」 | [`design/visual-system.md`](design/visual-system.md) | 改 `styles/tokens.css` 令牌、组件观感、样式模块或新增视图前 |
| 设计系统规范（令牌 / 组件 / 状态 / 布局） | [`design/design-system.md`](design/design-system.md) | 写或改任何界面、样式、弹窗/菜单交互，或新增组件前 |
| 官网设计方案（v1.2 实现回填 · 定位 · 页面 · 免费部署） | [`design/official-site.md`](design/official-site.md) | 设计、评审或实现官网前，确认定位、文案、版式、Astro 工程约定与 Cloudflare Pages 部署路径 |
| UI 交付自检清单（开工有图 · 交卷看图 · 毛坯 10 条 · 版式配方） | [`design/ui-checklist.md`](design/ui-checklist.md) | 做界面 / 布局 / 样式卡前与交付前；对照截图逐条自评时 |
| 多端同步简化与同步设置页方案（对标 yaf） | [`design/sync-friendliness-plan.md`](design/sync-friendliness-plan.md) | 评审同步设置页产品化、配对链接、协议 v3 简化与部署/初始化体验前 |
| 「大模型批注」探索与深度设计（含设计哲学与页面落点） | [`design/llm-annotation.md`](design/llm-annotation.md) | 评审或实现大模型批注的定位、交互/视觉、提示词、缓存与分阶段落地前 |
| AI 交互壳审计（11 个任务 × 7 个交互维度，M127-01） | [`design/ai-shell-audit.md`](design/ai-shell-audit.md) | 规划大模型交互统一、新增 AI 任务或评估抽共享请求壳前 |
| 思维工具「脉络」深度优化方案（九板块总图 · 板块脉络左图右读 · 卷首/尾声拆解） | [`design/thinking-tools-atlas-optimization.md`](design/thinking-tools-atlas-optimization.md) | 实施思维工具首页、总图、板块脉络、卷首/尾声拆解与阅读页回接前 |
| 回看回路功能审查与迭代方案（每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 探索利用 / 统计 的关联与下一阶段） | [`design/recall-loop-review.md`](design/recall-loop-review.md) | 评审或规划六个「看」的入口的职责边界、相互连接、AI 分层与迭代顺序前 |
| 知识库文档模块设计方案（知识库 · Markdown 文档，对标语雀） | [`design/knowledge-base-docs.md`](design/knowledge-base-docs.md) | 评审或实现知识库 / 文档模块前（已拍板：ADR-0049–0052）：入口（侧栏「记录统计」下）、信息架构、数据模型、同步协议、Markdown 渲染与编辑器选型、里程碑与验收 |
| 知识库文档 · 粘贴/复制、写作体验与评审修订（子方案，含 Quiet 借鉴映射、语雀对标附录与测试矩阵） | [`design/knowledge-base-docs-experience.md`](design/knowledge-base-docs-experience.md) | 实现文档富文本粘贴/复制、专注/打字机/段落聚焦、本机历史与测试门前，配合主方案阅读 |
| 知识库功能产品设计优化（对标语雀三屏 · 2026-12-24） | [`design/knowledge-base-optimization.md`](design/knowledge-base-optimization.md) | 评审或实施知识库总览 / 知识库首页 / 文档页的信息层级、卡片减负、格式工具条、文档图标与继续阅读前（增量设计；冲突处以该文为准） |
| 架构决策记录 | `adr/0001-*.md` … `adr/0063-*.md`（63 篇，逐篇索引见 [`architecture/overview.md`](architecture/overview.md) §7） | 动协议/schema/状态机/搜索/备份/桌面/工程结构/产品边界前必读 |
| Agent 质量度量 | [`metrics/agent-log-2026-12.md`](metrics/agent-log-2026-12.md) | 2026-12-19 手工记录（历史归档）；月度回顾的机械指标用 `pnpm metrics` 按需生成本地报告 `.metrics/agent-log.md`（不入库） |

## 关键约定速查

- 权威顺序：`v3.0` 主规格（产品边界与架构原则）与 ADR（已拍板的范围与实现决策）同级互证 > 本索引；两者必须同步更新，只写 ADR 不回写规格视为文档缺陷。文档与代码不一致时以代码+测试为准并回写规格/ADR（只有涉及不可逆决策时才停下来问人）。
- 测试是行为规格：先找 `*.test.ts` 的中文用例名，再读实现。
- 完成标准按任务档位（见 [`architecture/task-execution-flow.md`](architecture/task-execution-flow.md)）：S 快线跑相关测试 + `pnpm check`；M / L 还需 `pnpm verify`（L / UI 加 `pnpm verify:full`）并跑一次 `pnpm close-card <卡ID>`（任务卡尾注、索引状态、CHANGELOG 顶部 Unreleased 一次写完）。
- `CHANGELOG.md` 只读/只改顶部 `## [Unreleased]` 段，不整读。
- 目录职责见根 `AGENTS.md`、`docs/architecture/overview.md` 与各包/应用 `AGENTS.md`（≤ 60 行，就近加载）。
- 文档守卫：`pnpm verify:guards` 会检查文档相对链接是否有效、活文档是否都能从本索引到达（孤儿文档禁止）、`spec-index.md` 的行号是否仍指向对应章节标题。