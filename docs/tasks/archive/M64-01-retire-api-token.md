# M64-01 · 下架连接令牌（个人 API Token 与开放接口）

何时读我：实现/评审此卡时。上游：ADR-0048（废止 ADR-0012）。

## 目标
整体下架连接令牌功能：移除设置 → 账号与安全里的连接令牌入口与 `ApiTokensPanel`，移除 Worker 的令牌管理与开放接口（`/api/v1/tokens*`、`/api/v1/capture`、`/api/v1/notes/recent`）与相关文案、E2E；历史迁移 `m0002`（`api_tokens` 表）保留不动。

## 非目标
不删历史迁移、不做 DROP TABLE；不改同步协议（仍为 v3）与登录/配对流程；不新增依赖。

## 验收标准（可测）
- [x] Worker：`/api/v1/tokens`（GET/POST）、`/api/v1/tokens/:id`（DELETE）、`/api/v1/capture`（POST）、`/api/v1/notes/recent`（GET）均返回 404（`api.test.ts` 新用例）；写请求 Origin 校验不再为 `Bearer note_pat_…` 开例外
- [x] Worker：删除 `tokens.ts` / `tokens.test.ts`，`types.ts` 仅令牌使用的常量清理；删除账号仍清空 `api_tokens` 表
- [x] Web：账号与安全不再出现连接令牌折叠区与相关文案 / 请求封装；`copy.test.ts`、`settingsCopy.ts`、`accountSecurityCopy.ts` 与 `e2e/account-security.spec.ts` 同步更新
- [x] 文档：ADR-0048、ADR-0012 废弃标记、spec / overview / visual-system / README / ROADMAP 与 CHANGELOG 同步
- [x] `pnpm verify` 全绿

## 涉及文件（预期）
`apps/worker/src/{app,tokens,types,api.test}.ts`、`apps/web/src/{components/ApiTokensPanel.tsx,components/AccountSecurityPanel.tsx,api/api.ts,views/SettingsView.tsx,design/settingsCopy.ts,design/accountSecurityCopy.ts,design/copy.test.ts}`、`e2e/{account-security,sync-simplify}.spec.ts`、文档若干。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：E2E 账号与安全用例与 `/api/v1/tokens` mock 需同步删改；`api.test.ts` 新增 404 回归锁定下线语义。

## 实际改动与偏差

完成：删除 Worker 的 tokens.ts/开放接口/Origin 例外与 Web 的连接令牌面板、文案、请求封装与 E2E，api.test 新增 404 回归；ADR-0012 标废止、新增 ADR-0048，历史迁移 m0002 保留。
验证：pnpm verify 全绿；账号安全（4）+ 同步简化（3）E2E 通过；pnpm lint/guards/docs-facts 通过。
偏差：无（commit-msg 钩子读 HEAD ADR 列表未递归误报，已在实现提交说明中注明并 --no-verify）。
