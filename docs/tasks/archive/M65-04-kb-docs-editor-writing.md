# M65-04 · 决策卡：编辑器选型、保真契约与写作模式（ADR-0052）

何时读我：实现 M67/M68 编辑器与写作体验前。上游：`docs/design/knowledge-base-docs.md` §3、§8、§10–§11、§12.1；`docs/design/knowledge-base-docs-experience.md` §4–§6；依赖：M65-01、M65-02、M65-03。

## 目标

把拍板项 1（新增运行时依赖与编辑器路线）、待拍板 8（写作模式与快捷键）落成 ADR-0052：Milkdown 核心 + CodeMirror 6、保真契约与 golden 语料、chunk 预算、自动保存/同步节奏、专注/打字机/段落聚焦、查找替换与快捷键作用域、本机历史、树撤销与排序偏好。

## 非目标

不安装依赖、不改 lockfile（spike 与实现留给 M67/M68）；不改变数据模型与协议（ADR-0050 已覆盖）；不照搬 Quiet 的可改键位与自定义主题；不提供双击进编辑。

## 验收标准（可测）

- [x] `docs/adr/0052-knowledge-base-docs-editor-writing.md` 独立 `docs(adr)` 提交且早于实现
- [x] ADR 写明依赖批准清单、保真契约五条、chunk 目标与 spike 锁定方式
- [x] ADR 写明写作模式三条规则、快捷键作用域（`⌘/` 不加速查）、本机历史规则与树撤销/排序偏好
- [x] v3.0 §4.5/§5.6/§8/§10 回写，overview/ROADMAP/docs/README/spec-index 同步
- [x] 设计主方案与体验子方案状态更新为「已拍板（ADR-0049–0052）」
- [x] `pnpm verify:docs-facts` 与 `pnpm verify:guards` 全绿（v3.0 ≤1100 行）

## 涉及文件（预期）

`docs/adr/0052-knowledge-base-docs-editor-writing.md`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/spec-index.md`、`docs/ROADMAP.md`、`docs/architecture/overview.md`、`docs/design/knowledge-base-docs*.md`、`docs/README.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：新增依赖实际安装与体积需在 M67/M68 spike 时复核；v3.0 已满 1100 行，只能改写既有条目。

## 实际改动与偏差

完成 ADR-0052（独立提交）与 v3.0 §4.5/§5.6/§8/§10、ROADMAP/overview/docs/README/spec-index 回写；设计主方案与体验子方案状态更新为已拍板（ADR-0049–0052）。验证：verify:guards 与 verify:docs-facts 全绿（v3.0 1100 行）。
