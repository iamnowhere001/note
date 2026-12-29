# M122-01 · GitHub 项目主页 README 改版（对齐官网）

档位：M（README 重写 + 4 张 README 用 webp + 回归测试 + 任务卡 / 索引；约 330 行）
何时读我：维护 `README.md` 的 GitHub 主页版式、官网入口或首屏截图素材时。上游：[官网设计方案](../../archive/official-site.md)、[视觉系统](../../design/visual-system.md)。

## 目标
- 把 README 从「说明文档」改成 GitHub 项目主页：先讲清 note 是什么与「官网 / 在线体验 / 下载桌面端」三个入口，再用官网「一张纸的五个时刻」的真实截图展开记、找、看、写、守，最后才是部署、本地开发与文档。
- 官网 `https://note-site-13x.pages.dev/` 成为首屏第一入口；文案口径与官网一致（纸 · 墨 · 金；`LICENSE` 补齐前只写「源码公开」不写「开源」）。
- 保持发版脚本依赖的结构：首屏下载链接与 `### 下载安装（macOS / Windows · v…）` 紧凑段可被 `updateReadmeDownload` 重写，且 README 其余位置不写死版本号。

## 非目标
- 不改应用 / 官网 / Worker 代码与依赖，不改 `scripts/release-lib.mjs` 逻辑；不新增第三方徽章、统计或外部图片资源。
- 不替换官网素材源（`apps/site/src/assets/shots` 仍是唯一来源，README 只放导出的 webp 副本）。

## 验收标准（可测）
- [x] 首屏居中包含图标、一句话定位、官网 / 在线打开 note / 下载桌面端三个入口，且 `打开官网` 指向 `https://note-site-13x.pages.dev/`。
- [x] 「一张纸的五个时刻」使用 `docs/design/readme/{hero,search,map,doc}.webp` 4 张真实截图（1200×960，21–32KB），均有中文 alt 并链接到官网对应章节；「守」写清本机优先、BYOC 与 AI 边界。
- [x] `docs/design/readme/*.webp` 由 `apps/site/src/assets/shots/*.png` 等比导出（`cwebp -resize 1200 0 -q 82`）；`pnpm verify:guards` 通过（文档无断链 / 无孤儿）。
- [x] `scripts/release-lib.test.mjs` 新增「当前 README 的下载入口可被发版脚本重写且保留官网入口与正文」并通过 `pnpm test:release`。
- [x] 项目状态段更新为现状（官网已上线、v0.2.1 能力面），移除过期里程碑清单；许可改为「源码公开，`LICENSE` 待补」。
- [x] 用 GitHub Markdown API 渲染并截图自检：1440 宽浅色 / 深色与 390 宽无横向溢出、无破图；`pnpm verify` 全绿（VERIFY_OK）。

## 涉及文件（预期）
`README.md`、`docs/design/readme/*.webp`、`scripts/release-lib.test.mjs`、`docs/tasks/{README,M122-01-readme-github-homepage.md}`。

## 规模 / 风险
约 5 文件 / 约 330 行。风险：README 由发版脚本自动重写下载段，版式改动可能破坏正则；靠新增回归测试锁定；GitHub 会清洗 HTML，样式只用白名单内的 `align` / `width` / `sub` / `<strong>`。

## 实际改动与偏差



## 验收证据

- `pnpm verify:guards` → `GUARDS_OK`（1134 文件 / 338 文档，无断链、无孤儿文档）。
- `pnpm test:release` → 31/31，含「当前 README 的下载入口可被发版脚本重写且保留官网入口与正文」；`updateReadmeDownload(readme, '9.9.9')` 后不再残留 `v0.2.1` / `Note_0.2.1`。
- `pnpm verify` → `VERIFY_OK`（guards / test:selfhost / test:release / test:verify / test:close-card / test:hooks / test:metrics / check / test:sync / test:contract / build / test:coverage / verify:budget 全绿，7.3s）。
- GitHub Markdown API（gfm + context `iamnowhere001/note`）渲染后用本地 GitHub 样式预览截图：1440×1000 浅色与深色、390×844 移动三档；`scrollWidth === innerWidth`（1440 / 390 均无横向溢出）；6 张图全部加载（logo 88px、四张 webp 560px）；`<strong>http://localhost:5173</strong>` 不再显示字面星号。
- 偏差：`pnpm verify:docs-facts` 在 HEAD 基线即失败（`docs/ROADMAP.md` 写 ADR-0001–0058 实际 0059；活文档 6025 行 > 5600 行预算）；本次 README 改动不新增 `docs/` 活文档，不处理该既有欠账（工作区另有未提交的 ROADMAP 等改动，ADR 范围已修正、行数预算仍超限）。
README 重写为 GitHub 项目主页：居中品牌首屏 + 官网 / 在线体验 / 下载三入口；「一张纸的五个时刻」改用 4 张官网真实截图 webp（docs/design/readme）与「守」数据路线；项目状态与许可口径对齐官网。
保留发版脚本依赖的下载链接与紧凑下载段，新增 release-lib 回归测试锁定；项目状态段不再写死版本号。
已用 GitHub Markdown API + 本地 GitHub 样式在 1440（浅 / 深）与 390 视口截图自检，无横向溢出与破图；verify:docs-facts 既有活文档超限欠账记录在验收证据。
