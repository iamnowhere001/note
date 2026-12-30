# M174-01 · 决策卡：回看台与一级导航四组收敛（ADR-0065）

档位：S（决策卡，仅文档与规格同步）
成本自报：轮次 1 / 返工 0 / 模型 强
何时读我：评审一级导航收敛与回看台范围时。上游：[产品体验诊断与迭代方案（2026-12）](../../design/product-ux-plan-2026-12.md) §8 拍板 1、§5 提案 A；依赖：无（先于 M174-02 / M174-03）。

## 目标

把用户 2026-12-30 批准的「一级导航从 8 收敛为 4 组」落成 ADR-0065：侧栏四组（记录 / 回看 / 书写 / 思考，分组可折叠）、回看台为五个既有回看路由共用页顶时间镜头条（不新增路由、旧深链全保留），并同步回写 v3.0 §1.1 / §3.1 / §3.2 / §3.13、方案状态与 ADR 索引。

## 非目标

不改任何运行时代码、协议、schema、同步或依赖；不实现侧栏分组与镜头条（M174-02 / M174-03）；不删除旧路由。

## 验收标准

- [x] `docs/adr/0065-recall-hub-four-nav-groups.md` 独立 `docs(adr)` 提交且早于 M174-02 / M174-03 实现提交
- [x] v3.0 §3.2 改写为四组可折叠主导航并更新侧栏示意图；§3.1 五个回看路由标注回看台镜头条；§1.1 知识库入口、§3.13 思维工具入口同步；v3.0 行数不增（spec-index 行号不漂移）
- [x] 方案 §0 / §3 / §5 / §6 / §8 拍板 1 状态改为已批准；overview §7 与 docs/README ADR 计数同步
- [x] `pnpm verify:guards` 与 `pnpm verify:docs-facts` 全绿

## 涉及文件（预期）

`docs/adr/0065-recall-hub-four-nav-groups.md`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/design/product-ux-plan-2026-12.md`、`docs/architecture/overview.md`、`docs/README.md`、`docs/tasks/README.md`。

## 规模 / 风险

仅文档；风险：v3.0 活文档总量预算与 spec-index 行号守卫，回写用等量替换、不增行。

## 实际改动与偏差



完成 ADR-0065 与 v3.0 §1.1 / §3.1 / §3.2 / §3.13、方案拍板 1 状态、overview §7、docs/README 同步；v3.0 等量替换（15 行改 15 行），spec-index 行号未漂移；verify:guards 与 verify:docs-facts 通过。
完成 ADR-0065；v3.0 §1.1/§3.1/§3.2/§3.13 等量回写（行号不漂移）；方案拍板 1 标已批准、overview 与 docs/README 同步；guards 与 docs-facts 通过。
