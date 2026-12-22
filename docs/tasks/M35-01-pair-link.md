# M35-01 · 一次性配对链接

何时读我：改 `/api/v1/pair/*`、`/pair` 页或设置页「添加设备 / 粘贴配对链接」时。上游：`docs/design/sync-friendliness-plan.md` §4.3、§5.2；依赖：M34-01（Web UI）。

## 目标
已连接设备生成一条一次性配对链接（默认 10 分钟有效、只存哈希、使用后即失效），新设备打开 `/pair` 或在设置页粘贴链接即可直接换取会话，无需手填服务器地址和密码。

## 非目标
不做多用户/共享空间；不做长期有效的邀请码；链接不放 query string。

## 验收标准（可测）
- [x] `POST /api/v1/pair/start`（需鉴权）：每设备 60 秒最多 1 次（429 + retryAfter），自动作废旧链接，返回 `{ok,token,link:<origin>/pair#<token>,expiresAt}`，D1 仅存 SHA-256；TTL 默认 10 分钟（5–60 分钟可配）
- [x] `POST /api/v1/pair/claim`：免登录，IP 20 次/分钟限流；原子消费（未用且未过期）→ upsert 设备 + 建会话（Web Cookie / 桌面 token）；失效统一文案
- [x] `/pair` Worker 页面（`run_worker_first` 含 `/pair`）从 `location.hash` 读 token 并跳 `/app`；旧链接被重新生成/已用/过期均失效
- [x] Web `parsePairLink`（完整链接/仅令牌）与 `pairLink.test.ts`；设置页「添加设备」显示链接、复制与剩余有效期；粘贴后调用 `cb.pairClaim` 切库并刷新会话
- [x] Worker `pair.test.ts` 覆盖生成/落地页/认领/Cookie/过期作废/限流/设备撤销；`pnpm --filter @note/worker exec vitest run` 通过
- [x] 文档：`docs/adr/0024-*.md`、`docs/deploy.md`

## 涉及文件（预期）
`apps/worker/src/{pair,pair-page,app,types}.ts`、`apps/worker/migrations/0006_*.sql`、`apps/web/src/{app/pairLink.ts,api/api.ts,app/settingsActions.ts,components/SettingsSyncConnected.tsx}`、`wrangler*.toml`、`scripts/selfhost-lib.mjs`/`selfhost-bundle.mjs`/`selfhost.mjs`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：链接在 `#` 片段内，需确认 Worker 页面跳 `/app` 时路由接管；设备重复认领需 upsert 而非重复插行（测试已覆盖）。

## 实际改动与偏差

完成：一次性配对链接：/api/v1/pair/start（每设备 60s 1 次、作废旧链接、默认 10 分钟、仅存 SHA-256）与 /pair/claim（IP 20 次/分、原子消费、Web Cookie/桌面 token、统一失效提示）；Worker /pair 页与 run_worker_first；Web parsePairLink+测试、设置页生成/复制/有效期与粘贴认领并刷新会话。偏差：TTL 可经 PAIR_TTL_SECONDS 5–60 分钟配置；设备认领 upsert；recovery/deleteAllCloudData 同步清 pair_tokens。验证：worker pair.test.ts 与 web 单测通过；pnpm verify 全绿。
