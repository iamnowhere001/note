# M147-01 · 安全响应头 / CSP 与全局渲染错误兜底

档位：M（Worker 装配 + Web 启动入口 / 静态资源头 + 兜底 UI；不做鉴权或协议变更）
何时读我：改 Worker 响应头中间件、Web `_headers` / `index.html` 启动脚本或应用根挂载前。上游：体检 P1 安全头与 ErrorBoundary 缺口。

## 目标
- Worker 直出的 `/api/*`、`/setup`、`/pair`、`/` 重定向统一带 `nosniff`、`Referrer-Policy`、`X-Frame-Options: DENY`、`Permissions-Policy`，页面自有 CSP / referrer 不被覆盖。
- Web 静态资源 `_headers` 增加全站安全头与 CSP；把 `index.html` 的主题内联脚本外移到 `/theme-init.js`，使 `script-src 'self' 'wasm-unsafe-eval'` 不含 `'unsafe-inline'`。
- 应用根挂载套上 `ErrorBoundary`：渲染抛错时显示说明与「刷新页面」按钮（文案来自 `copy.ts`），不再整页白屏。

## 非目标
不改业务协议、鉴权、同步与备份；不引入运行时依赖或测试库；Tauri 壳 CSP 不在本次范围（由壳自身配置）。

## 验收标准（可测）
- [x] `security-headers.test.ts`：Worker `/api/v1/health`、`/`、`/setup`、`/pair` 带基础安全头且保留各自 CSP；`public/_headers` 含 CSP（`script-src` 无 `unsafe-inline`）、`frame-ancestors 'none'`、HSTS、nosniff、X-Frame-Options；`index.html` 无内联脚本并外链 `/theme-init.js`。
- [x] `ErrorBoundary.test.ts`：正常时原样渲染子节点；出错态输出 `role="alert"`、说明与「刷新页面」按钮，不渲染子节点。
- [x] `e2e/error-boundary.spec.ts`：注入渲染异常后页面显示兜底说明与刷新按钮而非白屏。
- [x] 首屏 JS 仍在 240 KB 预算内；`pnpm check`、`pnpm verify` 全绿。

## 实际改动与偏差


- CSP `connect-src` 允许 `https: http: ws: wss:`、`img-src` / `media-src` 允许 `https: http:`，因为 AI 模型地址与局域网 Ollama 由用户自填，收紧到仅同源会破坏现有能力；`script-src` 保持无 `unsafe-inline`（WebAssembly 用 `wasm-unsafe-eval`，sqlite-wasm 需要）。
- `style-src` 保留 `'unsafe-inline'`：React 行内样式与启动占位关键样式仍依赖。
- 兜底 UI 复用既有 `.empty-state` / `.btn-primary` 样式，未新增 CSS 与散落像素；实际错误由 E2E 注入 `matchMedia` 异常触发。
- 静态资源的 `_headers` 由 Cloudflare Assets 应用，本地 `vite preview` 不模拟；以文件断言单测 + Worker 响应头单测覆盖。

## 验收证据
- 单测：`apps/worker/src/security-headers.test.ts` 2 passed；`apps/web/src/app/ErrorBoundary.test.ts` 2 passed。
- E2E：`e2e/error-boundary.spec.ts` 1 passed（注入渲染异常 → 兜底说明与刷新按钮可见）。
- 质量门：`pnpm check` 绿；`pnpm verify` VERIFY_OK（含首屏预算 238.2 KB / 240 KB）。
Worker 响应头补齐 nosniff / Referrer-Policy / X-Frame-Options / Permissions-Policy，Web _headers 加 CSP 并外移主题启动脚本，应用根挂 ErrorBoundary 兜底
