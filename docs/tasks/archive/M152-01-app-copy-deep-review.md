# M152-01 · 应用文案深度审查与精修

档位：L
何时读我：审查或调整全应用界面文案（错字、重复、过期范围、歧义与格式一致性）、同步文案单测与 E2E 精确断言时。上游：`docs/product/invariants.md`（E4/E9）、`docs/tasks/archive/M110-01-app-copy-review-polish.md`、`docs/tasks/archive/M105-02-ai-copy-and-doc-ai-style.md`。

## 目标
- 逐文件审查 `apps/web/src/design/` 下全部界面文案，修正错字、重复、过期能力范围、歧义与格式不一致。
- 收敛同屏 / 同流程重复说明，保留用户看不到的差异与下一步；AI 文案统一「AI」及中文留空规则。
- 只改文案与对应测试断言，不改行为、样式、交互与产品命名体系。

## 非目标
- 不改「笔记 / 卡片 / 记录 / 输入台」产品命名与量词体系；不改 AI 提示词内部文本。
- 不改协议 / schema / 同步 / 备份逻辑与运行时依赖；不改历史 CHANGELOG、ADR、任务卡。
- 不触碰工作区既有 M151-01 未提交改动（含 `docsCopy.ts` / `settingsCopy.ts` 新增对齐文案与同卡其他文件）。

## 验收标准（可测）
- [x] 错字与格式类：`紧条` 清零、筛选占位无多余空格、`relatedCopy` 缩进与统计千分位统一、每周回顾句式与空格统一
- [x] 去重类：云端清空说明行说明 / 确认 / 脚注各司其职不重复；持久存储去掉重复状态前缀；知识库空态、标签空态、AI 说明不再复读
- [x] 准确性类：AI 范围与隐私说明覆盖当前全部 AI 任务且保留「不开启就不会发出任何外部请求」「确认发送预览后」「不同步、不进备份」；云端清空按钮统一「清空本地数据」；更新权限提示不再限定 macOS
- [x] 同步更新受影响单测与 E2E 精确断言（不删改测试凑绿），`pnpm --filter @note/web exec vitest run src/design/` 与 `pnpm check` 全绿
- [ ] 受影响的 Playwright E2E（`llm-annotation` / `map-insight-next` / `docs-tree` / `settings-data` / `learn` / `desktop-update`）实跑通过；`pnpm verify` 全绿

## 拆解与依赖

| 步 | 子目标 | 文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 设置、AI、智能与相关弹窗文案修订 | `settingsCopy.ts`、`llmCopy.ts`、`smartCopy.ts`、`relatedCopy.ts` | 文案单测 | 无 |
| 2 | 知识库、学习、周回顾、统计与主文案修订 | `docsCopy.ts`、`learnCopy.ts`、`weeklyCopy.ts`、`statsCopy.ts`、`copy.ts` | 文案单测 | 1 |
| 3 | 同步更新单测与 E2E 精确断言 | `copy.test.ts`、`statsCopy.test.ts`、`e2e/llm-annotation.spec.ts` 等 | `vitest run src/design/`、`pnpm check` | 1–2 |
| 4 | 受影响的 E2E 与质量门 | `e2e/*.spec.ts`、任务卡与 CHANGELOG | 相关 Playwright E2E、`pnpm verify` | 3 |
| 5 | 任务卡收尾与变更日志 | `docs/tasks/**`、`CHANGELOG.md` | `pnpm close-card` | 4 |

## 涉及文件（预期）
`apps/web/src/design/{settingsCopy,llmCopy,smartCopy,relatedCopy,docsCopy,learnCopy,weeklyCopy,statsCopy,copy}.ts`、`apps/web/src/design/{copy,statsCopy}.test.ts`、`e2e/{llm-annotation,map-insight-next}.spec.ts`、`docs/tasks/{README,M152-01-*}.md`、`CHANGELOG.md`

## 规模 / 风险
约 12 文件 / 60 行。风险：工作区已有 M151-01 未提交改动，`docsCopy.ts` 与 `settingsCopy.ts` 只能局部精确替换并保留新增键；部分文案被 E2E 完整句子断言，需全量搜索同步更新断言。

## 实际改动与偏差


- 文案精修：`settingsCopy.ts`（筛选占位、持久存储去「紧条」与状态前缀、云端清空三条去重、更新说明去复读）、`llmCopy.ts`（补全 AI 任务范围与隐私说明、脚注改「AI 结果」）、`smartCopy.ts`（示例与空态精简、其它→其他）、`relatedCopy.ts`（缩进与入口提示）、`docsCopy.ts`（两处空态出口）、`learnCopy.ts`（体检 / 写笔记 / 工具提示去重）、`weeklyCopy.ts`（峰值与周记句式）、`statsCopy.ts`（千分位）、`copy.ts`（清空本地数据 / 权限提示跨平台 / 标签空态精简）。
- 正文错字：`apps/web/src/domain/learn/lessons-what.ts` 的「承认紧条」改「承认紧张」（属文案正文修正，不改内容结构）。
- 测试同步：`copy.test.ts`、`statsCopy.test.ts`、`e2e/llm-annotation.spec.ts` 精确断言随新文案更新；未删改测试凑绿。
- 保留 M151-01 在工作区的未提交改动（含 `docsCopy.ts` / `settingsCopy.ts` 对齐键与其他文件），本卡未触碰、未覆盖。
- 偏差：`pnpm verify` 因工作区既有 M151-01 的 7 条 guards 违规失败（`EditorOverlays.tsx` / `WysiwygEditor.tsx` 新文件行数、`editor-blocks.css` 样式基线、M151 卡失效链接、ADR-0063 与 M151 卡孤儿文档），均非本卡文件；`pnpm verify:docs-facts` 同样只报 M151 的三条文档事实差异。本卡自身相关质量门与目标 E2E 均通过。

## 验收证据
- 文案单测：`pnpm --filter @note/web exec vitest run src/design/` → 17 files / 86 tests 全过（含 `copy.test.ts`、`statsCopy.test.ts`、`llmCopy.test.ts`）。
- 类型与单测：`pnpm check` → 14 tasks successful + oxlint 通过；`pnpm test:coverage` → core 91 tests / web 1255 tests 全过（行覆盖 core 98.73% / web 93.49%）。
- 其他已验证命令：`pnpm test:sync`（8 tests）、`pnpm test:contract`（Rust 3+24 tests）、`pnpm test:desktop`（29 tests + clippy）、`pnpm verify:ux`、`node scripts/verify/budget.mjs`（JS 236.0/240.0 KB，CSS 16.4/30.0 KB）均通过。
- Playwright E2E（独立 5393 端口 + 临时构建最新文案）：14 个相关 spec 共 71 tests 全过，含 `llm-annotation`、`settings-data`、`desktop-update`、`docs-tree`、`learn`、`related-dialog`、`weekly`、`weekly-page`、`stats`、`settings-llm`、`settings-llm-controls`、`map-insight-next`、`settings-smart`、`tools`、`visual`。
- `pnpm verify`：退出码 1，仅 `verify:guards` 报 M151-01 既有 7 条违规（如上）；其余单项均单独跑绿，未勾本项以如实反映 `pnpm verify` 未全绿。
偏差：验收未勾 1 项（--force 收尾，未勾项见验收清单）
