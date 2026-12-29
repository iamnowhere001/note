# M155-01 · note. 官网产品体验优化：作者手记 + 思维工具别册 + 取舍与细节

档位：L（主观视觉验收 + 跨官网数据 / 组件 / 样式 / 脚本 / 测试 / 文档）
何时读我：验收、维护或继续打磨 `apps/site` 官网个人作品介绍与思维工具「别册」前。上游：`docs/archive/official-site.md`（v1.3）、`docs/design/ui-checklist.md`、`docs/design/visual-system.md`。

## 目标
- 保持「纸 · 墨 · 金」与一张纸五个时刻不变，把官网打磨成更有作者气质的个人作品介绍页：立场条下加一段「作者手记」，取舍区加引导句并去重，更新 / FAQ 眉题与全站中文眉题一致，页脚写明个人作品。
- 新增「别册 · 思维工具」区块（`#thinking-tools`）：一张缝线目录纸介绍九大板块 99 讲、板块脉络与读完回看自己的卡片，指向在线体验 `#/learn`，不打断原有纸面节奏。
- 导航新增「思维工具」（共 6 项），滚动当前项、移动抽屉、无 JS / reduced-motion 回退与三档视口体检全部覆盖。

## 非目标
- 不改 `apps/web`、Worker、D1、Tauri、协议与同步；不引入新依赖 / 运行时脚本 / 第三方请求。
- 不做全站深色、统计、Cookie、独立 changelog、博客、英文版；不虚构评价、数字或未验证事实。
- 「五个时刻」编号与纸面 sticky 结构不变；「守」仍是全站唯一深色大区块。

## 视觉目标
- 参考目标：延续已上线官网的「纸 · 墨 · 金」与一张纸五个时刻，不新增配色与装饰；别册对标实体书的目录页 / 扉页（细线分栏、序号对齐、缝线书脊、宋体标题），安静而具体。
- 版式草图：立场条 ← 左 1fr 主句 + 右 300px 手记（细竖线，底部对齐）；别册 ← 左 5fr（眉题 / 两行宋体大标题 / 两段正文 / 三条证据 / 文字链）| 右 7fr（`--sheet` 目录纸：页眉 + 9 行两行式目录 + 页脚引文）。`≤1023px` 单列。
- 具体 3 点：① 手记眉题金色等宽 10.5px + 宋体 15px/1.9 正文 + 墨色落款；② 目录纸左侧金色缝线、书脊暗影、01 行金色「地基」小标签；③ 纸背色带（`--paper-deep`）只做纸面到夜色的过渡，金色仅用于缝线、01 标签、当前导航线与手记眉题。

## 验收标准（可测）
- [x] 立场条新增「作者手记」（数据在 `site.ts`），桌面右栏 / 移动单列，对比度 AA，不改变原大标题版式。
- [x] 新增「别册 · 思维工具」区块：九板块目录（01 基本世界观 … 09 高观点，共 99 讲）与 `apps/web/public/tools/catalog.json` 的编号 / 名称 / 讲数 / 简介一致。
- [x] 别册写明真实功能事实（板块脉络、读完回看卡片、阅读进度只存本机）与在线入口 `#/learn`；外链新窗口 + `rel="noopener noreferrer"`；`webApp` 字面量仍只在 `site.ts` 出现一次。
- [x] 导航新增「思维工具」（6 项）：桌面当前项、移动抽屉、锚点偏移正常；无 JS / reduced-motion 下别册内容完整可读。
- [x] 取舍区加引导句并去掉「它适合 / 适合」重复字样；更新 / FAQ 眉题与全站中文眉题一致；页脚写明个人作品。
- [x] `site.test.ts` 更新并新增别册数据 / 目录对齐断言；`shoot-site.mjs` 覆盖别册截图与当前项；三档视口无横向溢出、axe 0 serious/critical。
- [ ] `pnpm check`、`pnpm verify`、`pnpm verify:full` 全绿；HTML+CSS+JS ≤ 120KB gzip、JS ≤ 25KB；改版截图自评通过。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 建卡 + 方案盘点 | `docs/tasks/M155-01-site-experience-design.md` | 本卡 | 无 |
| 2 | 文案与数据：手记、取舍引导、别册九板块、导航、meta | `apps/site/src/data/site.ts` | 单测 | 1 |
| 3 | 组件：立场条手记、别册目录纸、取舍区、更新眉题、页脚 | `src/components/*`、`src/pages/index.astro` | 构建 | 2 |
| 4 | 样式：别册双栏 / 缝线目录纸 / 移动端；手记右栏；取舍区 | `src/styles/sections.css`、`site.css` | 三档截图 | 3 |
| 5 | 渐进增强与体检：导航当前项、滚动揭示、截图脚本 | `src/scripts/paper.ts`、`scripts/shoot-site.mjs` | `shoot-site` | 4 |
| 6 | 测试 / 文档 / 收尾：站点单测、设计方案回填、CHANGELOG、close-card | `site.test.ts`、`docs/archive/official-site.md`、`docs/tasks/README.md` | `pnpm verify`、`verify:full`、`close-card` | 5 |

## 规模 / 风险
约 12 文件 / 约 500 行（含测试与文档）。风险：别册目录纸在 768 / 390 宽度下的换行与溢出；新导航项在 1024 宽度下的平衡；新增滚动揭示需兼容无 JS 与 reduced-motion；文案不能夸大思维工具与 AI 能力。

## 实际改动与偏差



- **新增别册**：`ThinkingBook.astro` + `thinkingBook` 数据（`titleLines / body / proofs / toc / quote / sections`，`toolsApp = ${webApp}/#/learn`）；九板块的编号、名称、讲数、简介逐项对齐 `apps/web/public/tools/catalog.json`；目录纸含缝线、书脊暗影、01「地基」标签与页脚引文；`paper.ts` 增加 `#thinking-tools` 导航当前项与 `.book-copy / .book-sheet` 揭示（0 / 80ms）。
- **既有区块打磨**：立场条右栏加「作者手记」（`stance.note / noteLabel / sign`）；03 看正文移出思维工具；取舍区加 `audiences.lead`、去掉 h3 重复小字；更新 / FAQ 改用 `.eyebrow` 中文眉题；页脚改为「个人作品 · 本地优先的卡片笔记与知识库。」并加 `text-wrap: balance`；Hero 小字由 `releases.json` 拼 `v0.2.2`；导航新增 `思维工具`（共 6 项，1024 宽度实测不重叠）。
- **测试 / 文档 / 偏差**：`site.test.ts` 17 例（新增目录对齐、工具入口 2 例，更新导航 6 项与作者手记断言）；`shoot-site.mjs` 增别册截图 / 当前项 / 9 行 99 讲 / rel / 无 JS / reduced-motion 断言；`docs/archive/official-site.md` 回填 v1.3（5.5 别册，后续小节顺延）。偏差：`verify:full` 中 1 条无关既有 E2E 失败（`e2e/experience.spec.ts` 列表切换 `YZ第二行正文X`，单独复跑同样失败，未改 `apps/web` 编辑逻辑）；官网未部署，线上仍是旧版本。

## 验收证据

- **单测 / 类型 / 门禁**：`pnpm --filter @note/site typecheck` 通过；`pnpm --filter @note/site test` → 17/17（含九板块与 `catalog.json` 逐项相等、合计 99 讲、`links.toolsApp` 以 `#/learn` 结尾、`webApp` 字面量仍只在 `site.ts` 出现一次）；`pnpm check` → 14 tasks successful、oxlint 0 warning / 0 error；`pnpm verify` → `VERIFY_OK（10.4s）`（guards / docs-facts / build / test:coverage / verify:budget 等全绿）。
- **站点体检**：`node apps/site/scripts/shoot-site.mjs` → 通过：三档视口（1440×900 / 768×1024 / 390×844）无横向溢出、无控制台错误、axe 0 serious/critical；`#thinking-tools` 时桌面当前导航为「思维工具」，别册 9 行合计 99 讲，在线入口 `rel="noopener noreferrer"` 且指向 `/#/learn`；无 JS 与 reduced-motion 下 `.book-copy / .book-sheet` 均 `opacity: 1`。另手测 1024×768：导航 255.5–671.5、右侧操作 820.3–992，无重叠。
- **看图自评**：Read `.screenshots/site/{desktop,tablet,mobile}-book.png`、`desktop-updates.png`、`desktop-footer.png` 与 `/tmp/site-{desktop,mobile}-stance.png`、`site-desktop-audiences.png`：桌面别册左右分栏底对齐、目录纸三行节奏清晰（序号 / 宋体名 / 讲数 / 13px 简介）、金色只落在缝线 / 01 地基 / 手记眉题；390 下单列不挤压、目录行不溢出；手记在移动端以横线分隔；取舍区无重复小字、引导句不抢标题；页脚一句话单行不孤字。首轮 axe 报 `.book .eyebrow` 在 `--paper-deep` 上对比度不足，已改用 `--ink-muted-strong` 复检通过；页脚原 18em 孤字换行已调 22em 并复看。
- **构建 / 预算**：`astro build` + `check-dist` 通过：gzip HTML 9.3KB + CSS 7.7KB + JS 2.2KB = 19.2KB（预算 120KB）；最大 AVIF 27.9KB（预算 180KB）；图片 11 张、CSS 1 个；内联脚本哈希写入 `_headers`。
- **`verify:full`**：verify 通过 + Playwright 278 passed / 5 skipped / 1 failed（无关既有用例 `e2e/experience.spec.ts:36`，失败值 `YZ第二行正文X`，单独复跑一致；未计入本卡验收）。
完成：立场条加作者手记；新增别册·思维工具（九板块 99 讲目录纸 + 在线入口），导航 6 项；取舍区引导与去重、中文眉题、页脚署名与 Hero 版本号。
偏差：验收未勾 1 项（--force 收尾，未勾项见验收清单）
