# M183-01 · 随机漫步去掉页头标签范围下拉

档位：M
成本自报：轮次 3 / 返工 0 / 模型 强
何时读我：改随机漫步候选池、页头布局或会话持久化时。上游：v3.0 §3.7、ADR-0027；依赖：无。

## 目标

随机漫步不再限定标签范围：页头去掉「限定标签」下拉，候选池恒为全部未删笔记，随缘与循迹都从整个库里翻旧卡；空态只保留「库里没有笔记」一种。旧会话里残留的 `scopeTag` 安全忽略，不影响续走。

## 非目标

不动每日回顾 / 认知地图的范围功能（`reviewPrefs.scopeTag` 与设置页保持不变）；不改漫步步法、线索算法、沿途一问与收步小结；不改协议 / 同步 / Worker；不新增依赖。

## 视觉目标

- 参考图：用户截图（截图里页头右侧「#破局/做到」下拉）；改动前后对照：去掉页头右侧下拉与空态第二分支，页头回到「眉题 + 标题 + 步法副题」单列。
- 版式草图：`.page-head` 只剩 `.page-head-main`；封面、舞台与页宽不变。

## 验收标准（可测，每条须能指向证据）

- [x] 随机漫步页头不再出现标签下拉，封面「可漫步 N 条」恒为全部未删笔记；循迹 / 随缘都不再受标签限制
- [x] 空态只剩一种：库里没有笔记 → `COPY.randomEmpty` + 单一「去写一条」按钮回时间线，不再有「看全部」与标签范围空态
- [x] 会话不再读写 `scopeTag`；旧会话 JSON（带 `scopeTag`）仍可解析并续走
- [x] 文案键清理：删除 `randomScopeLabel / randomAll / randomEmptyAll / walkEmptyScope`，`walkModeDriftDesc / walkDeadEndSingle` 不再提「范围」；`pnpm verify:ux` 全绿
- [x] 文档同步：v3.0 §3.7 去掉「范围可限定标签」、ADR-0027 追加修订、visual-system §5.13 不再写范围下拉
- [x] `pnpm verify` 全绿 + 受影响 E2E（walk / ux-empty-recovery）通过 + 桌面 / 移动截图与 `pnpm ui:audit` 摘要

## 验收证据

- 验收 1–2：`e2e/walk.spec.ts`「页头不再有标签范围下拉，候选池为全部未删笔记；刷新后按会话续走；随缘步法照常翻牌」（`.page-head-actions` 与 `select` 计数 0、「可漫步 3 条」）；`e2e/ux-empty-recovery.spec.ts`「随机漫步空态：库里没有笔记只给「去写一条」并回时间线」（空态按钮仅 1 枚）实跑通过。
- 验收 3：`apps/web/src/domain/walk/walkSession.test.ts`「缺省字段按默认补齐：mode 缺失按循迹、usedEdges 过滤非法边；旧会话的 scopeTag 被忽略不写回」（含 `'scopeTag' in parsed === false`）；`walksession` 相关 5 例全绿。
- 验收 4：`apps/web/src/design/copy.test.ts` 23 例全绿（键列表移除 `walkEmptyScope`）；`pnpm verify` 中 `verify:ux` 通过。
- 验收 5：`docs/spec/Note-产品与技术方案-v3.0.md` §3.7、`docs/adr/0027-walk-serendipity-and-guide-seam.md` 补充（2026-12-31，M183-01）、`docs/design/visual-system.md` §5.13 已同步；`pnpm verify:docs-facts` 通过。
- 验收 6：`pnpm verify` → `VERIFY_OK（共 23.7s）`；`pnpm exec playwright test --config e2e/playwright.config.ts e2e/walk.spec.ts e2e/ux-empty-recovery.spec.ts` → 7 passed；`pnpm ui:audit '#/random'` → 1440×900 通过、390×844 通过（提示：命中区 < 44px 3 个）；`prettier --check` 改动文件全部通过。

## 截图证据

- `pnpm screenshot random walk walk-summary`（.screenshots/latest）：
  - `random-desktop-light.png`（1440×900 浅）：页头只剩眉题「探索漫步」+ 标题，右侧无下拉；封面两枚步法卡与「可漫步 5 条」事实胶囊居中，随缘说明改为「从全部旧笔记里随机翻开一条」。
  - `random-desktop-dark.png` / `random-mobile-light.png`（390×844 浅）：窄屏纵向排布正常，无横向溢出，无下拉。
  - `walk-desktop-light.png`（1440×900 浅，漫步中）：页头为「随机漫步 / 第 2 步 · 循迹」，右上无范围下拉；线索条、候选 / 死路与足迹轨道布局不变。
  - 结论：去掉控件后页头对齐与留白正常，未出现空洞或挤压。

## 涉及文件（预期）

`apps/web/src/views/RandomView.tsx`、`apps/web/src/domain/walk/walkSession.ts` + 测试、`apps/web/src/design/copy.ts`、`walkCopy.ts`、`copy.test.ts`、`e2e/walk.spec.ts`、`e2e/ux-empty-recovery.spec.ts`、`docs/spec/Note-产品与技术方案-v3.0.md` §3.7、`docs/adr/0027-walk-serendipity-and-guide-seam.md`、`docs/design/visual-system.md`、`docs/tasks/README.md`、`CHANGELOG.md`。

## 规模 / 风险

约 12 文件、~90 行；风险极低：纯客户端视图与本地会话字段，旧会话值容错忽略；每日回顾的范围功能不受影响。

## 实际改动与偏差



- 去掉 `RandomView` 的 `scopeTag` 状态、页头 `SelectField`、`changeScope` 与范围空态分支，候选池改用 `activeNotes(notes)`；`walkSession` 不再读写 `scopeTag`；删除 `randomScopeLabel / randomAll / randomEmptyAll / walkEmptyScope`，改写 `walkModeDriftDesc / walkDeadEndSingle` 去掉「范围」措辞。
- E2E、规格 §3.7、ADR-0027（补充）、visual-system §5.13 同步；无偏差。
随机漫步去掉标签范围下拉与范围空态，候选池恒为全部未删笔记；会话不再读写 scopeTag，文案、E2E 与规格 / ADR / 视觉文档同步。
