# M2-01 · 鉴权全流程与安全边界

何时读我：实现/评审此卡时。上游：v3.0 §5.7、§7；依赖：M0-02、M0-03。

## 目标
补齐 M2 鉴权闭环：客户端 KDF 参数上界校验、Worker 非 GET 请求 Origin 同源校验、修改密码与删除账号的客户端通道和设置页入口，并补安全边界测试。

## 非目标
不做注册/多租户/Passkey/OPAQUE；不做邮件找回；不改协议版本；不引入运行时依赖。

## 验收标准（可测）
- [ ] Worker：所有 `/api/v1/*` 非 GET 请求（含登录、同步、文件、备份、维护）缺失或非白名单 Origin → 403，不写数据；Tauri 来源、同源与 `ALLOWED_ORIGINS` 放行。
- [ ] 客户端 `validateKdf`：仅 `argon2id`、`m ≤ 128MiB`、`t ≤ 10`、`p ≤ 4`、salt 为 16 字节 Base64；非法参数在派生密码前拒绝并给出可读提示。
- [ ] 客户端可修改密码（新盐 + 新 authKey，服务端撤销其他会话）与删除账号（二次确认 + 当前密码派生 authKey）；设置页有入口与文案（来自 `copy.ts`）。
- [ ] 初始化/改密密码长度 ≥ 12；登录失败提示统一为「邮箱或密码不正确」。
- [ ] 单测：`authParams.test.ts`；Worker 测试覆盖 Origin 403 与已有鉴权用例回归。
- [ ] `pnpm verify` 全绿。

## 涉及文件（预期）
`apps/worker/src/app.ts`、`apps/worker/src/test/harness.ts`、`apps/worker/src/api.test.ts`、`apps/web/src/{api,authParams,settingsActions,types,copy}.ts`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/authParams.test.ts`、`CHANGELOG.md`。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：Origin 强制后现有测试请求需补同源 Origin；改密/删号 UI 需保持设置页 ≤ 400 行（可拆面板）。

## 实际改动与偏差
（完成后追加 ≤ 3 行）
