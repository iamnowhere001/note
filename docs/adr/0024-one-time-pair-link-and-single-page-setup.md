# ADR-0024 · 一次性配对链接与单页 `/setup` 初始化

状态：采纳（2026-12-22，M35-01 / M36-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景

- 多端接入此前需要手填服务器地址 + 邮箱密码；部署后还要点「设置这台服务器」生成连接链接再打开链接（`/#setup=<token>`，60 分钟窗口），普通用户步骤多且容易迷失在多个中间态。
- 需要保留的安全要求：链接不能长期有效、只能使用一次、库里不能存明文、失败提示不能泄露链接是否存在或已用。

## 决策

1. **一次性配对链接（M35-01）**：
   - `POST /api/v1/pair/start`（需会话鉴权）：每设备 60 秒最多 1 次；生成 `note_pair_<random>` 明文，只返回这一次并给出 `link = <origin>/pair#<token>` 与 `expiresAt`；旧链接自动作废；D1 只存 SHA-256。默认 TTL 10 分钟（`PAIR_TTL_DEFAULT_MS`，可用 `PAIR_TTL_SECONDS` 在 5–60 分钟调整）。
   - `POST /api/v1/pair/claim`（免登录）：按 IP 20 次/分钟限流；原子消费 token（`used_at IS NULL AND expires_at > now`）并 upsert 设备、创建会话；桌面返回 Bearer token，Web 写 HttpOnly Cookie。失效统一提示「这个连接链接已失效或已被使用，请在原设备上重新生成。」
   - `/pair` 是 Worker 页面（`run_worker_first` 含 `/pair`）：读取 `location.hash` 里的 token 调 claim，成功后跳 `/app`。桌面端在「设置 → 同步与设备」粘贴链接，等价于填地址 + 登录。
2. **单页 `/setup`（M36-01）**：删除旧的 `/api/v1/setup/status|claim` 与 60 分钟时间窗。`/setup` 一页只含邮箱、密码（≥ 12 位）与可选初始化口令：
   - 未配置 `SETUP_TOKEN`：开放给第一个访问者，`INSERT`/`UPDATE ... WHERE auth_key_hash=''` 防并发。
   - 已配置 `SETUP_TOKEN`（`pnpm selfhost` / 桌面一键部署会写入）：必须填写正确口令。
   - 初始化成功立即创建会话并跳 `/app`；旧 `/#setup=<token>` 链接不再使用，已部署服务器需 `recovery:owner` 重置后再经 `/setup` 重设。
3. **忘记密码**：`pnpm recovery:owner` 用 wrangler 直连 D1 清空 `account` 密码字段并撤销全部会话、配对链接、通行密钥，之后 `/setup` 重新可用。

## 备选与否决理由

- 保留旧「两步连接链接 + 60 分钟窗口」：多一个中间态且页面逻辑复杂，与单页 `/setup` 重复，删除。
- 配对链接用 JWT 自包含：无法保证一次性与即时作废，拒绝；D1 哈希行 + 原子 UPDATE 足够且可裁剪。
- 链接放在 query string：会进入访问日志/Referer，改为 `#fragment` 仅客户端可见。

## 兼容性与后果

- 新增迁移 `0006_sync_v3_and_pairing.sql` 的 `pair_tokens` 表；`deleteAllCloudData` 一并清空。
- Worker `pages.ts` 统一公共 HTML 外壳 + CSP nonce + 设备脚本（`localStorage.note.deviceId`）；`pair-page.ts`/`setup-page.ts` 独立渲染。
- 测试：worker `pair.test.ts`、`setup.test.ts`、`platform.test.ts`；Web `app/pairLink.test.ts`；旧 `setupLink`/`setupApi`/`authParams` 测试随代码删除。
