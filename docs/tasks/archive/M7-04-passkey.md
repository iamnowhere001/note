# M7-04 · 登录升级：Passkey（WebAuthn）免密登录
何时读我：实现/评审此卡时。上游：ROADMAP §6 M7、ADR-0013；依赖：M2-01（会话/设备）。

## 目标
在密码登录之外增加 Passkey（WebAuthn）免密登录：浏览器里用指纹/面容/安全密钥登录；已登录用户可在设置里登记/移除 Passkey；
服务端零新增依赖（CBOR + WebCrypto 自验）。密码登录、设备撤销、删除账号保持原样。OPAQUE 只做评估并记录。

## 非目标
- 不做二次验证（密码 + Passkey 两步）与恢复码体系；不做设备证明链（attestation）校验。
- 桌面端（Tauri WebView）不支持 Passkey，继续用密码；不引入 WebAuthn 库或 OPAQUE 库。

## 验收标准（可测）
- [ ] 迁移 m0003 只增不改（`0003_passkeys.sql` 与 `server.ts` 一致）；删除账号清空 `passkeys` 与 `webauthn_challenges`
- [ ] 注册仅会话可用：合法 `fmt=none` 成功；来源/RP ID/挑战/标志/类型不符、证明链非 none、重复凭证、超 10 个全部拒绝
- [ ] 挑战单次使用（注册与登录不能互用），过期失效；账号/未知凭证被拒
- [ ] 登录验签通过后签发 Cookie（web）或 token（desktop）并登记设备；篡改签名、错误 origin/rpId/type、计数回退均 401
- [ ] 移除 Passkey 后立即不可登录；无 Passkey 时登录选项 404 `passkey_none`；免鉴权选项接口缺 Origin 仍 403
- [ ] Web：支持环境显示「用 Passkey 登录」与设置→账号与安全 Passkey 管理；不支持环境（桌面端/旧浏览器）只提示、密码登录不受影响
- [ ] ADR-0013 写明 OPAQUE 评估结论；`pnpm verify` 全绿

## 涉及文件（预期）
`packages/db/src/server.ts`、`apps/worker/migrations/0003_passkeys.sql`、`apps/worker/src/cbor.ts`、`webauthn.ts`、`passkeys.ts`(+test)、`app.ts`、`auth.ts`、
`apps/web/src/api/api.ts`、`passkey.ts`、`components/PasskeysPanel.tsx`、`SettingsSync.tsx`、`AccountSecurityPanel.tsx`、`settingsActions.ts`、`types.ts`、`settingsCopy.ts`

## 估时 / 风险
≤ 1.5 个 Agent 工作轮；风险：自实现 WebAuthn 校验安全敏感——用合成认证器的真实 ES256 签名做端到端测试；桌面端明确不支持而非半残支持。

## 实际改动与偏差

完成：迁移 v3（passkeys + webauthn_challenges）；Worker 自实现 WebAuthn 校验（cbor.ts + webauthn.ts：CBOR/COSE 解析、DER→r||s、WebCrypto ES256 验签、挑战单次使用 5 分钟过期、sign_count 防回退）；接口 /api/v1/auth/passkey/{register,login}/{options,verify} 与 /api/v1/auth/passkeys；Web 新增 passkey.ts 浏览器流程、登录页「用 Passkey 登录」、设置→账号与安全 Passkey 管理；密码登录/设备撤销不变；ADR-0013 记录 OPAQUE 暂不引入。
测试：apps/worker/src/passkeys.test.ts 6 例（合成认证器真实 ES256 签名：注册/登录/篡改签名/来源与 RP ID 不符/挑战重放/计数回退/上限 10/删除账号清理/迁移一致）+ web passkey.test.ts；pnpm verify 全绿（首屏 JS 166.6KB / CSS 13.6KB）。
偏差：Passkey 仅浏览器（HTTPS）可用，Tauri 桌面端隐藏入口并用密码；只接受 fmt=none 的 attestation；旧实例需 selfhost:upgrade 应用迁移 v3。
