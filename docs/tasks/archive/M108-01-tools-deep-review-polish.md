# M108-01 · 思维工具深度审查与体验打磨：原地展开、目录检索、阅读进度与读后回链

档位：L
何时读我：实现/评审此卡时。上游：ADR-0056（思维工具静态知识库，含增补 16）；依赖：M97-01、M105-01。

## 目标

对「思维工具」大板块做一次完整走查后的体验补完：① 首页板块卡片在网格模式下点击后「原地」展开到该卡片所在行正下方（不再甩到九张卡片之后、不再滚走刚点的卡片，中宽下讲次标题不再截成三个字）；② 99 讲目录增加标题/副题/摘要/关键词检索（非正文全文检索），可直达、可清空、空态可恢复；③ 阅读页补阅读进度线、文末「标记已读」、回顶按钮与来源回链（从地基/脉络页进入阅读后返回原页）；④ 地基/脉络深读页联动已读状态；⑤ 细节统一：全读完的续读文案、板块卡片进度轨、卷首/尾声已读标记、收起面板焦点回卡片、从阅读页返回首页恢复滚动位置与同步缓存目录。

## 非目标

不做正文全文检索、不新增存储键/协议/Worker 改动、不改动内容资产（`public/tools`）、不重构「学习 · 九讲」与知识库文档模块、不引入新依赖。

## 视觉目标（UI / 样式卡必填，非 UI 卡删掉本节）
- 参考图：用户反馈截图（`成长战略` 卡片已高亮但面板不在原地）+ 现有首页/阅读页（`pnpm screenshot learn diji deep-growth tool-page`）。
- 要点：① 面板紧跟被点卡片所在行，整行铺满，被点卡片留在视口内；② 搜索框与视图切换同排、移动端独占一行；结果行沿用讲次行的序号+标题+右侧状态节奏，命中词用金色浅底标记；③ 阅读进度线贴顶栏下沿（2px 金色发丝线），回到顶部沿用应用 `BackTop`。

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 目录检索纯函数（多词 AND、大小写不敏感、相关度排序、含卷首尾声） | `domain/tools/search.ts`、`search.test.ts` | `vitest run src/domain/tools/search.test.ts` | — |
| 2 | 首页分行渲染让面板原地展开（3/2 列分行插入；窄屏/列表卡片内展开）；收起焦点回卡片；滚动只轻移到面板头可见 | `ToolsHome.tsx`、`ToolsSectionCard.tsx`、`tools.css` | E2E 位置断言 + 截图 | 1 |
| 3 | 搜索框与结果区接入首页（清空/Esc/Enter 首条、空态、命中高亮、隐藏视图切换）；续读全读完文案、卡片进度轨、卷首尾声已读；目录同步缓存与返回恢复滚动 | `ToolsSearch.tsx`、`ToolsHome.tsx`、`ToolsHomeView.tsx`、`ToolsSectionCard.tsx`、`load.ts`、`LearnView.tsx`、`learnCopy.ts` | 单测 + E2E + 截图 | 1,2 |
| 4 | 阅读页阅读进度线、文末已读按钮、`BackTop`；从地基/脉络进入后返回来源页并改返回文案 | `ToolPage.tsx`、`ToolReaderRoute.tsx`、`LearnView.tsx`、`tools.css` | E2E + 截图 | — |
| 5 | 地基页/脉络页已读标记（骨架芯片、基石/讲次头）与 `BackTop` | `FoundationAtlas.tsx`、`SectionAtlas.tsx`、`LearnView.tsx`、`worldview.css`、`section-atlas.css` | E2E + 截图 | — |
| 6 | E2E 更新（原「地基去读原文→返回首页」改返回地基；新增原地展开/搜索/已读联动/回链/axe），全量质量门与文档收尾 | `e2e/tools.spec.ts`、`docs/adr/0056-*.md`、`docs/architecture/overview.md`、本卡、CHANGELOG | `pnpm check`、`pnpm verify`、`pnpm verify:full` | 2–5 |

## 验收标准（可测，每条须能指向证据）
- [x] 网格模式 1440/800 宽点击任一板块卡片，`.tools-panel` 紧跟该卡片所在行之后、被点卡片仍在视口内，讲次行在窄栏不截断成三字
- [x] `searchTools` 单测全绿：空串/纯空白 → []；多词 AND；关键词/板块名命中；英文大小写不敏感；相关度排序与同分按目录顺序
- [x] 首页输入「贝叶斯」只命中 025；无结果有空态与清除按钮；Esc 清空、Enter 打开第一条；清空后恢复九宫格
- [x] 全部 99 讲已读时续读条文案变为「从头再读」；单板块读完卡片显示完成态；卷首/尾声读后紧凑条显示已读标记
- [x] 阅读页滚动后顶部进度线推进、文末「标记已读」与顶部开关同步、收起面板/关闭后焦点回卡片、从阅读页返回首页恢复滚动位置
- [x] 从地基页/脉络页「去读原文」进阅读页，返回按钮文案为「返回地基」/「返回板块脉络」并回到原页；地基/脉络页对应基石或讲次显示已读标记
- [x] `pnpm check`、`pnpm verify` 全绿；`e2e/tools.spec.ts` 全绿（含 axe serious/critical 为 0）

## 验收证据（L 档必填）
- 验收 1：`e2e/tools.spec.ts` ›「首页：网格原地展开不滚走卡片…」测 1440 面板紧跟卡片所在行（间距 < 40、下一行顺延、卡片在视口内）与 800 无标题截断；探针实测 1440 卡片 320–495、面板 507–985、下行 997；800 面板 top 507、讲次单列 442px、截断 0。
- 验收 2：`search.test.ts` 6/6 通过（空串/多词 AND/关键词与板块名/大小写/相关度与同分序）。
- 验收 3：E2E 首页用例：贝叶斯只命中 025、`<mark>` 高亮、无结果空态 + 清空、Esc 清空、Enter 打开首条 025。
- 验收 4：E2E 首页用例末段：写入 99 讲与卷首/尾声已读后 `已读 99 / 99`、续读「从头再读」、9 张 `.tools-card.is-done`、2 条卷首/尾声 `.is-read`。
- 验收 5：E2E「阅读页：滚动进度线…」：滚动 1800 后 `scaleX` ∈ (0.15, 1)，文末与顶部 `aria-pressed` 同步 true，返回首页滚动恢复 ≤ 4px 且 017 行 `.is-read`；首页用例收起后 `toBeFocused`；`pnpm check` 通过。
- 验收 6：地基用例：`#/learn/diji/006` 去读原文 →「返回地基」→ 标记已读 → 回 `#/learn/diji/006`、`#fd-stone-006 .fd-read-mark` 可见；脉络用例：017 去读原文 →「返回板块脉络」→ 回 `#/learn/deep/growth/017`、`#sa-card-017 .fd-read-mark` 可见。
- 验收 7：`pnpm verify` VERIFY_OK（guards/测试/构建/预算/文档事实）；`pnpm exec playwright test e2e/tools.spec.ts --config e2e/playwright.config.ts` 10 passed（含搜索态/展开态/阅读/地基/脉络与深色 axe，0 serious/critical）。

## 截图证据（UI / 样式卡必填，非 UI 卡删掉本节）
`pnpm screenshot learn tool-page diji deep-growth` → `.screenshots/latest/` 共 12 张（1440 浅/深 + 390 浅），另以探针核对 800 中宽、搜索/空搜索/展开/滚动恢复：
- 首页 1440 浅：唯一墨色主行动「随机一个」；标题 / 统计 / 续读条 / 卷首尾声 / 列头（标题 + 搜索 + 视图切换）/ 三列卡片字阶 ≤ 3 级、间距同台阶；搜索框与视图切换同排右对齐、无溢出。
- 首页 1440 深：卡片 / 纸面 / 描边三级层次清楚，文字与图标对比足够，无溢出。
- 搜索与展开：命中词金色浅底高亮，结果沿用序号 + 标题 + 右侧箭头；空态一句说明 +「清空搜索」；展开面板整行紧跟被点卡片所在行，被点卡片留在视口内。
- 800 中宽 / 390 移动：中宽两列、面板整行、讲次单列且完整换行（截断 0）；移动端搜索独占一行、面板卡片内展开、长标题完整换行，触控高度足够。
- 阅读页（`tool-page-*`）：返回与「标记已读」同排；贴栏 2px 金色进度线随滚动推进；文末胶囊与顶部开关同步；回顶圆钮不压正文；移动端标题不挤压。
- 地基 / 脉络（`diji-*` / `deep-growth-*`）：已读印记不改变行高，仍只留正文与脉络，无裸控件。
- 自检 10 条：主行动 1；字阶 ≤ 3；间距同台阶；hover / focus-visible / aria 状态齐全；空态带下一步；无原生控件；线稿图标尺寸统一；圆角 / 描边同令牌；深色与移动端无溢出；动效仅面板轻移与进度线。

## 涉及文件（预期）
`apps/web/src/domain/tools/search.ts`（新）、`search.test.ts`（新）、`load.ts`、`components/tools/ToolsSearch.tsx`（新）、`ToolsHomeIntro.tsx`（新）、`ToolsHome.tsx`、`ToolsHomeView.tsx`、`ToolsSectionCard.tsx`、`ToolPage.tsx`、`ToolReaderRoute.tsx`、`FoundationAtlas.tsx`、`SectionAtlas.tsx`、`views/LearnView.tsx`、`design/learnCopy.ts`、`design/copy.test.ts`、`styles/tools.css`、`styles/tools-search.css`（新）、`styles/tools-reader.css`（新）、`styles/worldview.css`、`styles/section-atlas.css`、`e2e/tools.spec.ts`、`docs/adr/0056-thinking-tools-library.md`、`docs/architecture/overview.md`、本卡与索引。

## 规模 / 风险
约 20 文件 / 700 行；风险：面板 DOM 从网格外移入网格内（`aria-controls`、列表/窄屏分支与持久化状态需保持）；`LearnView` 随路由 key 重挂载，来源回链与滚动恢复用模块级状态；新增样式须只用令牌（零散 px 0 新增）。

## 实际改动与偏差


- 新增 `ToolsSearch.tsx`、`ToolsHomeIntro.tsx`、`tools-search.css`、`tools-reader.css`；`ToolsHome.tsx` 350 行、`tools.css` 1053 行以过守卫（未改基线）。
- 从地基 / 脉络返回会带上刚读讲次并定位展开（E2E 发现并补齐）；其余验收范围未缩水。
- 工作区并存其他任务（M107-01 / M109-01）的未提交改动，本卡未触碰其文件，`pnpm verify` 在其存在下通过；未执行 git commit。
首页网格原地展开并按行插入面板、目录检索、阅读进度与文末已读、来源回链带讲次定位、地基/脉络已读联动全部落地；拆出 ToolsHomeIntro 与 tools-search/read 样式过守卫。
