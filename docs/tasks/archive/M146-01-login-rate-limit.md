# M146-01 · 登录失败限流、PBKDF2 决策落档与 SECURITY.md 回写

档位：M（Worker 鉴权入口 + 安全文档；ADR-0062 已独立提交）
何时读我：改登录接口、限流窗口或 SECURITY.md 安全模型描述前。上游：`docs/adr/0062-login-rate-limit-pbkdf2-decision.md`、`docs/adr/0025-server-side-pbkdf2.md`。

## 目标
- `POST /api/v1/auth/login` 按来源 IP 加失败次数限流（15 分钟 10 次），超限返回 429 + `Retry-After`，成功登录清零，格式错误不计入。
- 保持服务端 PBKDF2-SHA256 100,000 次迭代的决策写进 ADR-0062；`SECURITY.md` 从过时的「客户端 Argon2id 派生」回写为现行实现与真实边界。

## 非目标
不改协议、D1 schema、密码哈希格式与迭代数；不改配对 / 修改密码 / 删除账号的校验逻辑；不做按邮箱锁定（避免定向锁死登录）。

## 验收标准（可测）
- [x] `login-guard.test.ts`：同 IP 失败 10 次后第 11 次返回 429 与 `retryAfter: 900` / `Retry-After: 900`；窗口过半返回剩余 300 秒；过期后可正常登录；其他 IP 不受影响。
- [x] `login-guard.test.ts`：成功登录清零计数；格式错误 400 不计入失败；清零后需再失败 10 次才再次 429。
- [x] `apps/worker/src/app.ts` 登录路径接入 `loginGate` / `recordLoginFailure` / `clearLoginFailures`，坏密码先 401 再累计，超限优先 429 不执行 PBKDF2。
- [x] `SECURITY.md` 描述服务端 PBKDF2 100k、登录失败限流、会话、备份内容与 AI 密钥边界，不再出现已移除的客户端 Argon2id 派生流程。
- [x] `pnpm test:worker` 与 `pnpm verify` 全绿。

## 实际改动与偏差


- 限流复用现有 `setup_state` 表的 `login_rl:<ip>` 键，无 schema 迁移；固定窗口，非滑动窗口。
- 成功登录会删除计数键；窗口过期后首次失败以当前时间为新窗口起点。
- `SECURITY.md` 顺带补了 AI 密钥仅存本机与不整库上传的边界，避免误读。

## 验收证据
- 单测：`apps/worker/src/login-guard.test.ts` 2 passed（用例「同一 IP 连续 10 次密码错误后第 11 次返回 429 与 Retry-After，窗口过期后恢复」「成功登录清零失败计数；格式错误（400）不计入失败」）；`api.test.ts` 14 passed、`pair.test.ts` 全绿。
- 质量门：`pnpm test:worker` 与 `pnpm verify` 全绿（见收尾记录）。
登录失败按 IP 限流（15 分钟 10 次、成功清零、429 + Retry-After），保持 PBKDF2-SHA256 100k 并写入 ADR-0062，SECURITY.md 回写现行实现
