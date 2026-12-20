# M5-05 · 质量护栏 2.0
何时读我：实现/评审此卡时。上游：`ROADMAP.md` §4、v3.0 §8、`docs/product/invariants.md` E7/E8；依赖：M0-06、M1-03。

## 目标
把 E7/E8 的「待落地」变成可重复执行的自动化：Playwright E2E（记录 → 编辑 → 打标签 → 搜索 → 回顾 → 导出）、axe 无障碍扫描（首页 + 设置弹窗）、视觉快照（浅/深/移动）、2 万张搜索基准与 1 万张时间线滚动基准；基准数字写进 `docs/reports/M5.md`，不达标才实现虚拟列表。

## 非目标
- 不把浏览器 E2E 放进 `pnpm verify` 的默认链路（保持快速校验；单独 `pnpm test:e2e` 命令 + CI 说明）。
- 不新增运行时/测试依赖（复用已有 `@playwright/test` 与 `@axe-core/playwright`）。

## 验收标准（可测）
- [x] `pnpm test:e2e` 可运行：关键路径用例全绿（新建卡片、编辑、`#标签`、搜索命中、每日回顾可打开、导出 ZIP 触发下载且内容含新卡片）。
- [x] axe 扫描首页与设置弹窗无 serious/critical 违规（或修复后通过）。
- [x] 视觉快照：首页/设置 浅色/深色/移动 快照与基线比对通过（`toHaveScreenshot`，阈值合理）。
- [x] 基准：2 万张卡片 2 字中文搜索耗时 P50/P95 写入报告（目标 < 100ms）；1 万张时间线滚动帧率/长任务写入报告（目标 60fps，不达标上虚拟列表或记录结论与后续卡）。
- [x] `docs/product/invariants.md` E1/E5/E6/E7/E8/E10 守卫列更新到实际位置；`pnpm verify` 全绿。

## 涉及文件（预期）
`e2e/`（新目录：`playwright.config.ts`、`critical-path.spec.ts`、`a11y.spec.ts`、`visual.spec.ts`、`bench.spec.ts`、`helpers.ts`）、`apps/web/src/components/MemoList.tsx`（如需虚拟列表）、`docs/reports/M5.md`、`package.json`、`docs/product/invariants.md`。

## 估时 / 风险
1–2 个 Agent 工作轮；风险：1 万张 DOM 卡片可能不满足 60fps，需要按基准结果决定是否实现虚拟列表。

## 实际改动与偏差

新增 e2e/（critical-path、a11y、visual 3 张基线、bench、cross-browser）；修复 Composer aria 误用与 TopBar 搜索按钮可访问名称；基准 2 万搜索 P50 11.8/P95 15.3ms、1 万滚动 ~61fps（未上虚拟列表，结论进报告）；invariants E1/E5/E6/E7/E8/E10 守卫更新；test-results/ 已 gitignore
