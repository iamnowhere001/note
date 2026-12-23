# M7-01 · 卡片联想（本机确定性向量「想起另一张」，可一键关闭）
何时读我：实现/评审此卡时。上游：ROADMAP §6 M7、ADR-0015、v3.0 §1.1（已修订）。前置拍板：仅本地联想放行、排在 M7 最后、零新增依赖。

## 目标
卡片底部提供「想起另一张」：点开时才在本机把当前卡片与已有卡片做特征哈希向量 + 余弦相似度，列出至多 3 条「可能相关」的卡片并跳转定位。
设置里可一键关闭；关闭后入口不渲染、不做计算，行为与 M6 完全一致。

## 非目标
- 不调任何云模型、不上传、不自动打标签或摘要、不下载模型权重、不新增依赖。
- 不新增服务端表/迁移/协议字段；不改搜索框行为（不做「语义搜索」）。

## 验收标准（可测）
- [ ] core：`embedText` 定长 256 且 L2 归一化、空文本/纯链接为零向量；`relatedNotes` 排序稳定可复现（score → createdAt → id）、排除自己/回收站/exclude、遵守 limit 与 minScore（vitest 6 例）
- [ ] web：`smartPrefs` 默认开启/关闭可读/坏存储回退/订阅通知（2 例）；`related` 缓存按内容复用、上限清空、从卡片池找相关（2 例）
- [ ] 卡片：开启时显示「想起另一张」，点开列出相关卡片或空态；点击定位到目标卡片；关闭开关/编辑/回收站/只读视图不显示
- [ ] 设置 → 通用 →「本地智能」：卡片联想开关，切换后立即生效
- [ ] `pnpm verify` 全绿；首屏预算不超；实测数字写入 ADR

## 涉及文件（预期）
`packages/core/src/related.ts`(+test)、`apps/web/src/domain/notes/related.ts`(+test)、`smartPrefs.ts`(+test)、`MemoCard.tsx`、`SettingsAppearance.tsx`、`App.tsx`、`styles.css`、`copy.ts`、`settingsCopy.ts`、`docs/adr/0015-*.md`、`Note-产品与技术方案-v3.0.md` §1.1

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：词面相似不是真语义，同义改写召回弱——已在 ADR 写明边界，后续可替换 `embedText`。

## 实际改动与偏差

宪章：修订 v3.0 §1.1——云端 AI 摘要/语义搜索仍排除，仅本机的「卡片联想（想起另一张）」受限允许（ADR-0015）。
实现：core 新增 related.ts（256 维特征哈希向量：CJK 二元组+英文词、FNV-1a 符号哈希、1+ln(tf)、L2 归一化；余弦≥0.12，取前 3，排序 score→createdAt→id，可复现）；web 新增 related.ts（按正文缓存向量上限 1000 条≈1MB、卡片池按需检索）、smartPrefs.ts（note.smart.related 默认开、可订阅）；MemoCard 底部「想起另一张」展开相关卡片并可跳转定位，设置→通用→本地智能可一键关闭，关闭后不渲染不计算、与 M6 一致。
测试与实测：core 6 例 + web 4 例；2000 张卡冷编码 13.3ms（0.007ms/张），热缓存检索 9.4ms/次；首屏 JS +1.2KB / CSS +0.1KB；pnpm verify 全绿。
偏差：零新增依赖下未引入模型与 SQLite 向量表，改为 core 纯 TS 即时计算；不做搜索框语义搜索（ADR 已记录）。

## 后续打磨（2026-12-23）
- 卡片星标改为打开双栏「相关笔记」弹窗：左本笔记 + 右相关笔记（最多 8 条，相关度百分比 + 共同标签高亮），两栏直接复用 `MemoCard`，编辑/置顶/历史/复制/删除/标签/菜单与主页面一致。
- 交互：右栏星标切换当前笔记并支持返回栈；删除当前笔记自动回退/关闭；相关卡片实时重算；左栏可在时间线中查看；<768px 为单栏分段页签；弹窗懒加载 + CSS 懒注入，首屏预算不变（JS 193.6/200KB、CSS 14.9/15KB）。
- 验证：`e2e/related-dialog.spec.ts` 10 例、`e2e/cohesion.spec.ts`、`e2e/settings-smart.spec.ts`、`e2e/a11y.spec.ts`、`e2e/critical-path.spec.ts`、`pnpm verify` 全绿。
