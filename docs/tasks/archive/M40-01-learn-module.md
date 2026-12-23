# M40-01 · 学习模块「学习 · 九讲」

何时读我：改学习模块（`#/learn`）、九讲内容、学习体检或卡片桥接时。上游：`docs/design/visual-system.md` §5.12、`docs/product/invariants.md` E3/E4/E5/E8/E9；依赖：无。

## 目标
在侧栏「随机漫步」下新增「学习」入口：以「我们塑造了工具，工具也塑造了我们」为线索，用三卷九讲回答「什么是学习 / 学习什么 / 如何高效学习」；把阅读变成学习闭环——学习体检生成三问画像与推荐三讲，每讲把关键词桥接到用户自己的卡片，并可当场写一张带 `#学习` 标签的卡片；已读/已练进度与体检结果只存本机。

## 非目标
不改协议、schema、同步与 Worker；不新增运行时依赖；不做学习内容云端同步；不引入连续打卡/排行榜等焦虑指标；不改既有随机漫步/回顾/统计行为。

## 验收标准（可测）
- [x] 侧栏「随机漫步」下出现「学习」入口（`IconLearn` 灯形图标），路由 `#/learn`、`#/learn/check`、`#/learn/<讲次>` 可深链且非法编码不抛异常（`router.test.ts`）
- [x] 三卷 × 三讲九讲完整内容（表征/图式/心智模型、默会知识、可取的困难、综合调研、自主支持、拥抱与桥接、认知负荷、ICAP、刻意练习），每讲含核心命题、正文、图示、金句、带走三件事、工具的反身、试一试、桥接关键词（`lessons.test.ts`）
- [x] 卷首三问罗盘 + 九讲地图卡片（已读/已练/时长状态）+ 开始/继续读/随机一讲/学习体检入口
- [x] 讲义页：已读切换、试一试步骤与「我练过了」、`#学习` 写卡片（成功/失败行内状态，不弹成功 Toast）、上一讲/下一讲（自动标记已读）
- [x] 回到你的卡片：按关键词本地确定性匹配用户卡片（忽略已删除，分数优先、同分取新，最多 3 张），高亮命中词并可跳转卡片；无命中给出写卡片引导
- [x] 学习体检：九道情境题（一题对应一讲）→ 三问维度百分比/档位 + 得分最低三讲推荐；结果与进度存 `localStorage`（`note.learn.check` / `note.learn.progress`），损坏数据安全回落
- [x] 文案全部来自 `copy.ts`（`learnCopy.ts` 并入 COPY）且 `copy.test.ts` 覆盖模板；浅/深主题只走令牌，无裸色值
- [x] `e2e/learn.spec.ts`：入口→地图→讲义桥接→写卡片回时间线、体检全流程与刷新保留、地图/讲义/体检 axe 无 serious/critical
- [x] `pnpm verify` 全绿；首屏预算内（学习视图与样式懒加载）；1440×900 浅/深与 390×844 截图目检通过

## 涉及文件（预期）
`apps/web/src/domain/learn/*`（types / lessons-what / lessons-choose / lessons-how / lessons / check / progress / bridge + 单测）、`apps/web/src/components/learn/*`、`apps/web/src/views/LearnView.tsx`、`apps/web/src/styles/learn.css`、`apps/web/src/design/{learnCopy.ts,copy.ts,copy.test.ts}`、`apps/web/src/components/{Icon.tsx,Sidebar.tsx}`、`apps/web/src/app/{router.ts,router.test.ts,lazyViews.ts}`、`apps/web/src/App.tsx`、`e2e/learn.spec.ts`、`scripts/screenshot.mjs`、本卡与索引、视觉系统文档。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：九讲内容体量与单文件行数（按卷拆三个内容文件）、学习视图 chunk 体积（懒加载，不进首屏）、桥接关键词误匹配（多字关键词 + 上限 3 张 + 同分取新）。

## 实际改动与偏差

完成：侧栏随机漫步下新增「学习」模块（#/learn）：三卷九讲内容（表征/图式/心智模型、默会知识、可取的困难、综合调研、自主支持、拥抱与桥接、认知负荷、ICAP、刻意练习）、三问罗盘卷首与九讲地图、讲义阅读（图示/金句/带走三件事/工具的反身/试一试）、关键词桥接用户卡片并可当场写带 #学习 标签的卡片、九题学习体检（三问画像+推荐三讲）、本机已读/已练与体检结果。；偏差：内容按卷拆三文件、样式在懒加载 styles/learn.css，视图分块约 25KB gzip 不进首屏（预算 JS 180.9/200KB、CSS 14.7/15KB）；进度与体检仅 localStorage 不同步；截图脚本新增 learn/learn-lesson 场景，e2e/learn.spec.ts 3 例通过。；验证：web 单测 66 文件 371 例全过（新增 learn 4 文件 21 例 + router/copy 断言），pnpm verify 全绿，1440×900 浅/深与 390×844 截图目检、axe 无 serious/critical。

### 二次打磨（细节体验，2026-12-22）
- **桥接**：头部显示总相关数「相关 N 张」；长卡片片段按首个命中关键词开窗（两侧省略号）；超过 3 张底部提示「共 N 张相关，先看最相关的 M 张」。
- **写卡片**：草稿按讲暂存 `note.learn.draft.<讲次>`（刷新不丢、记下后清除）；支持 `⌘/Ctrl+Enter` 提交（输入法组合中不触发）。
- **学习体检**：记录带时间戳（`{ answers, at }`，兼容旧纯数组）；结果页新增画像一句话、测于时间、推荐条目对应题号与题干、主按钮「先读 · 讲名」；再测一次保留旧结果直到答完；说明页补三问胶囊；答题/结果头入场动画。
- **地图**：主按钮按进度三分支（继续读 / 去练一练 / 从头再读）；体检面板有旧结果时显示「上次画像」摘要与「查看结果」；卡片「已读」空心金环点、「已练过」实心金点。
- **讲义**：九点进度条补完整 `aria-label`；最后一讲翻页显示「九讲读完了」；修正第三讲病句。
- **验证**：学习领域 4 文件 26 例 + router 7 例 + copy 12 例通过；e2e/learn.spec.ts 3 例通过；`pnpm verify` 全绿；浅/深/移动截图与 axe 复检通过。
