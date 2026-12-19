# Changelog

本文件遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)；版本号遵循 SemVer（`0.x` 阶段次版本表里程碑，`protocol` 整数独立递增）。

## [Unreleased]

### Added

- **M0-01 仓库骨架与共享契约**：pnpm + Turborepo monorepo（`packages/core`、`packages/db`、`packages/sync`、`apps/worker`、`apps/web`）；`@note/core` 协议 Zod schema、标签解析、文本归一化、时间、UUIDv7、三方合并、每日回顾选卡、CJK bigram 搜索索引与查询规划（300 组随机对拍）；服务端 D1 迁移 v1 与本地 SQLite 超集 schema。
- **M0-02 同步纵向切片**：Hono Worker `/api/v1/*`（初始化/登录/退出、me、push/pull、附件 R2、设备管理、逻辑备份分片、维护、协议头 426、CORS）；`@note/sync` 客户端状态机（push/pull、批量 3/50 自适应减半与恢复、显式 CAS 冲突副本、清理后迟到写 `gone` + 冲突副本、幂等 `duplicate`、invalid 屏蔽、每日维护节流）；Worker node:sqlite D1 适配器与双设备收敛集成测试。
- **M0-03 Web 本地优先界面**：暖金琥珀浅/深色 token 与对比度守卫；本地优先时间线、编辑/置顶/回收站、标签筛选、本地搜索（`#标签`、`#标签/*`、`has:image`、`is:pinned`、`after:/before:`）、每日回顾、随机漫步、热力图与月度统计、设置页（主题/服务器/Argon2id 登录/设备/导入导出）；localStorage `NoteStore` 适配器；文案唯一来源与快照守卫。
- **M0-04 Agent 基建**：根/包 `AGENTS.md`、`docs/README.md` 索引、ADR-0001–0006、体验不变量 E1–E10、M0 任务卡与模板、`pnpm verify` 聚合守卫（行数/any/skip/密钥/依赖方向/服务端派生数据/裸色值/首屏预算/UX）、质量度量日志、README/CONTRIBUTING/SECURITY/PR 与 Issue 模板。
- **M0-05 部署配置（进行中）**：`apps/worker/wrangler.toml` 模板（D1/R2/静态资源 SPA 回退）、`migrations/0001_init.sql`、wrangler 4.176.0 与 `dev`/`deploy`/`db:migrate:local` 脚本。

### Changed

- 服务端设置同步处理拆至 `apps/worker/src/setting.ts`；同步回执应用拆至 `packages/sync/src/apply.ts`；同步引擎测试按 push/pull 拆分以满足单文件 ≤ 400 行。
- Web `App.tsx` 拆出 `router.ts`、`useTheme.ts`、`useNoteActions.ts`、`settingsActions.ts`、`components/TopBar.tsx`。
- pnpm 12 构建脚本放行改用 `pnpm-workspace.yaml` 的 `allowBuilds`（esbuild、workerd）。

### Pending（不虚构为已完成）

- M0-05 真实 Cloudflare 免费账号部署与 `push(3)` / `pull(50)` / 登录 / 附件 PUT 的 CPU 与查询数实测，以及据此锁定批量上限。
- M0-06 sqlite-wasm + OPFS（sahpool）本地库、容量/扩容/配额不足/多标签接管实测、Rust LocalDb 契约骨架（当前环境无 cargo/rustc）。
- Playwright 端到端、视觉快照、axe 无障碍扫描、2 万张卡片搜索基准。
