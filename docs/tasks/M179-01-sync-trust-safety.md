# M179-01 · 同步信任与数据安全优化：重置不丢本地改动、登录失效显式提示、分阶段进度

> 何时读我：改 `packages/sync` 重置 / 快照对账、`hooks/useSync`、顶栏同步错误横幅或同步设置页反馈时。上游：[ADR-0066](../adr/0066-sync-reset-preserve-local.md)；依赖：无。

档位：L
成本自报：轮次 1 / 返工 0 / 模型 强

## 目标

消除用户对同步「怕丢笔记、怕同步错乱」的两大隐患：服务端要求重置时不再清空本地未同步内容，而是保留 dirty / 待发并在快照后对账；登录失效时明确告知并提供下一步动作，不再静默显示「仅本机」；首次同步与大批量拉取给出分阶段进度（取回 / 拉取 / 上传）。

## 非目标

不改服务端协议 / schema / Worker / 本地库表结构；不改 changes 裁剪策略；不新增运行时依赖；不重构同步设置页信息架构，不堆叠营销式说明。

## 拆解与依赖

| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | 决策与卡：ADR-0066 + 索引登记 | `docs/adr/0066-*.md`、`docs/README.md`、`docs/architecture/overview.md`、`docs/tasks/README.md` | 文档事实检查 | — |
| 2 | 重置保留本地 + 快照后对账（笔记 / 文档域） | `packages/sync/src/{engine,reconcile,docs-sync}.ts`、`engine.reset.test.ts`（新） | `pnpm --filter @note/sync test` | 1 |
| 3 | 进度阶段字段与每页回调 | `packages/sync/src/{engine,docs-sync}.ts`、`engine.reset.test.ts` | 同上 | 2 |
| 4 | 登录失效显式化（sessionExpired、文案、顶栏动作、登录区提示） | `apps/web/src/hooks/useSync.ts`、`app/useAppSession.ts`、`App.tsx`、`components/shell/TopBar.tsx`、`components/settings/SettingsSyncConnect.tsx`、`types.ts`、`design/{copy,syncCopy}.ts`、相关单测 | web 单测 + `pnpm check` | — |
| 5 | 进度文案与同步页信任加固 | `design/settingsCopy.ts`、`components/settings/SettingsSyncConnected.tsx`、`styles/settings/sync.css`、单测 | 单测 + 截图 | 3–4 |
| 6 | 收尾：CHANGELOG、验证、截图 / ui:audit、E2E、close-card | 上述 + `CHANGELOG.md` + 本卡 | `pnpm verify`、`pnpm test:sync`、E2E | 1–5 |

## 视觉目标

- 参考：现有「纸 · 墨 · 金」设置页与 NoticeBanners 警示条；抄 3 点：① 警示条与存储满横幅同构：细警示色描边 + 纸面底 + 行内动作按钮；② 进度与状态只用既有 `settings-account-status` / `pill` / `settings-footnote` 层级，不加新卡片；③ 图标沿用现有 `IconCloud` / `IconShield` / `IconSync`，颜色只用 CSS 变量。
- 版式：顶栏错误横幅保持单行（文字可换行 + 右侧动作按钮）；登录区登录失效提示位于登录表单上方，沿用 `settings-alert`；已登录账号卡在同步中显示分阶段进度，非同步时保持「最近同步 + 待同步徽标」。

## 验收标准

- [ ] `reset: true` 或 `minCursor` 推进后：本地 dirty 笔记 / 待发删除 / dirty 设置 / dirty 文档保留，快照完整落地后干净且云端不存在的副本被清理，保留的 dirty 最终推送成功。
- [ ] 快照中途失败：本地数据不删、游标不推进、`interrupted='snapshot'`；下次同步重试快照并完成对账。
- [ ] 登录失效（401）时：状态文案显示「登录已失效」且带待同步条数；顶栏与侧栏不隐藏错误，横幅有「重新登录」动作；登录区提示本机笔记仍在与待同步条数；重新登录 / 关闭同步后清除。
- [ ] 同步进度：快照与增量拉取回调带 `phase` / `pulled`，同步页分别显示取回 / 拉取 / 上传进度；无进展仍显示「同步中…」。
- [ ] `pnpm check`、`pnpm test:sync`、`pnpm verify` 全绿；UI 改动附截图 + `ui:audit` 证据；受影响 E2E 通过。

## 验收证据

（收尾时补）

## 截图证据

（收尾时补）

## 涉及文件（预期）

`docs/adr/0066-sync-reset-preserve-local.md`、`packages/sync/src/{engine,reconcile,docs-sync,engine.reset.test}.ts`、`apps/web/src/hooks/useSync.ts`、`apps/web/src/app/useAppSession.ts`、`apps/web/src/App.tsx`、`apps/web/src/types.ts`、`apps/web/src/components/shell/TopBar.tsx`、`apps/web/src/components/settings/SettingsSyncConnect.tsx`、`apps/web/src/components/settings/SettingsSyncConnected.tsx`、`apps/web/src/design/{copy,syncCopy,settingsCopy}.ts`、`apps/web/src/styles/settings/sync.css`、相关测试、`CHANGELOG.md`

## 规模 / 风险

预计 22 文件 / 约 600 行。风险：同步重置路径与快照失败重试的状态机边界；前端 `sessionExpired` 与服务端会话状态一致性（以 `fetchMe` 成功清除为准）。

## 实际改动与偏差

（收尾时补）
