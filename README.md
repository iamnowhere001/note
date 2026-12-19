# note

本地优先、单账号、BYOC 的卡片笔记：数据先写在本机，离线也能完整记录、搜索与回顾；需要多设备时，部署到**你自己的 Cloudflare 免费账号**（Worker + D1 + R2，不需要 Workers Paid）。

- 暖金琥珀配色的极简时间线：写下 → `⌘Enter` 记下，其余交给时间。
- 搜索、标签、每日回顾、随机漫步、热力图统计全部在本地完成；服务端不保存任何派生数据。
- 多设备同步：显式 CAS + 冲突副本，任何编辑都不会被静默覆盖。
- 导出 / 导入 JSON，数据永远属于你。

> 当前进度：**M0 垂直切片**（核心纯函数、D1/R2 Worker、客户端同步引擎、Web 客户端、本地优先体验与守卫已可跑通）。桌面端（Tauri）、sqlite-wasm OPFS 本地库与真实免费层 CPU 实测见 [`docs/tasks/`](docs/tasks/README.md)。

## 快速开始（本地）

要求：Node ≥ 24、pnpm 12。

```bash
pnpm install
pnpm verify          # 守卫 + 全部类型检查/测试 + 构建 + UX + 预算
pnpm dev:web         # Web 客户端（Vite 代理 /api → 127.0.0.1:8787）
```

不连接服务器也能使用：Web 端 M0 以浏览器本地存储持久化（M1 换 sqlite-wasm + OPFS），顶栏显示「仅本机」。

## 部署到你自己的 Cloudflare 免费账号

```bash
cd apps/worker
pnpm exec wrangler login
pnpm exec wrangler d1 create note-db        # 把返回的 database_id 填进 wrangler.toml
pnpm exec wrangler r2 bucket create note-files
pnpm exec wrangler d1 migrations apply note-db --remote
pnpm exec wrangler secret put SETUP_TOKEN   # 首次初始化令牌，自己生成一串随机值
pnpm --filter @note/web build               # 生成 ../web/dist 静态资源
pnpm exec wrangler deploy
```

部署后打开 Worker 域名，在「设置 → 同步与设备」填入 Worker 地址与 `SETUP_TOKEN` 完成初始化；密码只在本机用 Argon2id 派生密钥，服务器只保存派生值的哈希。多台设备登录同一账号即可同步（默认 push ≤3 / pull ≤50 条，失败自动减半退避）。

## 常见命令

| 命令 | 说明 |
|---|---|
| `pnpm check` | 全部包 typecheck + 单测（只显失败） |
| `pnpm test:sync` | Worker 集成同步收敛用例（状态机单测在 `check` 中） |
| `pnpm test:worker` | Worker 鉴权/CAS/幂等/协议/附件/备份/维护 |
| `pnpm verify:ux` | 色板对比度 + 文案快照（已并入 `check`，独立复跑用） |
| `pnpm close-card <卡ID>` | 任务卡收尾：尾注 + 索引状态 + CHANGELOG Unreleased |
| `pnpm screenshot [场景…]` | headless Chromium 截图核对（home/menu/search/settings/stats） |
| `pnpm verify:budget` | 首屏 JS/CSS gzip 预算（先 `pnpm build`） |
| `pnpm verify` | 提交前唯一完成标准 |
| `pnpm dev:worker` | 本地 `wrangler dev`（D1/R2 用 `--local` 模拟） |

## 文档

- 产品与技术方案：[`Note-产品与技术方案-v3.0.md`](Note-产品与技术方案-v3.0.md)（查章节先看 [`docs/spec-index.md`](docs/spec-index.md)）
- 文档索引（任务卡、ADR、体验不变量、度量）：[`docs/README.md`](docs/README.md)
- 贡献指南：[`CONTRIBUTING.md`](CONTRIBUTING.md) · 安全策略：[`SECURITY.md`](SECURITY.md) · 变更日志：[`CHANGELOG.md`](CHANGELOG.md)
- Agent 协作约定：[`AGENTS.md`](AGENTS.md)（写给编码 Agent，也适合人类快速理解仓库约束）

## 许可

开源（许可证待在首个公开版本前确定并补充 `LICENSE` 文件；在此之前请勿直接再分发）。
