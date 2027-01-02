# ADR-0025 · 认证简化为服务端 PBKDF2（移除客户端 Argon2id 派生）

状态：采纳（2026-12-22，M39-01）；2026-12-26 M0-05 真实账号实测登录 P50 19.0ms / P95 27.9ms，已超出 10ms 回退阈值；回退客户端派生属协议/密钥语义变更，需另立 ADR 决策
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

- v2 认证在客户端用 `hash-wasm` 做 Argon2id 派生 `authKey`，服务端只存 `SHA-256(authKey)`；这使 API 需要下发 salt/KDF 参数、客户端需校验上界并携带动态 WASM 块，且 D1 泄露后 `authKey` 可被直接重放登录。
- 免费层 Worker 10ms CPU 限制是当初把 KDF 放客户端的唯一原因。参考实现 yaf 在免费层直接使用 WebCrypto PBKDF2-SHA256 100,000 次。

## 决策

1. **服务端 PBKDF2-SHA256 100,000 次迭代**：`apps/worker/src/password.ts` 生成 16 字节随机盐，存储格式 `pbkdf2-sha256$100000$<saltB64u>$<hashB64u>`；`verifyPassword` 常量时间比较。
2. **API 只收邮箱 + 密码**：`POST /api/v1/auth/setup|login` 不再接收 salt/kdf/authKey；`/api/v1/auth/params` 只返回 `{ needsSetup, email }`；`POST /api/v1/account/password` 接收 `{ newPassword }`；`DELETE /api/v1/account` 用 `{ confirm: 'DELETE', password }` 二次校验。
3. **移除客户端派生**：删除 `hash-wasm` 依赖、`authParams` 校验与 `deriveAuthKey`；`@note/web` 的 setup/login/changePassword/deleteAccount 改为直传密码。
4. **CPU spike 记录**：本地 `wrangler dev`（workerd）对 100,000 次 PBKDF2 跑 20 次测量：中位 6ms、最小 5ms、最大 7ms。2026-12-26 M0-05 在同一真实免费账号临时 staging Worker 实测登录（25 样本，全部 200）：CPU P50 19.03ms / P95 27.91ms / P99 29.34ms（Cloudflare GraphQL Analytics `workersInvocationsAdaptive`，见 `docs/reports/M0.md` §3）；本地 workerd 6ms 偏乐观。登录路径的 CPU 与批量上限 `LIMITS` 无关；实测已触发本 ADR 的「超 10ms 回退」条件，但回退客户端派生或降低迭代涉及协议/密钥语义，按流程需另写 ADR、升级协议并取得用户决策后再实施，M0-05 不改协议。

## 备选与否决理由

- 维持客户端 Argon2id：API 与前端复杂度更高、存在 pass-the-hash 风险且收益不再明显（本地实测 PBKDF2 在 10ms 内），拒绝。
- 服务端 Argon2id：免费层 CPU/内存预算不可控，拒绝。

## 兼容性与后果

- **旧账号不兼容**：协议 2 账号保存的是 `SHA-256(authKey)`，v3 无法用密码校验。升级到协议 3 后需运行 `pnpm recovery:owner` 清空凭据，再打开 `/setup` 重设邮箱与密码；CHANGELOG 与 `docs/deploy.md` 已写明。
- 安全性：D1 泄露后只能离线爆破密码，不再能直接重放；TLS 上传口令与旧方案上传 authKey 等价。
- 测试：`apps/worker/src/platform.test.ts` 覆盖哈希格式/验证/错误口令；`setup.test.ts`/`api.test.ts` 改用密码流；Web 单测更新。
