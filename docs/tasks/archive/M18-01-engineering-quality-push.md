# M18-01 · 工程质量与开发效率优化（首屏预算余量、按需加载、分层守卫与对比度）
何时读我：实现/评审本轮工程优化或调整首屏预算口径、Web 分层守卫、侧栏派生文字色时。上游：`docs/architecture/overview.md`、`docs/design/visual-system.md`、ADR-0017/ADR-0022；依赖：M16-01。

## 目标
在不改产品行为、协议与数据模型的前提下，让质量门重新有可用余量、降低首屏实际加载量并补齐工程护栏：非首页视图与登录 KDF 按需加载；首屏预算改按入口静态闭包计算（200KB/15KB 阈值不变）；修复侧栏弱文本对比度；清理 domain 跨层依赖并新增分层/孤儿文档/调试残留守卫。

## 非目标
不改 11 个不变量色值；不改运行时依赖与 `pnpm-lock.yaml`；不改协议/schema/同步状态机/数据模型；不删除或放宽既有测试与守卫阈值；不改既有视觉风格（仅提升低对比文字的派生色）。

## 验收标准（可测）
- [x] `apps/web/src/app/lazyViews.ts` 懒加载设置/统计/回顾/每周/随机/回收站/冲突/胶囊/那年今日/主题/历史弹窗；`App.tsx` 路由与设置/历史弹窗走 `React.lazy` + `Suspense`；`hash-wasm` 改为 `deriveAuthKey` 内动态导入。
- [x] `build.manifest` 生成清单；`scripts/verify/budget*.mjs` 按入口静态闭包统计首屏 JS/CSS，阈值维持 200KB/15KB，懒加载块单列参考；新增 `pnpm test:verify` 单测并接入 `pnpm verify`。
- [x] `styles/views.css` 仅由懒加载视图引入，`.seg/.seg-btn` 移入首屏 `overlays.css`；首屏 JS/CSS 较基线（204796B / 15271B）明显下降且均有余量。
- [x] 侧栏 `--panel` 上文字改用派生令牌 `--ink-muted-strong` 并去除压对比度的透明度；`tokens.test.ts` 增补 panel 对比度断言；`e2e/a11y.spec.ts` 全绿。
- [x] `domain` 不再 import `api/store/app`（`attachments` → `store/`、`snapshot` → `domain/transfer/`、`pushReviewStatus` → `app/`）；`verify:guards` 新增 `WEB_LAYER` / `ORPHAN_DOC` / `NO_CONSOLE` 且全绿。
- [x] 文档（overview/commands/visual-system/README/AGENTS）与 ADR-0022、任务卡索引、CHANGELOG 同步；`pnpm verify` 全绿。
- [ ] 完整 `pnpm test:e2e` 全绿（本卡相关 a11y / visual / critical-path / cross-browser 已通过；完整流水线受并发 M17-01 编辑器改动与共享 `test-results/` 目录影响，待合并后复跑）。

## 涉及文件（预期）
`apps/web/src/{App.tsx,app/,domain/,store/,hooks/,components/,styles/}`、`apps/web/vite.config.ts`、`scripts/verify/{guards.mjs,budget.mjs}`、`docs/**`、`apps/web/AGENTS.md`、`CHANGELOG.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：懒加载导致 E2E 时序或视觉快照基线漂移（以完整 E2E 与截图核对兜底）；预算口径调整需保持阈值不变并在 ADR 说明。

## 实际改动与偏差

完成：首屏预算改按 Vite manifest 入口静态闭包统计（JS 161.3/200.0KB、CSS 13.8/15.0KB，阈值未变；懒加载参考 JS 45.5KB）并新增 test:verify 单测；非首页视图 React.lazy + Suspense、hash-wasm 动态导入、views.css 按需加载；domain 跨层依赖归位（attachments→store、snapshot→domain/transfer、pushReviewStatus→app）并新增 WEB_LAYER/ORPHAN_DOC/NO_CONSOLE/NO_DEBUGGER 守卫；新增 --ink-muted-strong 派生文字色修复侧栏 panel 对比度（axe 0 违规）。；偏差：与并发会话 M17-01（编辑器改造）共享的 App.tsx/lazyViews/vite 配置已合流；完整 test:e2e 受并发编辑器改动影响未全绿，本卡相关 a11y/visual/critical-path/cross-browser 通过；工作区含并发改动未提交。；验证：pnpm verify 全绿（含 test:verify、build+cache 恢复后 verify:budget）。
