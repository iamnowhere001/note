# M120-01 · note. 官网（Astro 静态站）

档位：L（> 12 文件、跨站点与部署、主观视觉验收；设计已定稿，用户已批准新增 Astro 构建依赖）
何时读我：实现、验收或维护 `apps/site` 官网时。上游：[官网设计方案 v1.1](../../archive/official-site.md)、[视觉系统](../../design/visual-system.md)、[UI 交付自检](../../design/ui-checklist.md)、[部署指南](../../deploy.md)。

## 目标
- 按 v1.1 方案上线「一张纸的五个时刻」官网：Hero → 立场条 → 五章回路 → 墨色「守」→ 写给谁 → 现在开始 → 更新 + FAQ → 页脚。
- 以独立 Astro 静态站点落地 `apps/site`，零运行时依赖，免费部署到 Cloudflare Pages。
- P0 真实演示素材、P1 页面与响应式、P2 交互动效 / 图片优化 / SEO / a11y / 质量门与生产上线一次完成。

## 非目标
- 不改 `apps/web`、Worker、D1、Tauri、协议与同步；不引入 React / SSR adapter / Tailwind / UI 库。
- 不做全站深色、统计、Cookie、在线注册、博客、英文版、独立 changelog。
- `LICENSE` 补齐前不写「开源」；不虚构评分、用户数、Star 数或下载量。

## 验收标准（可测）
- [x] P0：5 张页面视觉素材（4 张真实应用演示截图 + 1 张 OG）落在 `apps/site/src/assets/shots/` 或 `public/og.png`，无个人信息；`releases.json` 与链接清单来自真实 Release。
- [x] P1：`apps/site` 为 Astro `output: 'static'`；全部区块、锚点导航、移动抽屉与 7 条 FAQ 上线；1440×900 / 768×1024 / 390×844 无横向溢出。
- [x] P2：桌面 sticky 纸面按章节切换、移动端内联展示；无 JS / reduced motion 内容完整；「守」章路线图与 AI 边界清晰。
- [x] 工程：`site.test.ts` 与 `check-dist.mjs` 通过；`pnpm --filter @note/site build`、`pnpm check`、`pnpm verify` 全绿；零运行时依赖、唯一客户端脚本 `paper.ts`。
- [x] 体验：三档截图自评通过；axe 0 serious/critical；Lighthouse 性能 / 无障碍 / SEO ≥ 95；HTML+CSS+JS ≤ 120KB gzip、JS ≤ 25KB、首屏 AVIF ≤ 180KB。
- [x] 部署：Cloudflare Pages 生产地址可访问，回填 `SITE_URL` 后重建；无第三方脚本 / Cookie，CSP 无报错；任务卡与 CHANGELOG 收尾。

## 涉及文件（预期）
`apps/site/**`、`pnpm-workspace.yaml`、`pnpm-lock.yaml`、`docs/tasks/{README,M120-01-official-site.md}`、`docs/archive/official-site.md`、`CHANGELOG.md`。

## 拆解与依赖

| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | 任务卡 + workspace catalog + 站点骨架 | `docs/tasks/**`、`pnpm-workspace.yaml`、`apps/site/{package.json,astro.config.mjs,tsconfig.json}` | `pnpm install`、空壳 `astro build` | 无 |
| 2 | 生产素材与 Release 数据 | `shoot-shots.mjs`、`src/assets/shots/*`、`releases.json`、`sync-release.mjs` | 人工 Read 截图、JSON 断言 | 1 |
| 3 | 数据 / 令牌 / 布局 / 全部区块 | `src/data/site.ts`、`styles/*`、`components/*`、`pages/index.astro` | `astro check`、站点单测 | 1–2 |
| 4 | 渐进增强与质量门 | `scripts/paper.ts`、`check-dist.mjs`、`site.test.ts`、`public/_headers`、robots / sitemap / OG | `pnpm check`、`pnpm verify` | 3 |
| 5 | 截图自评、a11y、性能与修正 | 站点样式 / 组件、临时验证脚本 | 三档截图、axe、Lighthouse / 体积 | 4 |
| 6 | Pages 部署与收尾 | 云端项目、`releases.json` / `SITE_URL`、任务卡、CHANGELOG | 线上可达 + CSP、`close-card` | 5 |

## 规模 / 风险
约 30 文件 / 约 1800 行。风险：Astro 7 + Sharp 构建依赖与 Node 版本；sticky 纸面在无 JS / 低性能设备上的可读性；CSP 对 JSON-LD 内联脚本的限制；页面文案密度与移动端首屏高度需以截图校准；Cloudflare Pages 首次域名需回填 `SITE_URL` 后二次部署。

## 实际改动与偏差

- **P0 素材与数据**：`shoot-shots.mjs` 自启本机 Vite（127.0.0.1:5392，独立缓存），用固定 13 条演示笔记拍出首页 / 搜索 / 认知地图 / 知识库文档与 `public/og.png`；搜索截图画幅裁剪为 1400×1120 且脚本按弹层尺寸动态裁剪。`releases.json` 写入真实 v0.2.1（2026-12-26）资产；`sync-release.mjs` 实测通过，默认版本来源由过期的 `apps/web/package.json`（0.1.0）改为根 `package.json`（0.2.1），支持 `--tag`。
- **P1 站点**：新增独立 Astro 7.5.3 纯静态站 `apps/site`（零运行时依赖、无 adapter / 框架集成），全部文案收敛在 `src/data/site.ts`；`BaseLayout` 统一 SEO / OG / Twitter / canonical / JSON-LD；页脚、404、`robots.txt.ts` 与 `sitemap.xml.ts` 构建期端点；四份样式 `tokens/base/site/sections.css`；唯一客户端脚本 `src/scripts/paper.ts`。
- **P2 体验与质量门**：桌面 ≥1024 纸面 sticky 切换、移动/平板内联截图；原生 `<details>` 移动菜单（焦点圈、Esc、外点关闭）；「守」章路线图进入视口描金线；`reduced-motion` 静态化；`Shot.astro` 用 `<Picture>` 输出 AVIF/WebP 多尺寸与 `sizes`。`check-dist.mjs` 检查产物、锚点、外链属性、图片属性、唯一脚本、gzip 预算、首屏 AVIF 上限，并把 2 个内联脚本（JSON-LD + module）的 sha256 写入 `dist/_headers` CSP。
- **偏差 1（类型检查）**：`@astrojs/check` 不支持仓库共享 TS 7.1.2（要求 TS 6 或实验性 mapper）；不降级全仓 TS，移除该依赖及 catalog 条目（`pnpm install` 剪掉 70 包），`typecheck` 改为 `tsc --noEmit -p tsconfig.check.json`（覆盖 `.ts`），`.astro` 行由构建、`check-dist`、三档截图体检兜底。
- **偏差 2（守卫 / lint 忽略生成目录）**：`apps/site/.astro/` 为 `astro sync` 生成的类型缓存，已加入 `.gitignore`、`.oxlintrc.json` ignorePatterns，并在 `scripts/verify/guards.mjs` 的 `SKIP_DIRS` 增加 `.astro`（仅跳过生成目录，不放宽任何阈值；此改动按仓库要求需向用户报备）。
- **偏差 3（部署方式）**：Cloudflare Pages 项目 `note-site` 已创建，实际分配 `https://note-site-13x.pages.dev/`；当前通过 `wrangler pages deploy apps/site/dist --project-name note-site --branch main` 直传 42 文件，GitHub 自动构建 / PR 预览未接入，列为后续可选。首次部署数秒内边缘曾 522，随后恢复。
- **视觉修正**：桌面导航居中（`.nav-primary margin-inline:auto`）；≤1023 同时隐藏桌面导航与操作按钮，只留 logo + 菜单；390 Hero 标题压成两行；Start 区眉题 / 步骤 / 标签 / 校验 / 脚注改 `--ink-muted-strong` 达 AA；夜墨面板 caption 保持纸面墨 / muted 色；Start 左列 240/232px；正文加 `text-wrap: pretty`。
- **验收脚本增强**：`shoot-site.mjs` 新增 axe（WCAG 2.0/2.1 A+AA，含 404 与菜单展开态）、移动菜单键盘开合与焦点回退、无 JS 四纸面静态可见、`prefers-reduced-motion` 三档静态化检查；设计文档按实现回填为 v1.2。

## 验收证据

- **P0 素材**：`apps/site/src/assets/shots/{hero,search,map,doc}.png`（2080×1664 / 1400×1120 / 1560×1248 / 2440×1952）与 `public/og.png`（1200×630）均来自 `shoot-shots.mjs` 的 13 条固定演示笔记，已逐张 Read 目检无个人信息；构建输出 11 张图、最大 AVIF 27.9KB。
- **P0 Release**：`pnpm --filter @note/site release:sync` → `SYNCED releases.json 0.2.1 (2026-12-26) · 3 highlights`；v0.2.1 Release 页面 HTTP 200；下载与校验链接来自 GitHub Release API（302 跳转 `release-assets.githubusercontent.com`，本机网络无法直连该下载域，链接由 API 返回而未验证下载内容）。
- **P1 构建与测试**：`pnpm --filter @note/site build` → 2 pages + check-dist 通过（canonical 使用 `SITE_URL`）；`pnpm --filter @note/site test` → 15/15（含核心 6 色一致、无裸 hex、无 `!important`、五章结构、FAQ 7 条、webApp 仅出现一次、无「开源」、无运行时依赖、纯静态配置、唯一 `paper.ts`、CSP/缓存、JSON-LD price=0）；`node apps/site/scripts/shoot-site.mjs` 三档视口（1440×900 / 768×1024 / 390×844）截图完成并逐张目检 `.screenshots/site/*.png`，无横向溢出、无控制台错误。
- **P2 交互与回退**：`shoot-site.mjs` 体检通过 —— 桌面滚动至 `#chapter-look` 时 active 纸面为 `chapter-look`；移动端 Enter 打开菜单焦点进入、Esc 关闭焦点回 `summary`；无 JS 四张纸面全部静态可见且路线图未隐藏；`reduced-motion` 下 Hero 标题无动画、纸面瞬切、路线图完整；axe 在首页三档、菜单展开态与 404 页均 0 serious/critical。
- **P2 性能与体积**：本地构建 gzip HTML 8.8KB + CSS 6.3KB + JS 1.1KB = 16.1KB（预算 120KB）；JS 1.1KB（预算 25KB）；最大 AVIF 27.9KB（预算 180KB）。Lighthouse 本地预览 Performance/Accessibility/Best Practices/SEO = 100/100/100/100（LCP 1.0s、CLS 0、TBT 0ms）；线上 `https://note-site-13x.pages.dev/` 移动端 = 97/100/100/100（LCP 1.5s、CLS 0、TBT 40ms；bf-cache 因无头环境内存压力未计分）。
- **P2 线上部署**：Cloudflare Pages 项目 `note-site` 创建成功；`SITE_URL=https://note-site-13x.pages.dev` 重建后部署 42 文件；线上 GET 200，canonical 指向该域名，robots / sitemap 正常，未知路径返回 404；安全头与 `_headers` 生效（CSP、HSTS、nosniff、DENY、Permissions-Policy、Referrer-Policy）；`/_astro/*` 返回 `cache-control: public, max-age=31536000, immutable`；线上 HTML 内联脚本 sha256 与响应 CSP 的 2 个哈希逐一匹配；Playwright 线上加载 console errors 为空、请求仅同源、滚动纸面切换正常。
- **工程门**：`pnpm check` → 14 tasks successful + oxlint 0 warning / 0 error；`pnpm verify` → `VERIFY_OK`（guards / test:selfhost / test:release / test:verify / test:close-card / test:hooks / test:metrics / test:docs-facts / check / test:sync / test:contract / build / test:coverage / verify:budget 全绿）；`pnpm verify:full` → `VERIFY_FULL_OK`（185.6s；verify 8.3s + Playwright 244 例 239 passed / 5 skipped，2.9m）。
- **未做 / 后续**：`LICENSE` 尚未确定（页面按约束不写「开源」）；GitHub 自动构建与 PR 预览未接入；Flomo 导入等跳转文档链接按站点现状给出；`releases.json` 下载资产未在本机网络完成内容下载校验。