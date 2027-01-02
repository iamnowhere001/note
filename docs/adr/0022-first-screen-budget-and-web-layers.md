# ADR-0022 · 首屏预算按 manifest 入口静态闭包计算；Web 分层守卫与按需加载

状态：采纳（2026-12-21，M18-01 工程质量优化）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

- 优化前 `pnpm verify:budget` 把 `apps/web/dist/assets/` 下全部 JS/CSS 文件求和：首屏 JS 204796B（200.0/200.0KB，余量仅 4B）、CSS 15271B（14.9/15.0KB，余量 89B）。任何小改动都会撞预算线，开发者被迫压缩文案或删类名。
- 该脚本注释写的是「前端首屏预算」，但口径把懒加载分块（`flomo`、`image-process`）、SQLite Worker 与按需样式都算作首屏，名实不符；ADR-0021 把 JS 懒加载分块挪出 `dist/assets/` 只是绕开统计，动态 CSS 分块仍留在 `dist/assets/`。
- 同时 `domain` 层出现 `api` / `store` / `app` 反向依赖（`attachments` 调 HTTP、`export` 依赖 `store/snapshot`、`reviewStatus` 调 Tauri），与 `docs/architecture/overview.md` §2 的分层约定不符，且没有守卫拦截。
- 侧栏 `--panel` 衬底上的次要文字沿用 `--ink-muted` 与 `opacity`，实际对比度 4.48/3.39/3.0，低于 WCAG AA 4.5；`tokens.test.ts` 只校验 `--bg`/`--surface`，`e2e/a11y.spec.ts` 因此失败。

## 决策

1. **首屏预算口径改为 manifest 入口静态闭包**：Vite 构建生成 `build.manifest = 'manifest.json'`；`scripts/verify/budget-lib.mjs` 从入口 `index.html` 递归收集 `file` + 静态 `imports` + `css` + 入口 `assets`（启动时加载的 SQLite Worker），得到真实首屏；其余动态分块单列 `LAZY（参考）`。阈值保持 JS ≤ 200KB、CSS ≤ 15KB 不变，`budget.mjs` 按新口径判红，并新增 `test:verify` 单测接入 `pnpm verify`。懒加载产物放 `dist/chunks/`（ADR-0021）继续保留，但口径不再依赖目录位置。
2. **按需加载与首屏样式拆分**：非首页视图（设置弹窗、统计、每周回顾、每日回顾、随机漫步、回收站、冲突处理台、胶囊、那年今日、主题、历史版本弹窗）由 `app/lazyViews.ts` 通过 `React.lazy` 加载，`App.tsx` 以 `Suspense` 承接路由与弹窗（首页时间线/输入台/搜索保持静态）；`hash-wasm` 改为 `deriveAuthKey` 内动态导入（仅登录/改密需要）；`styles/views.css` 从 `styles.css` 移出、仅由四个用到它的懒加载视图引入，`.seg/.seg-btn` 移入首屏 `overlays.css`（搜索弹层立即需要）。
3. **Web 分层守卫与依赖归位**：`attachments.ts` 从 `domain/transfer/` 迁至 `store/`；`snapshot.ts` 迁至 `domain/transfer/`；桌面托盘桥 `pushReviewStatus` 迁至 `app/reviewStatusBridge.ts`。`guards.mjs` 新增 `WEB_LAYER`（design/domain/api/store/hooks 的允许依赖与包白名单，平台桥 `app/tauri.ts` 仅 api/store 可用）、`ORPHAN_DOC`（docs 下活文档必须从 `docs/README.md` 可达，`archive/` 豁免）、`NO_CONSOLE` / `NO_DEBUGGER`（应用/包生产代码）。
4. **侧栏对比度**：不改 11 个不变量色值；新增派生文字色 `--ink-muted-strong`（浅 `#655d53` / 深 `#b4ab9c`，与 `tokens.css` 同步进 `tokens.ts`），用于 `--panel` 上一次要文字并移除压对比度的 `opacity`；`tokens.test.ts` 增补 `--ink-muted-strong` 在 `--panel` 上的 ≥4.5 断言。

## 备选与否决理由

- 放宽 200KB/15KB 阈值：红线，否决。
- 把全部懒加载产物移到 `dist/assets` 之外而不改预算脚本：JS 绕过但动态 CSS 仍被计入，且口径仍与「首屏」无关；改为 manifest 静态闭包后目录布局只是实现细节。
- 把 `domain` 改为允许依赖 `api/store/app`：会让纯逻辑层继续吸收网络/存储副作用，否决；改为迁移三个模块。
- 调整 `--panel` 衬底颜色以提升 `--ink-muted` 对比度：会影响侧栏/分段控件/预览块的整体纸色与既有视觉基线；改用派生文字色只影响低对比文本，改动面更小。

## 兼容性与后果

- 首屏实测（2026-12-21 构建）：JS **161.3 / 200.0 KB**、CSS **13.8 / 15.0 KB**；懒加载参考 JS 45.5KB（14 块）、CSS 1.8KB（1 块）。
- 懒加载视图第一次进入多一次分块请求（PWA 预缓存已覆盖 `dist/chunks/` 与动态 CSS）；路由/弹窗行为、协议、SQLite schema、同步状态机零改动。
- 侧栏文字对比度修复后 `e2e/a11y.spec.ts` 首页与设置弹窗 0 serious/critical；视觉快照如因文字颜色微调刷新，属于预期。
- 新增守卫会拦住后续跨层导入、孤儿文档与调试残留；`pnpm verify` 并行表新增 `test:verify`（预算纯函数单测）。
