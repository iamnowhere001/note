# ADR-0038 · 下线 Passkey（WebAuthn）免密登录

状态：采纳（2026-12-23）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
ADR-0013 引入的 Passkey 免密登录需要维护自实现的 CBOR 解码、WebAuthn 断言/注册校验、挑战表与 6 个鉴权接口，浏览器侧还依赖 HTTPS 安全上下文与 `navigator.credentials`。实际使用中仅密码登录 + 一次性配对链接已覆盖全部登录场景，Passkey 带来的安全敏感代码面与维护成本大于收益；产品决定下线该功能，保留密码登录为唯一登录方式。

## 决策
- **移除客户端入口**：设置 → 账号与安全删除「通行密钥（免密登录）」行与添加/移除交互；设置 → 同步删除「用通行密钥登录」入口；移除 `api/passkey.ts` 与 `api.ts` 中的 Passkey 请求函数、相关文案与 E2E 用例。
- **移除服务端实现**：删除 `/api/v1/auth/passkey/register/options|verify`、`/api/v1/auth/passkey/login/options|verify`、`GET /api/v1/auth/passkeys`、`DELETE /api/v1/auth/passkeys/:id` 六条路由与 `passkeys.ts` / `webauthn.ts` / `cbor.ts`，返回 404；协议仍为 v3，密码登录、Cookie/Bearer 会话、设备登记、一次性配对链接与个人 API Token 不变。
- **历史迁移不动**：`m0003` 与 `0007` 中已创建的 `passkeys` / `webauthn_challenges` 表及其索引保留（不改历史迁移、不做破坏性删表）；已登记的凭证变成无法使用的历史数据，`recovery:owner` 与删除账号仍会清空这两张表。
- **ADR-0013 标记为已废弃**，仅作历史决策追溯，不再是现行实现规格。

## 备选与否决理由
- 只隐藏设置入口、保留服务端路由与校验代码：仍要承担 WebAuthn 攻击面、挑战与迁移维护，且旧客户端仍能登录，未真正下线；否决。
- 新增迁移 DROP TABLE 清理历史凭证：违反「不改历史迁移」与「不做不可逆数据操作」红线，且表为空时无收益；否决。

## 兼容性与后果
- 旧客户端调用 Passkey 接口会得到 404，需改用密码登录；密码登录与同步不受影响。
- 消费者无需升级数据库：`m0003` 表继续存在且允许为空，新部署与既有实例共用同一 Worker 代码。
- 首屏 JS/CSS 体积下降（移除 Passkey 客户端流程与文案）；服务端减少 CBOR/WebCrypto 校验与 6 条路由。
- 语义锁定在 `apps/worker/src/api.test.ts` 的「所有 Passkey 注册、登录与管理接口均返回 404」用例。

## 验收与回滚
- `pnpm verify` 全绿；E2E 账号安全与同步设置用例不再引用 Passkey。
- 回滚：按本 ADR 之前的提交恢复路由与 UI，或继续保留密码登录并弃用 Passkey 数据；历史表从未删除，恢复后数据仍在。
