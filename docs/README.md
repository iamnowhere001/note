# docs 索引

> 何时读我：开工前 10 秒；按「主题 → 文件 → 何时读」进入，不要整读 docs。
> 孤儿文档禁止：新增文档必须在这里登记一行。

| 主题 | 文件 | 何时读 |
|---|---|---|
| 规格速查索引（先读这个） | `spec-index.md` | 查 v3.0 任意章节前：按表跳到章节/行号，**不要整读 v3.0** |
| 产品与技术主规格 | `../Note-产品与技术方案-v3.0.md` | 只按 `spec-index.md` 跳读对应章节（108KB） |
| Agent 协作与迭代架构 | `../Note-Agent协作开发与可持续迭代架构.md` | 理解上下文层、守卫、Token 效率、DoD |
| 历史归档（v1 / v2 / 审查意见） | `archive/` | 只在追溯 v3.0 决策依据时读；规则以 v3.0 + ADR + 测试为准 |
| 部署到自己的 Cloudflare（BYOC） | `deploy.md` | 部署/升级/自检自己的 note 服务器、Deploy to Cloudflare 与排障 |
| 发布与签名策略 | `release.md` | 打桌面安装包、自签/公证与版本回滚 |
| 迭代路线图 | `ROADMAP.md` | 决定下一步做什么：现状盘点、M5–M8+ 优先级与待拍板项 |
| 当前任务卡与模板 | `tasks/README.md` | 每次开工：找任务卡、复制验收清单 |
| 体验不变量 E1–E10 | `product/invariants.md` | 加界面状态/文案/交互/性能相关改动时 |
| 视觉系统「纸 · 墨 · 金」 | `design/visual-system.md` | 改 `styles.css` 令牌、组件观感或新增视图前 |
| 架构决策记录 | `adr/0001-*.md` … `adr/0010-*.md` | 动协议/schema/状态机/搜索/备份/桌面前必读 |
| Agent 质量度量 | `metrics/agent-log.md` | 每张卡完成后按需记一句返工原因（可选）；月度回顾 |

## 关键约定速查

- 权威规则：`v3.0` 主文档 > ADR > 本索引；文档与代码不一致时以代码+测试为准并在任务卡记一条偏差（只有涉及不可逆决策时才停下来问人）。
- 测试是行为规格：先找 `*.test.ts` 的中文用例名，再读实现。
- 唯一完成标准：`pnpm verify` 全绿 + 跑一次 `pnpm close-card <卡ID>`（任务卡尾注、索引状态、CHANGELOG 顶部 Unreleased 一次写完）。
- `CHANGELOG.md` 只读/只改顶部 `## [Unreleased]` 段，不整读。
- 目录职责见根 `AGENTS.md` 与各包/应用 `AGENTS.md`（≤ 60 行，就近加载）。