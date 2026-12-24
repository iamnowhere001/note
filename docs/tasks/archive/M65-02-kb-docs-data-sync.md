# M65-02 · 决策卡：知识库文档数据模型与同步协议（ADR-0050）

何时读我：实现 M66 数据/同步前。上游：`docs/design/knowledge-base-docs.md` §5–§6、§12.1；依赖：M65-01（ADR-0049）。

## 目标

把拍板项 3/4/5 中的服务端与本机数据模型、同步协议、限额、冲突与维护规则落成 ADR-0050，并回写 v3.0 §5.6/§5.7/§6.1/§6.3–6.8/§8 与索引。

## 非目标

不写迁移 SQL 或运行时代码（留给 M66-01/02）；不改既有 note 同步语义与协议版本（仍为 v3）；不引入服务端文档历史/diff3/FTS。

## 验收标准（可测）

- [x] `docs/adr/0050-knowledge-base-docs-data-sync.md` 独立 `docs(adr)` 提交且早于实现
- [x] v3.0 §5.6/§5.7 写回本地 v7 表与 API 能力协商/文档快照/维护扩展
- [x] v3.0 §6.1/§6.3–6.8 写回 kb/doc 表、mutation、冲突、拉取、快照、测试矩阵与状态机
- [x] v3.0 §8 写文档输入/粘贴性能目标与测试重点
- [x] overview §7、ROADMAP、docs/README（ADR 计数/范围）、spec-index 同步
- [x] `pnpm verify:docs-facts` 与 `pnpm verify:guards` 全绿（v3.0 ≤1100 行）

## 涉及文件（预期）

`docs/adr/0050-knowledge-base-docs-data-sync.md`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/spec-index.md`、`docs/ROADMAP.md`、`docs/architecture/overview.md`、`docs/README.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：v3.0 已触达 1100 行棘轮，回写必须写进既有条目并等量删减（已删 §6.6 重复行与 §10 冗余句）。

## 实际改动与偏差

完成 ADR-0050（独立提交 06998f3）与 v3.0 §5.6/§5.7/§6.1/§6.3–6.8/§8、ROADMAP/overview/docs/README/spec-index 回写；为守 1100 行上限删去 §6.6 两处重复行与 §10 冗余句。验证：verify:guards 与 verify:docs-facts 全绿（v3.0 1100 行）。
