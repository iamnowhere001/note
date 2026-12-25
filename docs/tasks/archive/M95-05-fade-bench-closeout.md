# M95-05 · 切换手感收尾：入场动画缩到 120ms 纯淡入 + bench 知识库分层回归 + 消除入知识库占位闪屏

档位：L

何时读我：调整路由切换入场动效或扩展 `e2e/bench.spec.ts` 页面切换基准时。

## 背景与痛点
- `.view-in` 入场动画为 220ms 淡入 + 4px 上移，在 M95-01 去掉 Suspense 揭示等待后，这 220ms 成了切换「最后一段等待」。
- 基准只覆盖侧栏 8 个入口，缺知识库分层加载（总览 → 知识库 → 文档 → 编辑）的回归保护；而 M95-04 新增的 `DocsView` 内层 Suspense 在程序化点击（无 hover 预取）入知识库时会闪一下「正在载入…」占位，被扩展后的 bench 抓到。
- `Sidebar` 未做 memo：实测切换已 25–50ms，无证据表明侧栏重渲染是热点，不盲目加 memo。

## 目标
1. `.view-in` 改为 120ms 纯淡入（去掉 `translateY(4px)`），保持 `prefers-reduced-motion` 规则不变；同步更新 E2E 注释中的动画时长说明。
2. `e2e/bench.spec.ts` 新增「知识库分层加载」基准：真实 UI 建库 / 建文档，监测切换期间不出现 `.empty-state[role="status"]` 或 `.docs-editor-loading` 占位，并记录 kb / doc / editor 耗时。
3. 修复 bench 暴露的占位闪屏：`DocsOverview` 改为随 `DocsView` 同步渲染（总览不再单独挂 Suspense），保留 `KbPage` 懒加载与空闲预热。
4. 修复全量 E2E 暴露的两处竞态：文档页恢复阅读位置的 `requestAnimationFrame` 会把用户抢先滚动拉回旧值（挂载后先比较当前滚动与初始滚动，变化即尊重用户）；编辑器挂载后的首帧自动聚焦会在编辑入口改为过渡更新后抢走标题输入框焦点，把标题文字送进正文（焦点已在输入框 / 可编辑区时不抢）；目录树重命名的首帧自动全选改为输入框已聚焦时跳过，避免把刚输入的字一把删掉。
5. 结果：切换动效更跟手；知识库链路无占位闪屏；全量 E2E 通过；bench 回归守护覆盖到文档分层。

## 非目标
不改 `KbPage` / `DocPage` / `DocEditor` 的懒加载边界与预热策略；不给 `Sidebar` 加 memo（无实测收益）；不改 bench 既有断言阈值。

## 拆解与依赖
| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 入场动画 220ms 位移 → 120ms 纯淡入 | `styles/utilities.css`、E2E 注释 | `walk.spec.ts`、`map.spec.ts`、`docs-overview.spec.ts` | 无 |
| 2 | bench 增加知识库分层加载用例与占位监测 | `e2e/bench.spec.ts` | `NOTE_BENCH=1 … -g "页面切换\|知识库分层"` | 无 |
| 3 | 总览随 DocsView 同步加载，消除入知识库占位闪屏 | `views/DocsView.tsx` | 同一 bench 用例 `sawFallback=false` | 步 2 |
| 4 | 修复全量 E2E 暴露的三处首帧竞态：滚动恢复覆盖用户滚动、编辑器抢焦点、重命名全选覆盖已输入内容 | `components/docs/useDocPagePosition.ts`、`components/docs/editor/DocEditor.tsx`、`components/docs/DocsTree.tsx` | `docs-polish.spec.ts`、`docs-editor.spec.ts`、`shortcuts.spec.ts`（并行重复 8 次） | 步 1–3 |
| 5 | M95 系列收尾：`pnpm verify:full` + 汇总数字 | 任务卡证据 | `VERIFY_OK` + 全量 E2E 通过 | 步 1–4 |

## 验收标准（可测）
- [x] `.view-in` 动画 `120ms var(--ease)`，关键帧仅 opacity 0→1，无位移；reduced-motion 规则保留
- [x] `bench.spec.ts` 新用例「知识库分层加载：总览 → 知识库 → 文档 → 编辑均不闪加载占位」通过，`fallback=false`
- [x] 页面切换 bench 通过：冷开 25–79ms、复开 32–49ms，无占位闪屏，轻量中位数 <200ms，地图复开 <200ms
- [x] 知识库相关 E2E 无回归；`pnpm verify` 输出 `VERIFY_OK`
- [x] 收尾实跑 `pnpm verify:full` 并如实记录结果

## 涉及文件（预期）
修改：`styles/utilities.css`、`views/DocsView.tsx`、`components/docs/useDocPagePosition.ts`、`components/docs/editor/DocEditor.tsx`、`components/docs/DocsTree.tsx`、`e2e/bench.spec.ts`、`e2e/walk.spec.ts`、`e2e/map.spec.ts`、`e2e/docs-overview.spec.ts`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 8 文件 / 约 110 行。风险：低——纯 CSS 动效缩短不影响布局与可访问性（reduced-motion 直接近似关闭）；`DocsOverview` 合并进 DocsView 后分块 28.4KB（gzip 9.2KB），仍远小于优化前 319KB。

## 验收证据
- 动画：`utilities.css` `.view-in` 220ms → 120ms，`@keyframes view-in` 仅 `opacity: 0 → 1`
- bench 实测（预览服务）：`BENCH page-switch cold: 每日回顾=25ms 每周回顾=36ms 随机漫步=46ms 认知地图=79ms 探索利用=42ms 记录统计=45ms 知识库=36ms 回收站=33ms`；`warm: 每日回顾=49ms 每周回顾=39ms 随机漫步=37ms 认知地图=41ms 探索利用=46ms 记录统计=32ms 知识库=41ms 回收站=37ms`；`BENCH docs layered: kb=46ms doc=30ms editor=49ms fallback=false`
- 分块：`DocsView-*.js` 28.4KB（gzip 9.2KB，含总览；优化前 319KB）；`KbPage-*.js` 31.8KB（gzip 9.8KB）；`DocPage-*.js` 193.2KB（gzip 58.3KB）；`DocEditor-*.js` 996.1KB（gzip 326.8KB）
- 竞态修复验证：`docs-editor.spec.ts:27` 与 `shortcuts.spec.ts:219` 各 `--repeat-each=8 --workers=4` → 8 passed / 8 passed；`docs-polish.spec.ts:114` 与 `docs-editor.spec.ts:27` 各 3 次 → 6 passed
- 质量门：`pnpm verify` → VERIFY_OK；全量门 `pnpm verify:full` → `VERIFY_FULL_OK`（verify 13.5s + test:e2e 151.8s：200 passed / 4 skipped）

## 实际改动与偏差





（收尾时由 close-card 追加）
切换入场动画缩为 120ms 纯淡入；bench 增加知识库分层加载回归并修复入知识库占位闪屏（总览随 DocsView 同步）；修复全量 E2E 暴露的滚动恢复、编辑器首帧抢焦点、重命名全选三处竞态；pnpm verify:full 全量通过
