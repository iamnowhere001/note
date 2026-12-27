# M125-01 · 搜索「最近搜索」支持单条移除

档位：M
何时读我：调整搜索浮层「最近搜索」区、搜索偏好（`note.search.prefs`）或搜索相关 E2E 时。上游：`docs/ROADMAP.md` §3 S3 / §4（W1 首批卡）；`docs/product/invariants.md`（E6 / E7）。

## 目标
- 最近搜索的每个词条都能单独移除，不再只能「清除记录」整批删光；移除后立即写回本机偏好，其它词条顺序不变。
- 词条本身仍一键回填搜索框；移除按钮有明确的可访问名（含词条原文）、键盘可达、触屏命中区 ≥ 44px，深浅主题与窄屏都不溢出。

## 非目标
- 不改搜索算法、偏好存储结构 / key / 最近搜索上限（8 条）与去重规则；不改保存搜索（主题）的增删改。
- 不新增「撤销移除」提示或 Toast（E9）；不新增运行时依赖。

## 视觉目标（UI 卡必填）
- 参考图：现有搜索浮层 `.screenshots/audit-1227/search-desktop-light.png`（留白、纸面与 chip 气质）；要点：① 每个词条是「胶囊词条 + 紧邻小 ×」的组合，仍与现在一样整行 flex-wrap 排列；② × 常态用次要色，悬停 / 聚焦提亮到主墨色并有与 `.btn` 一致的焦点环；③ 390 宽不横向溢出，触屏 × 命中区 ≥ 44px 但不把 1.375rem 的行高撑开。

## 验收标准（可测）
- [x] `removeRecentSearch` 纯函数单测：移除指定词条保留其余顺序；词条不存在 / 空白返回原引用；移除最后一条得到空数组；与 `withRecentSearch` 组合后再次搜索该词会正常重新记入。
- [x] 搜索浮层：每条最近搜索旁有独立移除按钮（可访问名 `移除最近搜索「…」`）；点击只移除该条并写入 `note.search.prefs`，其它词条保留；「清除记录」整批清除与词条回填搜索框行为不变。
- [x] 键盘与无障碍：Tab 可聚焦到移除按钮，Enter / Space 生效；axe 0 serious / critical；移除按钮有 `title` 与 `aria-label`。
- [x] 触屏 / 窄屏（390×844）：移除按钮命中区 ≥ 44px，浮层无横向溢出；浅 / 深主题视觉一致。
- [x] `pnpm check`、`pnpm verify` 通过；新增 E2E 用例通过。

## 涉及文件（预期）
`apps/web/src/domain/search/searchPrefs{,.test}.ts`、`apps/web/src/components/shell/SearchOverlay.tsx`、`apps/web/src/design/copy.ts`、`apps/web/src/styles/{overlays,touch}.css`、`e2e/ux-search-recent.spec.ts`、`docs/tasks/{README.md,M125-01-search-recent-remove.md}`、`CHANGELOG.md`

## 规模 / 风险
约 9 文件 / 约 110 行（含测试与 E2E）。风险：低——只动搜索偏好纯函数与最近搜索区渲染；样式只用令牌与 rem，避免零散 px 棘轮。

## 实际改动与偏差



- 实现：`removeRecentSearch` 纯函数 + `SearchRecentList` 组件（最近搜索区从 `SearchOverlay` 拆出，避免超行数基线，`SearchOverlay` 净减行）；文案函数 `searchRecentRemove(query)`；样式只用令牌 / rem。
- 偏差 1：全局 `:focus-visible { outline: none !important }` 会吃掉 outline 焦点环，新按钮焦点态改用 `box-shadow: 0 0 0 0.125rem var(--accent)`（2px 豁免内，截图已验证可见）。
- 偏差 2：触屏 44px 覆盖写在 `touch.css` 并用 `.search-recent-list` 前缀压过 `overlays.css` 的默认尺寸（避免在 `overlays.css` 新增 `@media` 触发 px 棘轮）。
- 未跑全量 `verify:full`，改为相关 E2E 4 个 spec（含新增）全绿 + `pnpm verify` 全绿。

## 验收证据

- 验收 1：`searchPrefs.test.ts` 新增「最近搜索可单条移除…」用例；`pnpm --filter @note/web exec vitest run src/domain/search src/design` → 22 files / 114 tests passed。
- 验收 2：`e2e/ux-search-recent.spec.ts`「每条可单独移除，其它词条保留；键盘可达；词条仍可回填；整批清除保留」通过：初始三条 → 鼠标移除「东湖」→ 键盘聚焦移除「卡片」→ 词条回填 `睡眠` → 重载后「清除记录」清空，并断言 localStorage `recent` 逐步为 `['卡片','睡眠']` → `['睡眠']` → `[]`。
- 验收 3：同一用例中 `AxeBuilder` serious / critical 违规为空；移除键 `aria-label` / `title` 为 `移除最近搜索「词条」`；键盘 Enter 触发生效；真实 Tab 聚焦截图见 `recent-keyboard-focus-desktop-light.png`（金色 2px 焦点环）。
- 验收 4：触屏用例（390×844，hasTouch + isMobile）断言移除键 `boundingBox` 宽高 ≥ 44px、`dialog.scrollWidth - clientWidth ≤ 0`、tap 后只剩 `['卡片','睡眠']`；截图 `recent-desktop-light.png` / `recent-desktop-dark.png` / `recent-mobile-light.png` 目检一致。
- 验收 5：`pnpm check` 14 tasks successful + oxlint 0 error；`pnpm verify` `VERIFY_OK（共 11.3s）`；相关 E2E（`ux-search-recent` + `ux-empty-recovery` + `critical-path` + `cohesion`）16 passed。

## 截图证据

- `.screenshots/m125/recent-desktop-light.png`、`recent-desktop-dark.png`、`recent-mobile-light.png`、`recent-hover-desktop-light.png`、`recent-keyboard-focus-desktop-light.png`、`recent-keyboard-focus-desktop-dark.png`。
搜索最近搜索支持单条移除（纯函数 + SearchRecentList 组件 + 键盘/触屏可达），附单测与 E2E 证据。
