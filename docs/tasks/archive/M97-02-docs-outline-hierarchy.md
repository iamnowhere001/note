# M97-02 · 文档大纲对标语雀重排：四级标题入大纲、清晰层级缩进与左轨

档位：M
何时读我：改文档右侧大纲的解析范围、层级结构、折叠交互或样式时。上游：[knowledge-base-docs.md](../../design/knowledge-base-docs.md) §7.3、[knowledge-base-optimization.md](../../design/knowledge-base-optimization.md) §3 P1-2。

## 目标

按用户提供的语雀大纲截图重做文档右侧大纲，并修复四级标题不进大纲：

1. 大纲收录到四级标题（`####`），阅读态与编辑态实时大纲一致；五级及以下不进大纲。
2. 层级一眼可辨：父级带实心三角折叠钮，子级相对父级文字继续缩进，不再与父级文字左缘对齐；列表左侧一条发丝竖轨。
3. 头部对齐参考图：「大纲」与根级标题文字左缘对齐，标题右侧紧跟「隐藏/显示大纲（眼睛）」与「全部折叠/展开」两个幽灵图标按钮。

## 非目标

不改正文渲染、标题锚点 slug、Markdown 解析缓存、实时字数、左栏文档树、同步与协议；不引入新依赖。

## 视觉目标

- **参考图**：用户提供的语雀大纲截图（标题行两图标 + 左竖轨 + 三角折叠 + 子级缩进 + 当前项加粗）。
- **抄它 3 个具体点**：① 头部「大纲」右侧紧跟两个 16px 线性幽灵图标（划掉的眼睛 + 列表折叠图标），标题与根级条文字左缘对齐；② 列表左侧一条 1px 发丝竖轨，根级行首为 16px 缩进槽 + 实心小三角（展开朝下、折叠朝右），子级相对父级文字缩进一个台阶；③ 14px 条目、约 28px 行高、灰墨文字与单行省略，当前项金色加粗；底部保留「回到顶部」。
- **版式草图**：标题行（`大纲` + 眼睛 + 全部折叠）→ 左竖轨内嵌套列表（根级：三角槽 18px + 文案；子级：缩进 16px 递归）→ 回顶。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 先写失败测试：`####` 入 TOC、`#####` 不入；`outlineGroupIds` 返回全部有子级节点 | `components/docs/Markdown.test.ts`、`domain/docs/outline.test.ts` | vitest 红 → 绿 | — |
| 2 | 实现 TOC 收录 depth ≤ 4 与 `outlineGroupIds` 纯函数 | `components/docs/parse.ts`、`domain/docs/outline.ts` | 单测绿 | 1 |
| 3 | 重做大纲组件：根/叶对齐槽、实心三角、头部眼睛与全部折叠/展开按钮 | `components/docs/DocsOutline.tsx` | 组件渲染 + E2E | 2 |
| 4 | 重写大纲样式（左轨、缩进、字阶、行高、幽灵图标；零新增零散 px） | `styles/docs/doc-page.css` | `pnpm verify:guards` + 截图 | 3 |
| 5 | 更新 E2E 覆盖四级标题、可见缩进与全部折叠/展开；实跑 docs 相关用例 | `e2e/docs-polish.spec.ts` | Playwright | 3、4 |
| 6 | 截图自评、文档回写与收尾 | 设计文档、任务卡、CHANGELOG | `pnpm verify`、`pnpm verify:full`、`pnpm close-card` | 4、5 |

## 验收标准（可测）

- [x] `#### 四级标题` 出现在阅读态与编辑实时大纲中，`#####` 及以下不出现；标题锚点仍可点击跳转
- [x] 子级条目文字相对父级文字有明显缩进（E2E 比较 boundingBox x 递增），父级行首展示实心小三角并可折叠/展开
- [x] 头部含「大纲」标题与「隐藏/显示大纲」「全部折叠/展开」两个图标按钮；全部折叠后仅余顶层条目，再点全部展开恢复全部层级
- [x] 左侧发丝竖轨可见，当前项为金色加粗且长标题单行省略；底部「回到顶部」与回顶行为不回归
- [x] `pnpm check`、`pnpm verify`、`pnpm verify:full` 通过，截图（1440 浅/深）自评通过
- [x] 文档回写与 CHANGELOG 条目完成并 `pnpm close-card` 归档

## 涉及文件（预期）

`apps/web/src/components/docs/{parse.ts,Markdown.test.ts,DocsOutline.tsx}`、`apps/web/src/domain/docs/{outline.ts,outline.test.ts}`、`apps/web/src/styles/docs/doc-page.css`、`e2e/docs-polish.spec.ts`、`docs/design/knowledge-base-optimization.md`、任务卡与 `CHANGELOG.md`。

## 规模 / 风险

约 8 文件 / 200 行以内。风险：`doc-page.css` 零散 px 棘轮只许减不许增，重写大纲样式需全部走令牌；大纲变窄（224px）后深层级截断需确认省略号与可读性；现有 E2E 条目计数会因新增 h4 变化，需同步断言。

## 实际改动与偏差



## 验收证据

- 单测：`pnpm --filter @note/web exec vitest run src/components/docs/Markdown.test.ts src/domain/docs/outline.test.ts` → 32 passed（四级标题入 TOC、五级起不进；`outlineGroupIds` 与四级嵌套树）。
- E2E：`pnpm test:e2e e2e/docs-polish.spec.ts e2e/docs-edit-entry-chrome.spec.ts e2e/docs-writing.spec.ts e2e/a11y.spec.ts --trace=off` → 11 passed。新增断言：`#### 小节细目` 出现在大纲三级缩进下；同级根叶与根父级链接 x 差 ≤ 2，子级与四级标题逐级右移 > 8px；折叠/展开父级、全部折叠后仅余 3 项、全部展开恢复 5 项；实时大纲增删标题与回顶不回归；axe 0 serious/critical。
- 质量门：`pnpm check` 0 errors / 0 warnings；`pnpm verify` VERIFY_OK（guards 967 文件 / 299 文档、build、budget、docs-facts 等全绿）；`pnpm verify:full` VERIFY_FULL_OK（208 passed / 4 skipped，2.5m）。
- 截图（自评，1440×900）：`/tmp/outline-shots/light-1440-top.png`、`/tmp/outline-shots/light-outline.png`、`/tmp/outline-shots/dark-1440-scrolled.png`、`/tmp/outline-shots/dark-outline.png`。浅色：标题「大纲」与根级文字左缘对齐，右侧紧跟划掉的眼睛与列表折叠图标；左轨发丝线可见，根级实心三角朝下，三级/四级逐层缩进 16px，当前项金色加粗，长标题单行省略；深色滚到第二组后当前项金色可读、竖轨与三角可见、底部「回到顶部」按现有规则出现。几何量测：面板宽 224，根/三级/四级链接 x = 1184 / 1200 / 1216。
- 文档回写：`docs/design/knowledge-base-optimization.md` §P1-2 增补 M97-02 修订；`pnpm close-card M97-02` 归档并写入 CHANGELOG。
改动：大纲收录四级标题（五级起不进），子级每级再缩进 16px，加左侧发丝竖轨、实心三角折叠、头部眼睛与全部折叠/展开图标；样式全走令牌（零散 px 120→98）。
验证：单测 32 passed、相关 E2E 11 passed、pnpm verify VERIFY_OK、pnpm verify:full 208 passed / 4 skipped，截图自评见卡内。
偏差：顺带修正并行卡 M98-01 的相对链接以恢复守卫；当前项沿用品牌金色加粗而非参考图墨黑。
