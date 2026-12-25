# M91-01 · 知识库总览体验重构：书签式续读、内容线索卡片与紧凑分组收口

档位：L
何时读我：改知识库总览（`#/docs`）的信息层级、续读入口、卡片结构、网格/列表视图时。上游：[knowledge-base-docs.md](../../design/knowledge-base-docs.md) §3.1、[knowledge-base-optimization.md](../../design/knowledge-base-optimization.md) §2 P0-1 / §3 P1-3、M71-01、M71-02、M75-01。

## 目标

从资深产品设计视角解决当前总览「通用副标题占位、续读像标签胶囊、卡片正文被图标挤窄、空库元信息重复报空、列表切换器笨重、卡片统计全量算字数」的问题，做到简洁而不简单：

1. **页头与续读收口**：页题沿用 `--font-display` 衬线与产品「纸·墨·金」语言；删去自我解释型副标题，主按钮只在非空态显示（空态只留空态内唯一主行动）；「继续阅读」改为左侧金色书脊线的书签式通栏入口（上行标签、下行文档题、右侧所属库与箭头），保留 `.docs-continue*` 测试锚点。
2. **卡片信息重构与提速**：拆出 `DocsKbCard.tsx`；网格改自适应多列（目标列宽 ≥236px），卡片纵向三段（图标+标题+轻角标 / 描述与最近一篇文档线索或下一步提示 / 发丝线底栏：文档数 + 相对时间，完整时间入 `title`）；空库给「从第一篇文档开始」替代「0 篇文档 · 还没有更新」的冗余否定。新增单遍派生 `kbOverviewSummaries`，不再为总览逐卡跑 `markdownPlainText`。
3. **分组与视图收口**：「全部知识库」右侧补安静计数；网格/列表切换改图标按钮（`aria-label` 仍为网格/列表视图、`aria-pressed` 同步）；列表视图改单张纸页内发丝分隔行；常用紧凑条去重阴影、收起文案精简为「收起 / 展开」，折叠与 `local_meta` 契约不变。

## 非目标与取舍

- 不重新加回总览过滤框（尊重 M75 取舍），不做自定义分组、协作、模板封面图、新建文档二级入口。
- 保留 `overviewGroups` 的置顶双区语义、全部卡片「已置顶」角标、拖拽排序与「…」菜单内联删除确认、视图/折叠本机偏好键。
- 无需 ADR：纯展示与本地派生优化，不碰协议 / schema / 迁移 / 状态机 / 首屏预算 / 新依赖。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 卡片摘要与相对时间纯函数（先红后绿） | `domain/docs/kbView.ts`（+test） | vitest：存活过滤、最近文档、单遍计数、时间边界 | 无 |
| 2 | 卡片拆件、续读书签条、图标视图切换与文案 | `components/docs/{DocsOverview,DocsKbCard}.tsx`、`design/docsCopy.ts`（+test） | vitest、typecheck、守卫（≤400 行） | 1 |
| 3 | 总览 / 网格 / 列表 / 常用条 / 响应式样式重绘 | `styles/docs.css` | 相关 E2E + axe + 状态矩阵截图 | 2 |
| 4 | 文档口径回写与归档后全量门 | `design/knowledge-base-docs.md`、`knowledge-base-optimization.md` | `close-card` 后跑 `verify` / `verify:full` | 3 |

## 验收标准（可测）

- [x] 无副标题占位；有续读目标时书签条含标签、文档题、所属库且点击回到对应文档；目标删除后不渲染；空库态页面只出现 1 个「新建知识库」按钮。
- [x] 卡片显示最近一篇存活文档标题（空标题回退「未命名文档」）、发丝底栏相对时间与文档数；0 篇文档显示「从第一篇文档开始」，不显示「还没有更新」；`kbOverviewSummaries` 忽略已删文档且不调字数解析。
- [x] 视图切换为图标按钮且可访问名保持「网格视图 / 列表视图」，`aria-pressed` 与本机偏好刷新保持；列表视图为单纸页分隔行；菜单 hover / focus / 触屏可达、删除确认焦点默认取消。
- [x] 「常用」收起/展开、`aria-expanded` 与 `docs_pinned_collapsed` 刷新保持沿用原契约；置顶/前移/删除/撤销流程不回归。
- [x] 新文案全部在 `docsCopy.ts` 且测试通过；无裸色值、无硬编码中文、无新依赖；Web 源码单文件 ≤ 400 行；E2E axe 0 serious/critical。
- [x] 相关单测、`pnpm check`、文档总览相关 E2E 通过；`close-card` 后 `pnpm verify` 与 `pnpm verify:full` 结果如实记录；桌面 1440 浅/深、1080 浅、768 窄屏、390 移动、空态截图人工复核无横向溢出与重叠。

## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/domain/docs/kbView.test.ts src/design/docsCopy.test.ts src/components/docs/DocsKbCard.test.ts` → 3 文件 / 16 通过（含「总览摘要单遍统计存活文档并选出最近一篇」「卡片相对时间按刚刚/分钟/小时/天/日期分档」「空库卡片给下一步提示而不堆砌否定元信息」）。
- 知识库 E2E：`pnpm test:e2e docs-overview docs-polish docs-tree` → 13 通过（含新增 `e2e/docs-overview.spec.ts` 2 例：空态唯一主行动 / 书签续读 / 最近文档线索 / 图标视图切换 / 键盘菜单，以及 1080·768·390、深色、触屏、reduced-motion 无横向溢出 + axe 0 serious/critical）。
- 全量门：`pnpm verify` → VERIFY_OK（16.9s）；`E2E_WORKERS=2 pnpm verify:full` → VERIFY_FULL_OK（verify 12.6s + test:e2e 285.4s，196 passed / 2 skipped）。默认 4 worker 跑全量时曾出现与本卡无关的时序抖动（`docs-polish` 阅读位置恢复、`shortcuts` 目录树重命名，单独重跑均通过），CI 等价并行度 2 下稳定全绿。
- 截图：`.screenshots/kb-overview-refine/` 01–10（1440 浅 / 深、1080 浅、列表、置顶、删除确认、768、390 浅 / 深、空态），人工复核无横向溢出与重叠。
- 形状：`DocsOverview.tsx` 257 行、`DocsKbCard.tsx` 157 行（≤400）；新增样式行无裸色值；新增文案均在 `docsCopy.ts`；`verify:guards` 通过。
- 顺带修复：`e2e/docs-overview.spec.ts` 的 `backOverview` 窄屏抽屉等待竞态（按 1023px 断点等「打开文档树」可见再点，避免路由先变、React 后渲染时误判而点到移出视口的按钮）；`M69-01` 归档卡内一枚失效相对链接。

## 风险

纯视觉重构可能影响既有 `.docs-kb-card*` / `.docs-continue*` / 常用折叠选择器，保留锚点类名并实跑 `docs-tree` / `docs-polish` 及新增总览 E2E；时间文案在快照抖动通过固定 `now` 单测与 E2E 相对断言规避。

## 实际改动与偏差

实际改动：总览页头收口 + 书签式续读条、拆出 DocsKbCard 与 kbOverviewSummaries/docFreshness 纯函数、图标视图切换与单纸页列表、常用条去重；docs.css 重绘响应式并按 M91 口径回写设计文档。
偏差：保留原有测试锚点类名；顺修 E2E backOverview 窄屏抽屉等待竞态与 M69-01 归档卡失效链接；M89-01 遗留回归（智能示例标签对比度、walk/llm-annotation 过时文案）另走独立 S 提交 601a933。
