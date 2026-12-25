# M96-01 · 「探索利用」改版为「思维工具」：9 板块 99 讲静态武器库 + 九讲子类目 + 知识库式首页

档位：L
何时读我：改思维工具首页 / 阅读页 / 内容导入、或调整学习九讲入口时。上游：[ADR-0056](../../adr/0056-thinking-tools-library.md)、ADR-0030。

## 目标

1. **入口改名与归位**：侧栏「探索利用」→「思维工具」，排在「记录统计」后、「知识库」前；旧 `#/learn` 链接与九讲进度保留。
2. **内容武器库**：把飞书 wiki《03_思维工具》及子文档导入为 9 个板块 × 99 讲 + 卷首/尾声/延伸阅读/附录，编号 001–099；配图转压缩 webp 随版本发布。
3. **九讲变子类目**：「学习 · 九讲」收进「学习教育」板块下的「子类目」，`#/learn/jiujiang` 保留九讲地图、学习体检与讲义阅读。
4. **知识库式首页**：一页纸刊头 + 统计口径 ⓘ + 可折叠 9 板块目录（讲次/分钟/已读）+ 学习教育内嵌子类目。
5. **阅读与回写**：复用文档 Markdown 管线、本机配图、桥接卡片与写笔记（带 `#思维工具/<板块>`）、延伸阅读返回父讲；懒加载不进首屏预算与 PWA 预缓存。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 飞书 wiki 抓取与 JSON / webp 资产生成 | `scripts/import-tools-wiki.py`、`apps/web/public/tools/*` | `data.test.ts`（9 板块 / 99 讲编号连续 / 关键词 / 配图存在） | 无 |
| 2 | 工具目录纯逻辑与加载持久化（先红后绿） | `domain/tools/{types,tools,load,prefs}.ts`（+test） | vitest | 1 |
| 3 | 首页 / 阅读页 / 桥接 / 路由分发与文案 | `components/tools/*`、`views/LearnView.tsx`、`design/learnCopy.ts`、`styles/tools.css` | vitest、typecheck、截图 | 2 |
| 4 | 本地配图白名单与 PWA 跳过 tools | `domain/docs/markdown.ts`、`components/docs/DocImage.tsx`、`vite.config.ts` | `markdown.test.ts`、构建产物 `sw-assets.json` | 1 |
| 5 | E2E / 截图 / 文档收尾与质量门 | `e2e/tools.spec.ts`、`e2e/learn.spec.ts`、`scripts/screenshot.mjs`、规格/索引/CHANGELOG | `verify:guards`、相关 E2E、`verify:budget` | 3、4 |

## 验收标准（可测）

- [x] 侧栏 7 个一级入口顺序为 每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计 / 思维工具 / 知识库，文案为「思维工具」。
- [x] 首页一页纸含卷首、9 个板块、附录共 12 组；板块可折叠并持久化；「学习教育」下含「学习 · 九讲」子类目（3 卷 9 讲 + 进入九讲地图）；统计 ⓘ 弹层可开合。
- [x] `#/learn/038` 阅读页渲染标题、副题、正文与本地配图（naturalWidth > 0），可标已读（进度沿用 `note.learn.progress`）、桥接本人卡片、写一张带 `#思维工具/学习教育` 的卡片、上一篇/下一篇。
- [x] 延伸阅读 `r-` 页可打开并返回父讲；九讲 `#/learn/jiujiang` / 讲义 / 体检不回归。
- [x] 首页、阅读页与九讲地图 axe 无 serious / critical（含深色）。
- [x] 内容数据校验：9 板块 / 99 讲编号连续、关键词 ≥ 3、摘要与配图链接存在、22 篇延伸阅读与 13 篇附录齐全。
- [x] `pnpm check`、`verify:guards`、`verify:budget`、相关 E2E 通过；`public/tools` 不出现在 PWA 预缓存清单。

## 验收证据

- 单测：`pnpm --filter @note/web test` → 167 文件 / 977 测试通过（含 `domain/tools/tools.test.ts` 6、`data.test.ts` 5、`markdown.test.ts` local 图用例、`copy.test.ts` 文案断言）。
- 构建：`pnpm --filter @note/web build` 通过；LearnView chunk gzip 29.45KB、Markdown chunk 48.41KB、入口 206.84KB；`dist/sw-assets.json` 不含 `tools/*`。
- 截图：`pnpm screenshot learn learn-map tool-page --out .screenshots/tools-check` → 9 张（desktop-light / desktop-dark / mobile-light），人工目检首页与阅读页无溢出。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/tools.spec.ts e2e/learn.spec.ts` → 7 passed。
- 形状：`pnpm verify:guards` → 1340 文件 / 288 文档通过；无新依赖；文案全部在 `learnCopy.ts`；样式无裸色值/零散 px。

## 风险

内容总量约 30MB（393 张 webp），只走运行时缓存，首次打开配图需联网；飞书 wiki 内容更新需手工重跑导入脚本；`#/learn` 路由同时承载工具与九讲两套视图，分发以 id 前缀区分。

## 实际改动与偏差



实际改动：新增 `domain/tools`、`components/tools`、`styles/tools.css` 与 `public/tools` 静态资产；`LearnView` 改为工具/九讲双路由分发；`SideNav` 顺序与文案调整；`markdown`/`DocImage` 增加本地工具配图；PWA 预缓存跳过 `tools`。
偏差：未提交 git（待用户确认是否将 30 文件以上的内容资产与代码分批提交）；导入脚本依赖本机 `lark-cli`，运行时数据已入库不再依赖。
实际改动：新增思维工具领域、组件、样式与 public/tools 静态资产（导入脚本 scripts/import-tools-wiki.py）；LearnView 双路由分发；SideNav 顺序与文案；doc 本地配图与 PWA 跳过 tools。
验收：单测/守卫/verify 通过；tools/learn E2E 7 passed；截图 9 张已目检。
偏差：未提交 git；全量 verify:full 未跑（仅相关 E2E）。
