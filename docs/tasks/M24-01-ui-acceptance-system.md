# M24-01 · Agent 自动化 UI 验收系统（统一入口 / 报告 / 布局性能稳定性）

> 状态（2026-12-23）：**搁置，未开工**。本卡引用的 `docs/testing/ui-acceptance.md`、`e2e/playwright.acceptance.config.ts`、`scripts/acceptance/*` 均不存在；验收清单 10 项全部未勾。UI 验收统一入口改由 `docs/architecture/agent-governance-review.md` 的 T1-1（`verify:full` + CI 跑 E2E）重立；重新开工前先更新本卡目标与涉及文件。

何时读我：搁置卡，重新立项 UI 验收体系时再读（见卡顶状态说明）。

## 目标
在现有 Playwright + Vitest 基础上建立可重复、可机读的 UI 验收闭环：统一入口 `./scripts/check.sh` / `pnpm accept`；区分测试失败与测试环境错误；保留失败日志、截图、差异图与 trace；输出 JSON + HTML 报告；支持 `--affected` 只跑受影响套件；补齐布局、性能、稳定性与结构化证据；写清 Agent 工作规范。

## 非目标
不新增运行时依赖；不改业务协议/数据模型；不把 E2E 并入快速 `pnpm verify` 主链路；不扩大桌面原生壳（Tauri 窗口/菜单/托盘）自动化范围；不擅自更新视觉基线。

## 验收标准（可测）
- [ ] `scripts/acceptance/*` 纯函数模块 + `node --test` 单测（套件选择/受影响映射、环境错误分类、报告解析、HTML 转义与渲染）
- [ ] `scripts/acceptance/check.mjs` 统一入口：预检环境 → 选套件 → 跑 Playwright → 写 `report.json` / `report.html` / 日志 / 产物；退出码 0 通过、1 测试失败、2 环境/用法错误
- [ ] `scripts/check.sh` 包装入口可执行；`package.json` 增加 `accept` / `accept:affected` / `test:accept`
- [ ] `e2e/playwright.acceptance.config.ts`：独立端口、JSON reporter、失败重试与首次重试 trace、失败截图
- [ ] 新增 `e2e/acceptance/layout.spec.ts`：多视口无横向溢出/交互元素不裁切/长内容卡片/弹窗与搜索浮层
- [ ] 新增 `e2e/acceptance/performance.spec.ts`：写入出现、搜索、视图/设置打开延迟与 DOM/启动预算（带指标注解）
- [ ] 新增 `e2e/acceptance/stability.spec.ts`：主流程无页面/控制台异常、空输入边界、离线写入与刷新持久化、未知路由回退
- [ ] 视觉基线保护：`--update-snapshots` 必须同时显式 `--approve-baseline`
- [ ] 文档：`docs/testing/ui-acceptance.md` + 索引/命令表/架构总览/AGENTS.md 规则更新；`pnpm verify` 全绿
- [ ] 实跑验证：全量验收、`--affected`、失败分类与报告产物、`pnpm verify`

## 实际改动与偏差

（完成后追加）
