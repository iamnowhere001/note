# M65-03 · 决策卡：文档渲染管线与粘贴/复制安全边界（ADR-0051）

何时读我：实现 M67 阅读渲染与粘贴复制前。上游：`docs/design/knowledge-base-docs.md` §4、§7、§12.1；`docs/design/knowledge-base-docs-experience.md` §2–§3、§6；依赖：M65-01（ADR-0049）、M65-02（ADR-0050）。

## 目标

把阅读渲染管线（mdast→React、懒加载边界、URL 白名单、原始 HTML/外链图策略）与「HTML→干净 Markdown」粘贴、三 MIME 复制、恶意样本安全门落成 ADR-0051，并回写 v3.0 §7 与索引。

## 非目标

不实现渲染器/粘贴代码（留给 M67-01/M67-03）；不引入运行时依赖（随 ADR-0052 一并批准）；不改变卡片轻标记渲染；不把粘贴 HTML 存库或渲染。

## 验收标准（可测）

- [x] `docs/adr/0051-knowledge-base-docs-render-paste.md` 独立 `docs(adr)` 提交且早于实现
- [x] v3.0 §7 渲染安全条目写回文档管线、原始 HTML 降级、外链图点击加载、粘贴/复制规则与恶意样本门
- [x] ADR 写明不做方案：存/渲染 HTML、`dangerouslySetInnerHTML`、第三方清洗依赖、自动下载外链图
- [x] overview §7、ROADMAP、docs/README（ADR 计数/范围）、spec-index 同步
- [x] `pnpm verify:docs-facts` 与 `pnpm verify:guards` 全绿（v3.0 保持 ≤1100 行）

## 涉及文件（预期）

`docs/adr/0051-knowledge-base-docs-render-paste.md`、`docs/spec/Note-产品与技术方案-v3.0.md`、`docs/spec-index.md`、`docs/ROADMAP.md`、`docs/architecture/overview.md`、`docs/README.md`、`docs/tasks/README.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：v3.0 已满 1100 行，只能改写既有条目（净增 0 行）。

## 实际改动与偏差

完成 ADR-0051（独立提交）与 v3.0 §7 渲染安全条目回写；补充 spec-index 安全行 ADR 引用与 overview/ROADMAP/docs/README 索引。验证：verify:guards 与 verify:docs-facts 全绿（v3.0 1100 行）。
