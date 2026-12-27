# M134-01 · 首启轻引导：直接聚焦输入框 + 一行轻提示

档位：M（新组件 / 本机偏好 / 首页视图 / E2E，约 7 文件）
何时读我：追溯首启引导为何不做 3 步向导、或改首启提示文案 / 记忆键前。上游：`docs/ROADMAP.md` S2 与 §7 待拍板①；用户 2026-12-27 拍板「直接聚焦输入框 + 轻提示」。

## 场景与目标
- 新用户第一次打开（本机无笔记）：输入台已自动聚焦（细指针设备），输入台下方只加一行可关闭提示：写后怎么发、以后去哪找；不弹层、不做多步向导、不阻塞输入。
- 状态只存本机 localStorage (`note.firstRun.hint.v1 = 'dismissed'`)，不写用户数据、不随同步离开本机；点「知道了」或写下第一条（含老用户 / 同步已有笔记）即永久收起。

## 改动范围
- 新增 `domain/prefs/firstRunHint.ts`（读 / 写本机标记，坏值与异常回退未关闭）+ 单测。
- 新增 `design/firstRunCopy.ts`（`FIRST_RUN_COPY`、`firstRunHintText(modifier)` 随平台 ⌘ / Ctrl）。
- 新增 `components/notes/FirstRunHint.tsx`（一行提示 + 「知道了」，关闭后焦点还给输入框）。
- `views/HomeView.tsx`：首页无筛选且无笔记时挂载；已有笔记时把本机标记记为已关闭。
- `styles/composer.css`：`.first-run-hint*`（rem + 既有令牌，无裸色值）。
- 新增 E2E `e2e/first-run-hint.spec.ts`；ROADMAP / 任务索引回填。

## 非目标
- 不做 3 步引导 / 欢迎弹层 / 引导进度；不碰移动端自动聚焦策略（触屏仍不抢焦点）；不改输入台本体。

## 验收标准（可测）
- [x] 全新设备：输入框自动聚焦，轻提示可见；点「知道了」后提示消失、焦点回输入框，本机记住并跨刷新不再出现。
- [x] 写下第一条后提示自动收起并记为已关闭；已有笔记的首页不显示提示。
- [x] 触屏视口不自动聚焦（不弹键盘），提示仍可见可关。
- [x] 本机标记异常不影响渲染；`pnpm verify` 全绿；E2E 3 例通过；截图自检桌面 / 移动。

## 实际改动与偏差


- 无预设文案改动为空态；提示与空态文案并存（空态继续说明「可以是什么」），提示只补「怎么发、以后去哪找」。
- 未做跨标签页监听：另一个标签页写了第一条后，本页刷新才收起（保持轻量）。

## 验收证据
- 单测：`apps/web/src/domain/prefs/firstRunHint.test.ts` 2 passed。
- E2E：`e2e/first-run-hint.spec.ts` 3 passed（新建上下文 / 写第一条 / 390×844 触屏）。
- 截图：`.screenshots/m134/first-run-desktop-light.png`、`first-run-mobile-light.png`（提示与输入台同宽、移动端两行换行、按钮不挤）。
- `pnpm verify` VERIFY_OK（含样式棘轮与文案边界）。
首启轻引导：直接聚焦输入框 + 输入台下方一行可关闭轻提示，本机记忆（不写用户数据），已有笔记即收起
