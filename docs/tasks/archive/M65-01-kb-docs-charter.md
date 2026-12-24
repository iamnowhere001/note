# M65-01 · 决策卡：知识库文档为一等实体与粘贴规则修订（ADR-0049）

何时读我：评审知识库文档立项边界时。上游：`docs/design/knowledge-base-docs.md` §12.1、`docs/design/knowledge-base-docs-experience.md` §1–§3；依赖：无。

## 目标

把用户 2026-12-24 拍板的第 1–8 项推荐默认值落成 ADR-0049：文档为一等实体（文档区例外），修订粘贴规则（卡片纯文本、文档富文本保结构），并回写 v3.0 §1.1/§3.1/§3.2、ROADMAP 与 overview。

## 非目标

不改任何运行时代码、数据库 schema、同步协议或依赖；不实现知识库界面；不改 ROADMAP 既有里程碑已完成项。

## 验收标准（可测）

- [x] `docs/adr/0049-knowledge-base-docs.md` 独立 `docs(adr)` 提交且早于实现提交
- [x] v3.0 §1.1 新增「知识库 · 文档」放行行，放宽卡片区两行否决与粘贴句的文档例外
- [x] v3.0 §3.1 增 `#/docs` 路由行，§3.2 增侧栏入口与文档宽版三栏说明
- [x] ROADMAP 待办/里程碑/永久否决清单与 overview §2/§7、docs/README、spec-index 同步
- [x] 主方案与体验子方案入库并在 `docs/README.md` 登记
- [x] `pnpm verify:docs-facts` 与 `pnpm verify:guards` 全绿

## 涉及文件（预期）

`docs/adr/0049-knowledge-base-docs.md`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/spec-index.md`、`docs/ROADMAP.md`、`docs/architecture/overview.md`、`docs/design/knowledge-base-docs.md`、`docs/design/knowledge-base-docs-experience.md`、`docs/README.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：v3.0 触达 1100 行上限（`docs-facts` 棘轮），回写必须写进既有条目或先等量删减。

## 实际改动与偏差

完成 ADR-0049（独立提交 23cf5e0）与 v3.0 §1.1/§3.1/§3.2、ROADMAP、overview §2/§7、docs/README、spec-index 回写；主方案与体验子方案入库并登记。验证：verify:docs-facts 与 verify:guards 全绿（v3.0 1096 行 ≤1100）。
