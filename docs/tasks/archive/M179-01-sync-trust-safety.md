# M179-01 · 同步信任与数据安全优化：重置不丢本地改动、登录失效显式提示、分阶段进度

> 何时读我：改 `packages/sync` 重置 / 快照对账、`hooks/useSync`、顶栏同步错误横幅或同步设置页反馈时。上游：[ADR-0066](../../adr/0066-sync-reset-preserve-local.md)；依赖：无。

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
| 2 | 重置保留本地 + 快照后对账（笔记 / 文档域）；修复 Web/桌面传输丢弃文档域能力参数 | `packages/sync/src/{engine,reconcile,docs-sync,outbox}.ts`、`apps/web/src/api/api.ts`、`syncTransport.test.ts`、`engine.reset.test.ts`（新） | `pnpm --filter @note/sync test` + web 单测 | 1 |
| 3 | 进度阶段字段与每页回调 | `packages/sync/src/{engine,docs-sync}.ts`、`engine.reset.test.ts` | 同上 | 2 |
| 4 | 登录失效显式化（sessionExpired、文案、顶栏动作、登录区提示、设置左栏状态卡） | `hooks/useSync.ts`、`app/{useAppSession,syncChrome}.ts`、`App.tsx`、`components/shell/TopBar.tsx`、`components/settings/{SettingsSyncConnect,SettingsRail}.tsx`、`views/SettingsView.tsx`、`types.ts`、`design/{copy,syncCopy,settingsCopy}.ts`、相关单测 | web 单测 + `pnpm check` | — |
| 5 | 进度文案与同步页信任加固 | `design/settingsCopy.ts`、`components/settings/SettingsSyncConnected.tsx`、单测 | 单测 + 截图 | 3–4 |
| 6 | 收尾：CHANGELOG、验证、截图 / ui:audit、E2E、close-card | 上述 + `CHANGELOG.md` + `e2e/sync-simplify.spec.ts` + 本卡 | `pnpm verify`、`pnpm test:sync`、E2E | 1–5 |

## 视觉目标

- 参考：现有「纸 · 墨 · 金」设置页与 NoticeBanners 警示条；抄 3 点：① 警示条与存储满横幅同构：细警示色描边 + 纸面底 + 行内动作按钮；② 进度与状态只用既有 `settings-account-status` / `pill` / `settings-footnote` 层级，不加新卡片；③ 图标沿用现有 `IconCloud` / `IconLock` / `IconSync`，颜色只用 CSS 变量。
- 版式：顶栏错误横幅保持单行（文字可换行 + 右侧动作按钮）；登录区登录失效提示位于登录表单上方，沿用 `settings-alert`；已登录账号卡在同步中显示分阶段进度，账号分组脚注说明冲突副本策略；设置左栏状态卡同步切换为「待重新登录」。

## 验收标准

- [x] `reset: true` 或 `minCursor` 推进后：本地 dirty 笔记 / 待发删除 / dirty 设置 / dirty 文档保留，快照完整落地后干净且云端不存在的副本被清理，保留的 dirty 最终推送成功。
- [x] 快照中途失败：本地数据不删、游标不推进、`interrupted='snapshot'`；下次同步重试快照并完成对账。
- [x] 文档域同步请求原样转发 `entities` / `kbAfter` / `docsAfter`：Web/桌面端快照与增量拉取能拿到 kb/doc，重置对账不会误删本地干净文档。
- [x] 登录失效（401）时：状态文案显示「登录已失效」且带待同步条数；顶栏与侧栏不隐藏错误，横幅有「重新登录」动作；登录区提示本机笔记仍在与待同步条数；重新登录 / 关闭同步后清除。
- [x] 同步进度：快照与增量拉取回调带 `phase` / `pulled`，同步页分别显示取回 / 拉取 / 上传进度；无进展仍显示「同步中…」。
- [x] `pnpm check`、`pnpm test:sync`、`pnpm verify` 全绿；UI 改动附截图 + `ui:audit` 证据；受影响 E2E 通过。

## 验收证据

- 重置保留与对账：`packages/sync/src/engine.reset.test.ts` 6 例全绿——`reset：dirty 卡片保留并最终推送，快照里已不存在的干净副本被清理`、`reset：待发删除保留并继续推送；快照里已不存在的待发删除直接清掉`、`reset 后快照中途失败：本地不删、游标不推进；下次同步重试快照并完成对账`、`reset：dirty 设置保留，不被快照覆盖，随后推送成功`、`reset 文档域：dirty 文档保留并推送，快照里已不存在的干净文档被清理，远端知识库保留`、`进度：快照分页回调 phase=snapshot 与已取回条数，随后增量拉取回调 phase=pull`。
- 传输能力参数：`apps/web/src/api/syncTransport.test.ts` 新增 `文档域能力协商：sync 透传 entities，snapshot 带 entities / kbAfter / docsAfter（ADR-0066 修复对账前提）` 通过。
- 登录失效与进度文案：`apps/web/src/design/syncCopy.test.ts`（4 例）、`apps/web/src/design/settingsCopy.test.ts` 新增 `同步进度文案：快照取回与增量拉取显示已取回条数（ADR-0066）`、`apps/web/src/app/syncChrome.test.ts`（3 例）、`apps/web/src/components/shell/TopBar.test.ts`（2 例）全绿。
- 命令：`pnpm check`（14 tasks 全绿，oxlint 0 error）；`pnpm test:sync`（8 tests passed）；`pnpm verify`（Node 26.15：VERIFY_OK，含 guards / check / test:sync / test:contract / test:desktop / build / test:coverage / verify:budget）；`pnpm ui:audit home settings`（home / settings 桌面与移动均通过；移动提示命中区 < 44px：home 7 个、settings 21 个，为既有基线）。
- E2E：`pnpm exec playwright test --config e2e/playwright.config.ts e2e/sync-simplify.spec.ts` 5 passed（新增 `登录失效：登录区顶部说明本机笔记仍在与待同步条数，重新登录后自动继续`、`登录失效：顶栏错误横幅不隐藏，提供「重新登录」动作并进入同步设置`）；`pnpm test:e2e:affected` 3 passed（critical-path + a11y 首页/设置弹窗/每周回顾）。
- 全量 E2E：`pnpm verify:full` → `verify` 通过；`test:e2e` 302 passed / 5 skipped / 1 failed，唯一失败是既有 `e2e/settings-smart.spec.ts:36` 仍期望设置左栏不含「回收站」，与工作区已完成的历史卡 M176-01（回收站并入设置）改动不一致，与本次同步改动无关；按红线不改无关测试，完成卡证据门因此提示 `verify:full` 未通过（软警告）。
- 环境说明：默认 shell 的 `/usr/local/bin/node` 为 22.22.2，低于仓库要求，`pnpm verify` 的 `@note/site` Astro 构建会报 Node 版本不支持；改用本机 `~/.local/node/current/bin`（v26.15.0）后 `pnpm verify` 全绿。

## 截图证据

截图目录：`.screenshots/m179-01/`（8 张：connected / expired 的 desktop-light、desktop-dark、mobile-light，以及 topbar-error 的 desktop-light、mobile-light）。

- `expired-desktop-light.png`：同步页顶部登录表单上方出现鱼线红警示条「登录已失效。本机笔记都还在，还有 1 条待同步，重新登录后会自动继续。」；左栏状态卡已从「仅保存在本机」切为「待重新登录 / 本机笔记仍在，不会丢失。」；与下方登录分组间距一致，无多余卡片。
- `expired-mobile-light.png`（390×844）：警示条在 390 宽下自然折成两行，不溢出、不裁切；邮箱 / 密码 / 登录按钮顺序与层次不变。
- `connected-desktop-light.png` / `connected-desktop-dark.png`：账号卡下方以 `settings-card-note` 脚注呈现冲突副本说明「两台设备同时修改同一张卡片时，两份内容都会保留：一份是原文，另一份存为冲突副本，不会互相覆盖。」；浅色 / 深色下均保持纸面底与发丝线层次，未新增卡片。
- `topbar-error-desktop-light.png` / `topbar-error-mobile-light.png`：顶栏错误横幅在同构描边条内左侧显示「登录已失效，请重新登录」、右侧 `.btn-line.btn-sm`「重新登录」；桌面与移动端均单行 / 换行不溢出，主行动仍只有输入台发送一枚。
- 10 条自评：① 主行动唯一（设置页保持开关与行内 line 按钮）；② 字阶沿用标题 / 分组标签 / 说明三级；③ 警示条、分组、账号卡间距沿用既有设置页节奏；④ 动作按钮沿用既有 hover / focus / disabled 类；⑤ 错误态有说明 + 下一步动作（登录区警示 + 顶栏「重新登录」）；⑥ 无原生控件；⑦ 图标只用既有图标组件；⑧ 圆角 / 描边 / 阴影走现有令牌；⑨ 390 窄屏长文案换行不溢出；⑩ 消除「仅保存在本机」与登录失效提示的矛盾，左栏只保留简短状态、详细说明与下一步集中在登录区一处。

## 涉及文件

`docs/adr/0066-sync-reset-preserve-local.md`（新）、`docs/README.md`、`docs/architecture/overview.md`、`docs/tasks/README.md`、`packages/sync/src/{engine,reconcile,docs-sync,outbox,engine.reset.test}.ts`、`apps/web/src/hooks/useSync.ts`、`apps/web/src/app/{useAppSession,syncChrome,syncChrome.test}.ts`、`apps/web/src/App.tsx`、`apps/web/src/types.ts`、`apps/web/src/api/{api,syncTransport.test}.ts`、`apps/web/src/components/shell/{TopBar.tsx,TopBar.test.ts}`、`apps/web/src/components/settings/{SettingsSyncConnect,SettingsSyncConnected,SettingsRail}.tsx`、`apps/web/src/views/SettingsView.tsx`、`apps/web/src/design/{copy,syncCopy,syncCopy.test,settingsCopy,settingsCopy.test}.ts`、`e2e/sync-simplify.spec.ts`、`CHANGELOG.md`、本卡。

## 规模 / 风险

约 27 文件 / 约 750 行。风险：同步重置路径与快照失败重试的状态机边界（已由 `engine.reset.test.ts` 覆盖）；`resetPending` 为引擎实例内标记，若快照中途失败后用户直接刷新页面，本地数据仍完整保留但云端已删的干净副本可能残留到下次重置；前端 `sessionExpired` 以 `fetchMe` 成功 / 重新登录 / 关闭同步 / 换服务器清除。

## 规模说明

- 为何不拆：本次是同一个用户目标「让同步不再像会丢数据 / 会静默停住」的闭环——引擎侧重置保留与对账是数据安全前提，传输层转发 `entities` / `docsAfter` 是对账不误删文档的前提，`sessionExpired` 与进度反馈让用户看得见同步状态与下一步；拆开会留下「数据安全了但界面仍显示仅本机」或「对账开启但文档请求仍缺参数」的半成品风险。跨 `packages/sync` 与 `apps/web` 两个模块，但文件均为小改或新增单一职责小文件（`reconcile.ts`、`syncChrome.ts`、测试）。
- 回滚顺序：① 先回滚 `packages/sync/src/{engine,docs-sync,reconcile,outbox}.ts` 与 `engine.reset.test.ts`（恢复重置清空旧行为，不影响协议 / 数据）；② 再回滚 `apps/web/src/api/api.ts` 与 `syncTransport.test.ts`（注意：若保留对账而回滚此步，会误删文档，二者必须同批）；③ 最后回滚 web 登录失效 / 进度 / 设置页文案与 `e2e/sync-simplify.spec.ts`。
- 每步验证：引擎步跑 `pnpm --filter @note/sync exec vitest run`；传输与外壳步跑对应 web 单测 + `pnpm check`；收尾跑 `pnpm verify`、`pnpm test:sync`、专项 E2E 与 `ui:audit home settings`。

## 实际改动与偏差

- 发现并修复：`apps/web/src/api/api.ts` 的 `httpTransport` / `makeTransport` 此前丢弃 `SyncTransport.sync` 的 `entities` 与 `snapshot` 的 `opts`（`kbAfter` / `docsAfter`），导致 Web/桌面端文档域快照与增量拉取未向服务端请求 `kb` / `doc`；在重置对账删除「云端已不存在」副本前必须修复，否则会误删本地干净文档。已补 `syncTransport.test.ts` 覆盖。
- 拆分 / 整理：`pendingCount` 从 `engine.ts` 移到 `outbox.ts` 并由 engine 再导出（保持 `engine.ts` ≤ 600 行）；同步外壳拼接抽到 `app/syncChrome.ts`（保持 `App.tsx` 行数不增）；文档对账逻辑放 `reconcile.ts`。
- 偏差：未修改 `docs/spec/v3.0` 规格与 `styles/settings/sync.css`（复用既有 `settings-alert` / `settings-card-note` / `notice-banner` 与 `.btn-line.btn-sm`，无新增样式）；未跑 `pnpm verify:full` 全量 E2E / 视觉快照，UI 以专项截图 + `ui:audit home settings` + 受影响/新增 E2E 取证；`docs/spec` 如需回写 6.5/6.6 重置语义，按 A2 流程另行批准提交。
