# M46-01 · 产品宪章与 AI 分层回写（v3.0 修订 + ADR-0030 追认）

何时读我：评审 v3.0 产品边界、AI 分层策略或回写规格时。上游：`docs/spec/Note-产品与技术方案-v3.0.md` §1.1、§3.15；依赖：ADR-0015、ADR-0018、ADR-0027、ADR-0028、ADR-0030。

## 目标

修复「产品宪章被 ADR 事实架空」：把已落地并经用户确认需要的轻标记富文本与 `@memo` 提及、认知地图、随机漫步大模型接缝、学习 · 九讲写回 v3.0；把 AI 从「一律不做」改为「本机智能 → 可选大模型接缝 → AI 洞见与 Agent」三层策略；明确「核心卡片笔记极致打磨 + AI 能力分层强化」双主线，并补写 ADR-0030 追认学习 · 九讲。

## 非目标

不改协议、schema、状态机与任何运行时/产品代码；不新增运行时依赖；不改其余否决项（协作、签到、LaTeX/图文混排、服务端托管模型等）；不排期具体 AI 功能。

## 验收标准（可测）

- [x] v3.0 摘要、§0、§1、§1.1 对齐仓库事实：列明允许项、不做项、范围放行规则与权威顺序
- [x] §3.1 路由、§3.2 布局、§3.3 输入框、§3.4 卡片更新；新增 §3.12 认知地图、§3.13 学习 · 九讲、§3.14 每周回顾与其他回顾视图、§3.15 智能分层
- [x] §5.1、§5.2、§5.3、§5.4、§5.7、§5.10、§7、§8、§9、§10 同步智能边界、目录结构、鉴权与批量事实、测试与下一步
- [x] 新建 `docs/adr/0030-learn-nine-lessons.md`，登记 `docs/architecture/overview.md` §7 与 `docs/README.md`
- [x] `docs/spec-index.md` 行号指向新标题；`docs/README.md` 行数与 ADR 篇数更新；`docs/ROADMAP.md` 已落地能力、优先级与永久否决清单更新
- [x] `pnpm verify:guards` 通过

## 涉及文件（预期）

`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/spec-index.md`、`docs/README.md`、`docs/architecture/overview.md`、`docs/ROADMAP.md`、`docs/adr/0030-learn-nine-lessons.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；纯文档修订。风险：`spec-index.md` 行号与 v3.0 漂移触发 `SPEC_INDEX_STALE`，改完用 `pnpm verify:guards` 核对。

## 实际改动与偏差

完成：v3.0 修订（1088 行）——AI 三层策略（L0 本机智能 / L1 可选大模型接缝 / L2 AI 洞见与 Agent）、§1.1 放行规则、认知地图与学习 · 九讲章节、路由/输入框/卡片/设置更新、Worker 零 AI 边界、服务端 PBKDF2 与批量/Cron 等过时事实回写；新增 ADR-0030；更新 spec-index、docs/README、overview、ROADMAP。

偏差：为控制改动面，§9.1 的 M0–M4 历史排期表保留为初版记录，用括注说明已由 M0–M45 落地；未改 `docs/archive/`。

验证：`pnpm verify:guards` 通过（含文档相对链接、孤儿文档、spec-index 行号校验）。