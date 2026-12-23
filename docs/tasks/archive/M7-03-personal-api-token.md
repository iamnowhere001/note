# M7-03 · 个人 API Token 与开放接口（capture / 只读最近 N 条）
何时读我：实现/评审此卡时。上游：ROADMAP §6 M7、ADR-0012；依赖：M2-01（会话鉴权）。

## 目标
给 Shortcuts / Raycast / 脚本 / Agent 一个可控入口：个人 API Token 管理（生成/列表/撤销）+ `POST /api/v1/capture`
（一条纯文本卡片，幂等、限流）+ `GET /api/v1/notes/recent`（只读最近 N 条）。Token 只存哈希、可撤销；单请求守 6ms CPU 预算。

## 非目标
- 不做多 Token 权限分级/作用域（单账号单实例，Token 权限固定为 capture + 只读最近 N 条）。
- 不做游标分页、更新/删除接口、Webhook。
- 不改现有推送/拉取协议语义（PROTOCOL 仍为 1，只增接口）。

## 验收标准（可测）
- [ ] 迁移 m0002 只增不改，`apps/worker/migrations/0002_api_tokens.sql` 与 `packages/db/src/server.ts` 一致；删除账号清空 `api_tokens`
- [ ] Token 管理仅会话可用（PAT 调 `/api/v1/tokens` 401）；明文只返回一次；列表/数据库不含明文；撤销后立即 401；上限 10 个
- [ ] `capture`：PAT 无 Origin 也可调用（会话写请求仍要 Origin）；缺协议头 426；空文本 400；幂等同 key 返回同一卡片且只落一行；限流 30/分钟 → 429 + retry-after，60 秒后恢复
- [ ] `notes/recent`：倒序、排除回收站、limit 默认 10 夹紧 1–30；PAT 与会话都可读
- [ ] 设置 → 账号与安全可生成（明文一次 + 复制）、查看、撤销 Token
- [ ] `pnpm verify` 全绿

## 涉及文件（预期）
`packages/db/src/server.ts`、`apps/worker/migrations/0002_api_tokens.sql`、`apps/worker/src/tokens.ts`(+test)、`apps/worker/src/app.ts`、`apps/worker/src/auth.ts`、
`apps/web/src/api/api.ts`、`apps/web/src/components/ApiTokensPanel.tsx`、`AccountSecurityPanel.tsx`、`settingsCopy.ts`、`docs/adr/0012-*.md`

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：Origin 例外只放宽 PAT（`note_pat_` 前缀），不放宽 Cookie/桌面会话；新增迁移需旧实例升级。

## 实际改动与偏差

完成：新增 D1 迁移 v2 api_tokens 与 apps/worker/src/tokens.ts：Token 管理（仅会话、只存 SHA-256、明文一次、上限 10、可撤销）；POST /api/v1/capture（PAT/会话均可、单 batch 写入、idempotencyKey 幂等、每 Token 30 条/分钟限流）；GET /api/v1/notes/recent（默认 10 夹紧 1–30）；Origin 校验只对 Bearer note_pat_ 放行；设置→账号与安全新增 Token 管理面板。
测试：新增 apps/worker/src/tokens.test.ts 7 例（管理/权限/幂等/限流/最近卡片/删除账号清空/迁移文件一致）；pnpm verify 全绿（首屏 JS 164.7KB / CSS 13.6KB）。
偏差：PROTOCOL 仍为 1（只增接口，见 ADR-0012）；旧实例需 selfhost:upgrade 应用迁移 v2；PAT 独立于设备撤销与改密，需单独撤销。
