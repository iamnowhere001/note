# M6-02 · 移动端 PWA 与分享目标
何时读我：实现/评审此卡时。上游：ROADMAP M6-02、v3.0 §3.1/§3.2；依赖：M5-07。

## 目标
把 Web 端做成可安装到主屏的 PWA：manifest 与图标、Apple 移动端元信息、Service Worker 离线壳（构建生成预缓存清单与版本）；支持 GET share target 把分享的文本预填到输入台；补齐移动端安全区适配。

## 非目标
不做网页剪藏、不做 POST 分享接收、不改 Worker API、不新增运行时依赖、不引入 Workbox。

## 验收标准（可测）
- [ ] `pwa.test.ts`：manifest 字段/图标尺寸、`index.html` 引用、`sw.js` 离线壳与占位版本、share 文本解析
- [ ] 构建后 `dist/sw-assets.json` 列出全部静态资源且 `dist/sw.js` 版本已注入
- [ ] `_headers` 给 `sw.js` / `sw-assets.json` / `manifest.webmanifest` 设 no-cache
- [ ] 非 Tauri 生产态注册 Service Worker，桌面端不注册；分享参数打开后预填输入台并清理地址
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/web/public/manifest.webmanifest`、`apps/web/public/sw.js`、`apps/web/public/icons/*`、`apps/web/public/_headers`、`apps/web/index.html`、`apps/web/vite.config.ts`、`apps/web/src/app/pwa.ts`、`apps/web/src/main.tsx`、`apps/web/src/App.tsx`、`apps/web/src/components/Composer.tsx`、`apps/web/src/components/SettingsAppearance.tsx`、`apps/web/src/styles.css`、`apps/web/src/design/copy.ts`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：离线壳缓存清单需覆盖 `sqlite-wasm` 与动态块；SW 构建版本注入需确保每次发版更新缓存。

## 实际改动与偏差

完成：manifest/192·512 图标/Apple 元信息、手写 Service Worker 离线壳（构建注入版本与 sw-assets.json 预缓存清单）、GET share target 预填输入台、安装按钮与移动端安全区适配。\n构建：_headers 对 sw.js/sw-assets.json/manifest 设 no-cache；SW 仅生产态非 Tauri 注册。\n偏差：无新增依赖；deploy/ 静态产物将在收尾统一重生成。
