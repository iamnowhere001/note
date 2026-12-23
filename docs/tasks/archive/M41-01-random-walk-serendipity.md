# M41-01 · 随机漫步升级：循迹 / 随缘双步法、可解释线索与大模型向导接缝

何时读我：改随机漫步（`#/random`）、漫步线索/相关度、沿途一问或大模型向导接缝时。上游：v3.0 §3.7、ADR-0027、`docs/design/visual-system.md` §5.13、体验不变量 E3/E4/E5/E8/E9；依赖：M3-01、M7-01、M32-01。

## 目标

把「随机漫步」从「单张随机卡片」升级为一程可循迹、可回溯、可收步的旧地重游：保留 `随缘`（匀速随机、最近 20 条不重复），新增 `循迹`（沿本机特征向量 + 标签的内容线索，从当前卡片走向相关的旧卡片，每一步说明「为什么走到这里」并给出可点选的候选线索）；整程提供足迹轨道、退回/回看、收步小结与刷新后续走；为后续接入大模型预留「沿途一问」向导接口（本版本只做本机确定性提示，不发起任何网络请求）。

## 非目标

不改协议、schema、同步与 Worker；不新增运行时依赖；不调用任何大模型/云端接口；不改 `pickRandom` / `filterReviewScope` 语义；不改每日回顾/每周回顾/统计/学习模块行为；不做云端同步的漫步记录。

## 验收标准（可测）

- [x] `walk.test.ts`：`sharedClues` 抽共享标签与最长共享短语（过滤虚词/纯数字、去重、按长度与频次排序、上限 3）；`walkPercent` 为 0–100 整数且非法值按 0；`rankWalkCandidates` 复用 core 向量与 `RELATED_MIN_SCORE`，排除自己/回收站/已走过/已用边，候选带相关度与线索；`summarizeWalk` 汇总步数/最早天数/标签计数与总数；`pruneTrail` 缺卡或断链时截断为合法前缀。
- [x] `walkSession.test.ts`：模式默认「循迹」，读写/坏值回落；会话（模式/范围/足迹/已用边）写入 `sessionStorage` 键 `note.walk.session`，损坏数据安全回落；最近 20 条仍写 `note.random.recent`。
- [x] `guide.test.ts`：`localGuideLines` 确定性（同输入同输出）、按共享线索/共享标签/问句/旧卡片/短卡片/数字给不同提示且上限 4 条；`guideCacheKey` 随正文变化；`readLlmGuide` 只认合法条目；`buildGuidePrompt` 含卡片正文与约束。
- [x] 封面：`循迹 / 随缘` 步法卡片（`role="radiogroup"`）、范围事实（可漫步张数 + 最早一张天数）、「开始漫步」「回到时间线」；空范围给出对应空态。
- [x] 漫步中：页头标题仍为「随机漫步 · 全部 / #标签」；步法分段切换、第 N 步、收步、线索条（起点/随缘/循迹 + 共享标签/线索词 + 相关度百分比 + 细条）、`MemoCard` 舞台、沿途一问（本机提示徽标 + 换一句）、循迹候选（至多 3 条，显示摘录/日期/线索/相关度，点击直达）、无候选时死路提示（随缘再走一条 / 退回上一步）、足迹轨道（桌面左侧竖轨、移动端横向条，点按回看并截断后续）。
- [x] 键盘 `→` 下一条、`←` 退回上一步（弹窗打开/输入中/小结页不抢键）；切换步法与退回后不再走同一条边；刷新或从标签页返回时按会话续走（失效卡片自动截断）。
- [x] 收步小结：步数、最远天数、途经标签（可点进标签页）、走过卡片列表（点按从该步继续）、再走一程 / 回到时间线。
- [x] 文案全部来自 `walkCopy.ts`（并入 `COPY`），`copy.test.ts` 覆盖模板；设置 › 本地智能新增「漫步向导（沿途一问）」开关（`note.smart.walkGuide`，默认开），关闭后不显示沿途一问；颜色只走令牌。
- [x] `e2e/walk.spec.ts`：封面→循迹走两步→候选直达→回退→收步小结→再走一程；刷新续走；axe 无 serious/critical。
- [x] `pnpm verify` 全绿；首屏预算内（漫步视图与 `styles/walk.css` 懒加载）；1440×900 浅/深与 390×844 截图目检通过。

## 涉及文件（预期）

`apps/web/src/domain/walk/{walk,walkSession,guide}.ts` + 单测、`apps/web/src/design/walkCopy.ts`、`copy.ts`、`copy.test.ts`、`domain/prefs/smartPrefs.ts`（+测试）、`components/SettingsSmart.tsx`、`components/walk/Walk{Trail,Cover,Stage,Summary}.tsx`、`views/RandomView.tsx`、`components/Icon.tsx`、`styles/walk.css`、`styles/views.css`（移出旧 `.random-hero*`）、`e2e/walk.spec.ts`、`scripts/screenshot.mjs`、`docs/adr/0027-*.md`、`docs/design/visual-system.md`、`docs/architecture/overview.md`、`docs/spec/Note-产品与技术方案-v3.0.md`（§1.1/§3.7 原位改写）、`docs/README.md`、`docs/tasks/README.md`、本卡、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：`copy.ts` 已在 600 行红线（新文案独立 `walkCopy.ts` 且并入时保持净增 0 行）；线索词抽取的中文虚词误报（用停用短语表 + 只保留 ≥2 字短语 + 上限 3 条兜底）；移动端 390px 足迹条与候选行溢出；`MemoCard` 在舞台内编辑/菜单与键盘监听的互不干扰。

## 实际改动与偏差

随机漫步升级为循迹/随缘双步法：domain/walk（线索、候选相关度、足迹/边去重、会话持久化、本机沿途一问与可选大模型批注接缝）、walkCopy 文案、设置「漫步向导」开关、WalkCover/Trail/Stage/Summary 与懒加载 walk.css；e2e/walk.spec.ts 3 例通过、axe 无 serious/critical；pnpm verify 全绿（首屏 JS 183.3KB / CSS 14.7KB）。
