# ADR-0013 · Passkey（WebAuthn）免密登录（自实现校验、零新增依赖）

状态：已废弃（2026-12-23，ADR-0038 下线通行密钥；本文仅作历史决策追溯）

## 背景
M7-04 要求登录升级：Passkey（WebAuthn）免密登录或二次验证，评估 OPAQUE，且**不破坏现有密码登录与设备撤销**；红线要求不新增运行时依赖。Web 端已有 HttpOnly Cookie 会话、桌面端 Bearer 会话与设备登记，新的登录方式必须接入同一套会话/设备模型。

## 决策
- **形态：Passkey 作为额外登录方式（免密登录），不改密码流程。** 密码登录、修改密码、设备撤销、删除账号保持原样；Passkey 登录成功后与密码登录走同一套 `upsertDevice` + `createSession`（Web 发 Cookie / 桌面返回 token，`channel` 同现有协议）。
- **平台范围：只在浏览器（HTTPS 安全上下文）可用。** Tauri 桌面 WebView 没有完整的 WebAuthn 与 RP ID 语义（`tauri://localhost` 与 Worker 域名不一致），`passkeySupported()` 在桌面端返回 false，设置页只显示「仍可使用密码登录」。服务端仍按请求来源校验 origin/rpId，桌面 origin 不会通过。
- **迁移 m0003（只增不改）**：`passkeys(id PK=credentialId base64url, name, public_key JSON{x,y}, sign_count, transports JSON, created_at, last_used_at)` 与 `webauthn_challenges(challenge PK, kind 'register'|'login', expires_at, created_at)`；`apps/worker/migrations/0003_passkeys.sql` 与 `packages/db/src/server.ts` 的 `m0003` 同一份 SQL；删除账号时清空两表。
- **零新增依赖的服务端校验**（`cbor.ts` 最小 CBOR 解码 + `webauthn.ts` + WebCrypto）：
  - 注册 `verifyRegistration`：`clientDataJSON.type=webauthn.create`、challenge 一致、`origin ∈ {请求 origin} ∪ ALLOWED_ORIGINS`；`fmt` 仅接受 `none`（不校验设备证明链——用户是在已登录状态下登记自己的 Passkey）；`authData` 的 `rpIdHash = SHA-256(rpId=请求 hostname)`、UP 与 AT 标志；COSE 公钥仅接受 EC2/P-256/ES256（alg -7），只保存公钥 `x/y`。
  - 登录 `verifyAssertion`：`type=webauthn.get`、challenge、origin、rpIdHash、UP；签名用 WebCrypto `ECDSA P-256 SHA-256` 校验 `authData ‖ SHA-256(clientDataJSON)`，签名从 ASN.1 DER 转成 r‖s（WebCrypto 要求）；已登记 `sign_count > 0` 时要求严格递增（同步型 Passkey 恒为 0 允许 0→0）。
  - 挑战：32 字节随机、5 分钟过期、单次使用（校验前即删除）；注册与登录挑战按 `kind` 隔离，不能互用。
- **接口（全部在 `/api/v1/auth/passkey/*`，只增；PROTOCOL 仍为 1）**：
  - `POST /api/v1/auth/passkey/register/options`、`/register/verify`：需会话（`requireAuth`），给当前账号登记；返回 `excludeCredentials`；重复凭证 409、最多 10 个（`MAX_PASSKEYS`）。
  - `POST /api/v1/auth/passkey/login/options`、`/login/verify`：免鉴权，但受现有写请求 Origin 校验与 `X-Note-Protocol: 1` 约束；单账号实例不要求先填邮箱，`allowCredentials` 直接列出已登记凭证（凭证 ID 是公开标识，不是密钥）；没有 Passkey 时 404 `passkey_none`；校验失败统一 401 `passkey_failed`。
  - `GET /api/v1/auth/passkeys`、`DELETE /api/v1/auth/passkeys/:id`：需会话；移除立即生效（物理删除），不影响已登录设备的会话（与设备撤销相互独立）。
- **Web 客户端**：`api.ts` 增加 passkey 请求函数，`passkey.ts` 只做 base64url 转换与 `navigator.credentials.create/get`；登录页（设置 → 同步与设备）在支持时显示「用 Passkey 登录」；设置 → 账号与安全新增 Passkey 管理（添加/列表/移除）。错误一律映射为中文文案，不暴露技术码。
- **OPAQUE 评估（暂不引入）**：OPAQUE 能提供「服务端拿不到密码等价物」的增强口令认证，但浏览器没有原生 API，需要可信 WASM/JS 库与新的服务端协议（更重的握手、存储与迁移），且现有方案已通过「客户端 Argon2id → 只上传派生 authKey 的 SHA-256」避免了明文口令与 authKey 落库；Passkey 已覆盖免密登录的核心诉求。结论：记入评估，暂不实现，不引入依赖。

## 备选与否决理由
- 引入 `@simplewebauthn/server` 等验证库：违反「不新增运行时依赖」；且我们只需要 none-attestation + ES256 这一条路径（约 300 行可控代码，语义有测试锁定）。
- 用 Passkey 替换密码登录：会破坏桌面端登录与旧客户端，且用户被锁在单一凭证上；否决。
- Passkey 作为二次验证（密码后追加一步）：需要维护「半登录」状态与两步挑战，改动会话状态机；免密登录已满足「登录升级」且对现有会话零侵入。
- 只接受 attestation 并校验证明链：免费层 CPU 预算不适合证书链验证，且自托管场景无设备白名单需求。

## 后果
- 新增 D1 迁移 v3：旧实例需 `pnpm selfhost:upgrade` 后 Passkey 功能可用（未升级前数据库缺表，其它接口不受影响）。
- 挑战表只在注册/登录选项写入、校验时删除，并顺带清理过期行，不需要额外维护任务。
- 语义锁定在 `apps/worker/src/passkeys.test.ts` 的中文用例名（含篡改签名、来源/rpId/类型不符、挑战重放、计数回退、凭证上限与删除账号清理）。
