# M123-01 · 空态出口与搜索零结果恢复：让「走不通」都有下一步

档位：M
何时读我：调整搜索浮层零结果、每日 / 每周回顾与随机漫步空态，或回看空态行动按钮时。上游：`docs/product/invariants.md`（E4 / E6）、`docs/design/ui-checklist.md`、`docs/design/recall-loop-review.md`。

## 目标

- 搜索零结果不再是裸文字：按当前查询给出「去掉筛选条件」「用「…」写一张」「清空搜索」三种出路（没筛选 / 没关键词时自动不出现）。
- 每日回顾、每周回顾（本周）、随机漫步的空态统一给下一步：没有笔记 → 「去写一条」回首页；被标签范围筛空 → 「看全部」清掉范围；只在等待旧笔记时不催。
- 触屏上搜索浮层关闭键不再显示无法按的「Esc」键帽；回看空态的行动按钮在触屏 ≥ 44px。

## 非目标

不改搜索算法、选卡 / 漫步算法与事件口径；不新增协议 / schema / 依赖；不改首屏预算；不做首启引导（ROADMAP 待拍板项）；改设置页偏好入口。

## 视觉目标（UI 卡必填）

- 参考图：现有 `pnpm screenshot map stats weekly review random search`（地图 / 统计已有的 `.paper-empty` + 主按钮；搜索已有的 `.search-hint` 留白）。
- 要点：① 空态文字下方居中一行动作，一屏只出现一个墨色 `.btn-primary`；② 搜索零结果 =.search-hint 同留白的标题 + 说明 + 动作行，长查询按钮省略号截断；③ 触屏上按钮 ≥ 44px、搜索关闭键改文字「关闭」。

## 验收标准（可测）

- [x] `searchRecovery` 纯函数单测覆盖：纯文字 / 文字+筛选 / 仅筛选 / 仅 `#标签` / 标签+文字 / 多空格与非法日期
- [x] 搜索零结果：含筛选 + 关键词 → 「去掉筛选条件」去掉语法只留关键词并重搜；含可写文字 → 「用「…」写一张」关闭浮层、回首页并把纯文字预填进输入台；仅筛选 → 只给「清空搜索」；纯文字 → 不给「去掉筛选条件」
- [x] 每日回顾空态：无笔记 → 「去写一条」回首页；标签范围筛空 → 「看全部笔记」清范围后立即出卡；仅有新笔记等待期 → 不出按钮
- [x] 每周回顾：本周空态 → 「去写一条」回首页，周导航仍禁用；过往空周保留上一个 / 下一个有记录周，不出现写入口
- [x] 随机漫步：无笔记 → 「去写一条」（同「返回时间线」）；标签范围空 → 「看全部」清范围并回到封面
- [x] 触屏 / 窄屏：搜索关闭键显示「关闭」且可点关；空态行动按钮 ≥ 44px；新增用例 axe 0 serious / critical
- [x] `pnpm check`、`pnpm verify:guards`、相关 E2E 通过（`pnpm verify` 见「实际改动与偏差」的既有失败说明）

## 涉及文件（预期）

`apps/web/src/domain/search/searchRecovery{,.test}.ts`、`components/shell/SearchOverlay.tsx`、`views/{ReviewView,WeeklyView,RandomView}.tsx`、`app/{App.tsx,AppViewport.tsx}`、`design/copy.ts`、`styles/{overlays,touch}.css`、`e2e/{weekly,ux-empty-recovery}.spec.ts`、`docs/tasks/{README.md,M123-01-*.md}`、`CHANGELOG.md`

## 规模 / 风险

约 13 文件 / 约 230 行（含测试与 E2E）。风险：低——只改空态渲染与一个搜索恢复纯函数；不改数据与算法。需同步更新 `e2e/weekly.spec.ts` 里「本周空态无动作」的旧断言（有意变更）。

## 实际改动与偏差



- 验收 7 条全部有证据；`pnpm verify` `VERIFY_OK`（guards / check / test:sync / test:contract / test:coverage / build / verify:budget），相关 E2E 48 passed（含 axe 与 visual 基线）。
- 偏差：`node scripts/verify/docs-facts.mjs` 直接跑报既有「活文档 6043 行 > 5600 行预算」（HEAD 基线即超限，非本卡引入；parallel `pnpm verify` 链未包含该脚本）；工作区另有并行会话的未提交文档 / 脚本改动，本卡提交不含它们。
- 顺手项（均因新用例暴露）：搜索输入补 `role="combobox"` 修正存量 `aria-allowed-attr`（critical）；桌面搜索关闭键去掉 `aria-label` 改用 `title` 修正 `label-content-name-mismatch`（serious）；`e2e/critical-path.spec.ts` 定位器随之 `textbox→combobox`。设计取舍逐条见 `docs/tasks/archive/ux-decisions-M123-01.md`。

## 验收证据

- 验收 1：`searchRecovery.test.ts` 7/7（纯文字 / 文字+筛选 / 仅筛选 / 仅标签 / 标签+文字 / 空白与非法日期 / 空串）。
- 验收 2–3、5–7：`e2e/ux-empty-recovery.spec.ts` 4 passed（搜索零结果放宽→输入变「卡片」重搜命中 1 条、写一张→浮层关且输入台含关键词不含 `has:image`、仅筛选→只剩清空搜索；回顾无笔记→去写一条、等待期无按钮、范围 `工作` 筛空→看全部笔记清范围出卡；漫步无笔记→去写一条、范围筛空→看全部回封面；触屏关闭键文本为「关闭」且零结果按钮 `boundingBox().height ≥ 44`）。
- 验收 4：`e2e/weekly.spec.ts` 2 passed（无笔记时 `.weekly-empty-actions` 唯一按钮「去写一条」点击回首页；过往空周无「去写一条」按钮，翻周与回本周照旧）。
- 验收 7：`pnpm check` 全绿；`pnpm verify:guards` `GUARDS_OK`（1138 文件 / 340 文档）；`pnpm verify` `VERIFY_OK`（10.8s）；`pnpm exec playwright test …` 10 个 spec（新用例 + a11y / critical-path / cohesion / weekly / walk / experience / home-polish / map / visual）48 passed。
- 域单测：`pnpm --filter @note/web exec vitest run src/design src/domain/search` 22 文件 / 113 tests passed。

## 截图证据

`.screenshots/m123/`（1440×900 浅/深 + 390×844 浅，自建探针截取，非 `pnpm screenshot` 场景）：
- `search-zero-desktop-light.png` / `-desktop-dark.png`：零结果 = 标题 + 说明 + 一行三动作；「用「卡片」写一张」为唯一墨色主按钮，其余线框 / 文字；深浅层次与留白同 `.search-hint`，无贴边溢出。
- `search-zero-mobile-light.png`：右上角显示「关闭」而非 Esc 键帽；两个主按钮同排、宽度足够、实测高度 ≥44px，「清空搜索」折到第二行居中，无横向溢出。
- `review-empty-desktop-light.png` / `-mobile-light.png`：空态纸页 + 一句话 + 唯一墨色主按钮「去写一条」居中，390 宽两行标题不溢出、按钮 44px。
- `review-scope-empty-desktop-light.png` / `-desktop-dark.png`：范围筛空时主按钮「看全部笔记」+ 次按钮「去写一条」，副标题仍标明 `#工作` 范围。
- `weekly-empty-desktop-light.png`：本周空态唯一主按钮「去写一条」，页头周导航仍禁用。
- `random-empty-desktop-light.png`、`random-scope-empty-desktop-light.png` / `-desktop-dark.png`：库空只给「去写一条」；范围筛空给「看全部」+「去写一条」。
- 结论：符合 `docs/design/ui-checklist.md` 10 条（单主行动、字阶 ≤ 3、间距同台阶、focus-visible 走 `.btn` 焦点环、空态一句说明 + 下一步、无裸控件、图标无滥用、圆角/描边同令牌、窄屏不溢出、不复读界面已有信息）。
搜索零结果按查询能力给去掉筛选 / 写一张 / 清空；回顾、本周周回顾、漫步空态按空因给去写一条或看全部；触屏关搜索显示「关闭」且空态按钮 ≥44px。顺手把搜索输入改为 combobox 并修桌面关闭键可访问名不一致。
