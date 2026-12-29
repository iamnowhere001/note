# note · Agent 协作开发与可持续迭代架构

> 何时读我：按标题定位使用本文件时（最近复核：2026-12）。

> 配套文档：《产品与技术方案 v3.0》（`docs/spec/Note-产品与技术方案-v3.0.md`）、`docs/archive/Note-方案审查意见-v2.md`（审查报告，历史归档）。
>
> **现状提示（2026-12-20）**：本文是 Agent 协作与仓库设计的**理念来源**（上下文分层、守卫、Token 效率、DoD）。下文 §2 的仓库树与部分路径是初始设想，仓库当前目录结构、分层与命令以 `docs/architecture/overview.md` 与 `docs/commands.md` 为准。
>
> 本文解决一个工程问题：**一个人 + 编码 Agent 长期迭代一个开源项目，如何同时保住质量、Token 效率、产品体验与可持续性。**
>
> 适用前提：任务由 Agent 执行、人做决策与验收；一次任务一个新会话；仓库同时面向外部贡献者。

---

## 0. 一页结论

Agent 时代的工程质量不靠「写得更仔细」，靠**三件可执行的东西**：

1. **仓库即上下文**：根 `AGENTS.md`（命令 + 红线 + 导航，≤ 150 行）→ 包 `AGENTS.md` → 任务卡（一卡一个可验收增量）→ `docs/` 按需加载，Agent 永远不需要读整个仓库。
2. **验证快于解释**：每条红线配一条自动化守卫（`pnpm verify` 一条命令、增量 ≤ 15s），Agent 靠运行结果自我纠错，不靠长 prompt。
3. **体验与架构写成测试**：三条不可妥协、文案、对比度、性能预算、同步 18 条矩阵、迁移与协议兼容，全部进 CI；靠「人记得」的约束迟早会退化。

Token 效率的本质不是少写文档，而是**少让 Agent 读无关上下文**：小文件、窄接口、任务卡隔离、报错自带下一步、不读生成物与 lockfile。

---

## 1. 八条原则

| # | 原则 | 落地方式 |
|---|---|---|
| P1 | **规范先行，任务卡驱动** | 先写/改规范或测试（红），再写最小实现（绿）；每个任务卡是独立会话的全部输入，不依赖上一轮对话记忆 |
| P2 | **仓库即上下文，渐进披露** | 根/包 `AGENTS.md` 只放导航、命令、红线；细节在 `docs/` 按链接进入；任何文档首行写「何时读我」 |
| P3 | **一条命令验证** | `pnpm verify` 聚合类型、lint、单测、契约、同步矩阵、UX 守卫、预算；CI 必过；报错附修复提示 |
| P4 | **小文件、深模块、纯核心** | 单文件 ≤ 600 行（测试文件豁免）、公共 API 走 `index.ts`；领域逻辑纯函数无 IO；同步是纯状态机；DB 两个实现共用契约测试 |
| P5 | **测试名即规格** | 测试用中文行为句命名（「推送途中再编辑时不清 dirty」），Agent 读测试就能理解规则，不必读实现 |
| P6 | **错误信息即提示** | 脚本/测试/Worker/校验错误统一格式：`现象 + 依据 + 下一步怎么做`（如「CONTRAST_FAIL: --line-strong 深色对 --surface 2.99:1 < 3:1；改用 tokens.ts 中 >=3.4:1 的色阶」） |
| P7 | **体验与红线可执行化** | 每个产品不变量对应一个自动化守卫（§5），不是口号；守卫失败视为功能回归 |
| P8 | **为变化而设计** | 本地迁移幂等且带测试；协议版本化（`/api/v1` + `X-Note-Protocol`）；重要决策写 ADR；P1/P2 能力用默认关闭的开关隔离 |

---

## 2. 仓库结构（v3.0 §5.4 的扩展）

```text
note/
├─ AGENTS.md                     # 根：命令、红线、导航（≤ 150 行 ≈ 2k tokens）
├─ README.md                     # 首屏：是什么、BYOC 单账号说明、30 秒跑起来（外部贡献者入口）
├─ CONTRIBUTING.md  SECURITY.md  CHANGELOG.md  LICENSE
├─ docs/
│  ├─ README.md                  # 文档索引（≤ 40 行；Agent 唯一文档入口）
│  ├─ design/                    # 方案 v3.0、审查意见 v2、本文件
│  ├─ product/invariants.md      # 体验不变量 + 状态文案表（§3.11 逐条对应）
│  ├─ adr/NNNN-*.md              # 架构决策记录（§7.2）
│  ├─ tasks/M0-01-*.md ...       # 任务卡（§3.3）；已完成卡保留作回归依据
│  ├─ runbooks/                  # selfhost、backup-restore、recovery:owner、故障排查
│  └─ metrics/agent-log-2026-12.md  # 2026-12-19 手工质量记录（历史）；机械指标由 pnpm metrics 按需生成到 .metrics/（不入库）
├─ apps/
│  ├─ desktop/  (AGENTS.md)      # Tauri 壳；src-tauri 的 actor、附件、Keychain、托盘、快捷键
│  ├─ web/      (AGENTS.md)      # React SPA + sqlite-wasm 主标签页 RPC
│  └─ worker/   (AGENTS.md)      # Hono API、D1 迁移、校验、R2 转存；P1 才有 DO 类
├─ packages/
│  ├─ core/     (AGENTS.md)      # 纯函数：标签、CJK bigram、夹紧、回顾、diff3、附件集合合并
│  ├─ db/       (AGENTS.md)      # schema/server、schema/local、迁移、仓库、类型
│  ├─ sync/     (AGENTS.md)      # 纯 TS 状态机、push/pull、退避（不依赖 DOM/Worker）
│  └─ ui/       (AGENTS.md)      # tokens.ts（单一来源）、copy.ts、组件、Tailwind preset
├─ tests/
│  ├─ fixtures/                  # 脱敏 flomo 样例、多设备同步场景（大文件只按需截取）
│  ├─ contract/                  # LocalDb（Rust / WASM）共用契约测试
│  ├─ e2e/                       # Playwright 关键路径
│  └─ ux/                        # 对比度、文案快照、状态截图、a11y、性能基准
├─ scripts/
│  ├─ selfhost/  recovery/       # 部署/升级/doctor；recovery:owner、backup:restore
│  └─ verify/                    # 对比度、bundle/CPU 预算、快照更新守卫
├─ .github/workflows/ci.yml  pull_request_template.md  ISSUE_TEMPLATE/
├─ wrangler.toml                 # 模板，不含账号资源 ID
└─ wrangler.selfhost.toml        # selfhost 生成，.gitignore
```

文件与命名约定：

- 单文件 ≤ 600 行（测试文件豁免），函数 ≤ 60 行；超限说明要拆分而不是加注释。生成物头部 `@generated`（`tokens.css`、迁移常量），**禁止手改、禁止 Agent 读取全文**。
- 符号名全仓唯一且可搜索（`buildSearchText`、`clampCreatedAt`、`applyPushResult`），不用 `utils`、`helpers`、`data` 之类的名字。
- `packages/core`、`packages/sync` 禁止 import DOM、Tauri、云 SDK；Worker 禁止 import 本地库实现。
- 依赖方向单向：`core ← db ← sync ← apps`，`ui ← apps`；用 lint 规则固定，禁止循环依赖。

---

## 3. 面向 Agent 的三层上下文

### 3.1 根 `AGENTS.md` 模板（随 M0 落地，之后由任务卡维护）

```markdown
# note · Agent 指南
一句话：本地优先、单账号、BYOC Cloudflare 免费层的卡片笔记。先读 docs/README.md 找到当前任务卡。

## 开工前
1. 读本文件 → 当前任务卡 docs/tasks/<card>.md → 对应包 AGENTS.md。不要读 lockfile、dist、fixtures 全文。
2. 复制任务卡验收清单到你的计划里；一次只做一张卡，不顺手改无关代码。

## 命令（必须全绿才算完成）
pnpm check          # 类型 + lint + 受影响包单测（增量 ≤ 15s）
pnpm test:contract  # LocalDb Rust/WASM 契约
pnpm test:sync      # §6.7 同步 18 场景 + bigram 对拍
pnpm test:worker    # D1 迁移、CAS、幂等、协议、免费层边界
pnpm test:e2e       # Playwright 关键路径
pnpm verify:ux      # 对比度、文案、状态截图、a11y
pnpm verify:budget  # bundle 体积、Worker CPU/查询数阈值
pnpm verify         # 以上全部；提交前必跑

## 红线（违反即打回，不接受"先这样"）
- 不把计算搬进 Worker：搜索、标签、备份打包、清理编排只在客户端；新增服务端计算要有 ADR。
- 不引入服务端 FTS / 标签表 / user_id 多租户字段；D1 表变更必须带迁移与迁移测试。
- 不改历史迁移文件；不手改 @generated；不加 `any`、`@ts-ignore`、`skip`/`skipIf`（需要跳过写 `fixme` + issue 号）。
- 新增运行时依赖：先在 PR 写明体积（KB）与 CPU 影响，默认拒绝。
- UI 不等网络：发送/编辑只依赖本地事务；新增异步状态必须有加载/空/错误/离线文案。
- 新文案先进 packages/ui/src/copy.ts，对照 docs/product/invariants.md 的状态表；不得硬编码中文在组件里。
- 颜色/字号/间距只从 packages/ui/src/tokens.ts 取；不得写裸色值。
- 协议、schema、状态机语义的改动：先写 ADR + 改测试，再改实现；旧客户端必须得到 426 或兼容。

## 何时停下来问人
新增依赖；产品范围变化；协议/数据模型变更；需要删除或放宽测试；发现文档与代码冲突。
```

### 3.2 包 `AGENTS.md` 模板（每包 ≤ 60 行）

```markdown
# packages/sync
职责：本地状态机、push/pull 编排、冲突应用、退避。不负责：网络传输（apps 注入 fetch）、UI、附件字节。
不变量：dirty=1 且 local_edit_seq 变化时绝不用服务端快照覆盖；pull 不推进 dirty 卡片的 server_rev；重试复用同一 mutationId。
入口：src/state.ts（状态机）、src/push.ts、src/pull.ts、src/apply.ts；规格：docs/design §6.3–6.8。
测试：pnpm --filter @note/sync test；回归：pnpm test:sync（18 场景，改动此包必跑）。
坑：Web 端只在主标签页运行同步循环；退避状态不落盘。
```

### 3.3 任务卡模板（`docs/tasks/<ID>-<slug>.md`）

```markdown
# M1-07 · 标签重命名（本地批量改写）
何时读我：实现/评审此卡时。上游：docs/design §3.10、§1；依赖：M1-03 标签解析完成。

## 目标
在设置页支持把标签 A 重命名为 B 或合并到 B：本地预览 → 确认 → 作为普通编辑分批推送，可中断续传。

## 非目标
不做服务端批量接口；不做跨设备同时重命名的自动合并（走普通冲突裁决）。

## 验收标准（可测）
- [ ] 预览列出受影响卡片数与前后差异，不写库；取消零写入。
- [ ] 每张卡片只改正文标签文本，created_at 不变，dirty=1，local_edit_seq+1。
- [ ] 中断（杀进程）后重开可继续，已完成卡片不重复推送。
- [ ] 单测：`renameTag` 处理 #a/b 与 #a/bc 不误伤；中英标点边界；重复标签只出现一次。
- [ ] E2E：20 张卡片全选重命名，push 每批 ≤3，最终另一台设备收敛。

## 涉及文件（预期）
packages/core/src/tags.ts、packages/db/.../notes.ts、apps/web/src/settings/、tests/e2e/tag-rename.spec.ts

## 估时 / 风险
≤ 1 个 Agent 工作轮（约 1–2h）；风险：长文卡片改写性能 → 先测 1 万张卡片场景。
```

规则：任务卡 ≤ 1.5k tokens；一张卡对应一个 commit/PR；完成后在卡尾追加「实际改动与偏差」三行，供后续查找。

---

## 4. Token 效率工程

### 4.1 上下文预算

| 对象 | 预算 | 说明 |
|---|---|---|
| 根 `AGENTS.md` | ≤ 150 行（约 2k tokens） | 只放每个任务都要知道的；会长大的内容下沉到 docs 链接 |
| 任务卡 | ≤ 80 行（约 1.5k tokens） | 目标/非目标/验收/涉及文件；是 Agent 的全部输入 |
| 单任务总输入 | 中位数 ≤ 30k tokens | 新会话 + 任务卡，不继承旧会话；超了说明卡太大或文件太大 |
| 单次任务输出 diff | 通常 ≤ 400 行 | 超过就该拆卡，便于评审与回滚 |
| 单文件 | ≤ 400 行 | 限制读文件成本，也迫使模块化 |

### 4.2 十个省 Token 的习惯

1. **一卡一会话**：完成后归档；不在长会话里连续做多张卡（上下文越长越贵也越容易漂移）。
2. **文档只写 Agent 猜不到的东西**：决策、约束、坑、命令；不复述代码能读懂的实现细节。
3. **宽度优先搜索**：先 `rg` 符号/测试名定位，再读命中片段；不整读大文件、不读 `fixtures/`、`dist/`、`pnpm-lock.yaml`。
4. **测试即规格**：行为规则的唯一权威是场景测试名 + 断言；文档只链接到测试文件。
5. **报错自带处方**：测试失败信息说清「期望、实际、改哪里」；禁止只抛 `AssertionError`。
6. **类型与 schema 驱动**：Zod schema 是 payload 的单一来源，派生类型；DB 列类型从迁移生成类型文件。
7. **纯函数核心**：不用起服务、开浏览器、查数据库就能测，反馈循环最短。
8. **生成物隔离**：tokens CSS、图标、迁移索引均生成并标注；Agent 不读不手改。
9. **fixture 小而准**：每个同步场景一个最小种子（3–5 张卡）；大样例只保留校验和与裁剪脚本。
10. **文档索引化**：`docs/README.md` 40 行内列出「主题 → 文件 → 何时读」；禁止孤儿文档。

### 4.3 反馈速度预算

| 命令 | 预算 | 手段 |
|---|---|---|
| `pnpm check`（增量） | ≤ 15s | Turborepo 缓存、只跑受影响包、TS 7 原生编译器 |
| `pnpm test:sync` | ≤ 60s | 内存 SQLite、场景级并行 |
| `pnpm verify`（全量） | ≤ 6 分钟 | 重测试放 CI 并行 job；本地按改动范围用 `verify:affected` |
| CI（PR） | ≤ 10 分钟 | 缓存 + 分层 job；超时视为失败 |

慢的反馈 = Agent 反复重跑 = Token 与时间双倍消耗；脚本速度本身是质量指标。

---

## 5. 极致产品体验的可执行守卫

体验不变量写进 `docs/product/invariants.md`，每条对应一个守卫；守卫在 CI 失败即阻断合并。

| # | 体验不变量 | 自动化守卫 | 失败示例 |
|---|---|---|---|
| E1 | 记录不被网络阻塞 | Playwright 断网/慢网 3G 用例：点发送后 100ms 内卡片出现；`apps/*` 中发送路径对网络模块的 import 由 lint 规则禁止 | 发送 handler 里 `await push()` |
| E2 | 内容不被静默丢弃 | `pnpm test:sync` 18 条矩阵 + 附件集合合并矩阵 + 清理后迟到写 | 回执覆盖更新过的本地编辑 |
| E3 | 暖金琥珀与对比度 | `tokens.ts` 生成 CSS；脚本计算所有前景/背景组合对比度（正文 ≥ 7、次要 ≥ 4.5、控件边界 ≥ 3） | 新加 `--line` 当输入框描边（1.2:1） |
| E4 | 文案说人话 | `copy.ts` 键全集与 §3.11 状态表快照比对；组件内禁止硬编码文案（lint） | 新增状态没有中文文案或显示错误码 |
| E5 | 键盘 / IME / 触屏可达 | Playwright：`⌘Enter`/`Ctrl+Enter` 发送、组合输入不触发、Esc 收起、Tab 焦点顺序、44px 点击区、卡片「…」菜单不依赖 hover | 移动端无法置顶 |
| E6 | 状态覆盖完整 | 视觉快照（浅/深 × 桌面/移动）覆盖：空时间线、离线、本地模式、同步中、首次同步、冲突提示、存储不足、协议过旧、备份过期、搜索为空 | 新状态裸样式或复用错误弹窗 |
| E7 | 快 | 基准测试（2 万张合成卡片）：中文 2 字搜索 < 100ms、本地写入到入库 < 50ms、热启动 < 800ms；预算超标即失败 | 新查询无索引导致 800ms |
| E8 | 无障碍 | axe 自动扫描无严重项；对比度同 E3；快捷小窗 role/焦点归还断言 | 弹层无 aria-modal |
| E9 | 不打扰 | 文案快照禁止 Toast/Modal 出现在「保存成功」「已同步」路径（清单检查） | 每次同步弹「同步成功」 |
| E10 | 可恢复 | 季度演练脚本化：`backup:restore` 到空实例并比对计数；E2E「导出→清空→导入」计数一致 | 导出漏附件元数据 |

视觉快照更新规则：Agent 可以运行 `pnpm verify:ux --update`，但 PR 必须逐一说明每张截图变化的原因；评审不看全部像素，只看「变化是否有意」。

---

## 6. Agent 开发工作流与质量闸门

### 6.1 单张任务卡的闭环

```text
选卡 → 读（AGENTS.md → 任务卡 → 包 AGENTS.md）→ 写/改失败测试（红）
     → 最小实现（绿）→ pnpm verify → 重构（保持绿）→ 更新任务卡尾注 + CHANGELOG
     → commit（Conventional Commits，一卡一提交）→ CI 绿 → 合入
```

- 人只做三件事：**选卡与拆卡、决策（ADR/问询）、验收体验**（真机走查 + 看截图差异）。
- Agent 未经任务卡授权不得改任务卡「非目标」之外的模块；发现需要扩大范围时，先在任务卡里追加一条「发现」并停下待确认。

### 6.2 Definition of Done（PR 模板逐条勾选）

- [ ] 任务卡验收清单全部勾选；测试先失败后通过（或在 PR 说明原因）
- [ ] `pnpm verify` 全绿；没有新增 `skip`/`any`/`@ts-ignore`
- [ ] 涉及数据：迁移 + 空库/上一版升级测试；涉及协议：`X-Note-Protocol` 兼容或 426 测试
- [ ] 涉及 Worker：`pnpm verify:budget` 通过（查询数、CPU 估算、bundle）；无新增服务端计算
- [ ] 涉及 UI：状态截图已更新并说明；对比度、文案、键盘用例通过；触屏可达
- [ ] 新增运行时依赖：已列体积与理由，或为零
- [ ] 任务卡尾注 + `CHANGELOG.md` 的 Unreleased 已更新；新决策有 ADR

### 6.3 Agent 常见失败模式与闸门

| 失败模式 | 闸门 |
|---|---|
| 范围漂移 / 顺手重构 | 一卡一会话；PR diff > 400 行或触及任务卡外目录时 CI 评论要求确认 |
| 幻觉 API / 用了旧版本写法 | lockfile 锁定 + 类型检查；包 `AGENTS.md` 写清关键 API 版本 |
| 改测试凑绿 / 删测试 | 禁止 `skip`/`only`；核心包覆盖率只升不降；评审检查测试改动是否与验收一致 |
| 假绿（只测快乐路径） | 任务卡强制「验收标准」含反例/边界；同步、搜索必须有故障注入或对拍 |
| 视觉退化 | 截图快照 + 对比度脚本 + 文案快照（§5） |
| 在长会话里遗忘约束 | 约束只写在 AGENTS.md/任务卡里，不靠对话记忆；每轮开工重读根 AGENTS.md |
| 偷改守卫阈值 | `scripts/verify/*` 与 `tests/ux/*` 的改动需人工批准（CODEOWNERS） |

---

## 7. 可持续迭代的项目架构

### 7.1 数据与协议演进

- **本地迁移**：手写 `.sql` 顺序编号，永不修改已发布文件；`PRAGMA user_version` 驱动；每个迁移有「空库 → 最新」「上一版 → 最新」两条测试；启动前自动留 `.bak`（保留 3 份）。
- **D1 迁移**：由 `selfhost:upgrade` 先取 Time Travel bookmark 再执行；迁移只增不改；风险迁移（重写表）必须附回滚脚本。
- **协议兼容**：`/api/v1/` 只增可选字段、不改既有字段语义；破坏性变更升 `/api/v2` 或提高 `minProtocol`（旧客户端 426）；payload 带 `schemaVersion`，客户端遇到更高版本降级为只读并提示升级。
- **状态机语义**：唯一实现在 `packages/sync`，由 §6.7 矩阵锁定；改语义 = 先改测试 + ADR。

### 7.2 ADR（`docs/adr/`）

模板：`标题 / 状态（提议·采纳·废弃） / 背景 / 决策 / 备选与为什么否 / 后果（含成本与风险）`。M0 先落盘 6 条已定决策，防止 Agent 以后「好心」推翻：

| ADR | 决策 |
|---|---|
| 0001 | P0 只用 Worker + D1 + R2；不引入 Durable Objects / Cron |
| 0002 | `changes` 追加式永不裁剪；`minCursor` 只为 P2 预留 |
| 0003 | 搜索只在本地，CJK bigram + 精确后过滤；服务端无派生数据 |
| 0004 | 每周逻辑备份由客户端生成并分片上传 R2 |
| 0005 | 桌面端本地模式；本地库按 `hash(workerOrigin)` 分库 |
| 0006 | 并发控制用 `note_revisions` 主键显式 CAS + 客户端 `server_rev/dirty/local_edit_seq` 状态机 |

### 7.3 开关、发布与回滚

- **Feature flag**：`packages/core/src/flags.ts` 集中声明（服务端下发可同步设置 + 本地覆盖）；P1 实时通知、P2 `minCursor` 压缩、flomo 导入解析器新版本都走默认关闭开关；上线两周无问题后删除开关代码（写进 M 阶段末尾任务卡）。
- **版本号**：应用 SemVer（`0.x` 阶段次版本表里程碑）；`protocol` 整数独立递增；`worker` 与 `desktop/web` 可独立发布。
- **发布**：`CHANGELOG.md`（Keep a Changelog 格式）；GitHub Release + 校验和；升级 runbook 写明回滚步骤。
- **可观测与容量**：`pnpm selfhost:doctor` 输出绑定状态、迁移版本、协议版本、D1 用量、备份新鲜度、最近同步错误；写进 `docs/runbooks/`。

### 7.4 开源协作（不破坏红线的外部贡献）

- `README.md` 首屏 30 秒讲清：是什么、每个人部署自己的 Cloudflare、免费层、`pnpm selfhost`；截图用真实界面。
- `CONTRIBUTING.md`：开发环境、`pnpm verify`、任务卡从哪找、外部 PR 也必须过 CI 与 DoD、红线条目直接引用根 `AGENTS.md`。
- Issue 模板：bug（版本、平台、诊断信息复制按钮内容、复现步骤）、功能提议（先回答「是否降低输入摩擦或提高回顾价值」）。
- `SECURITY.md`：漏洞私下报告；明确「客户端口令加固非 PAKE」的安全边界。
- 提交历史即产品日志：Conventional Commits + 一卡一提交，外部贡献者可读历史理解「为什么这样改」。

---

## 8. 度量：让「Agent 开发质量」可回看

机械指标（改动规模、单卡提交、验收勾选、7 天内 fix 引用）由 `pnpm metrics` 按需生成到 `.metrics/agent-log.md`（不入库）；token / 首轮通过 / 人工介入不逐卡手填，月度回顾需要时再补记。参考字段：

| 字段 | 用途 | 参考目标（前 3 个月） |
|---|---|---|
| 任务卡 ID / 轮次 | 追踪 | — |
| 总 token（输入+输出） | 发现过大的卡/文件 | 中位 ≤ 30k；> 80k 触发复盘 |
| `pnpm verify` 首轮通过 | 规范是否清晰 | ≥ 50% 且逐步上升 |
| 返工轮次（红→绿循环） | 反馈速度与卡粒度 | 中位 ≤ 3 |
| 人工介入原因 | 决策 vs 规范缺陷 | 规范缺陷当月改 AGENTS.md/任务卡模板 |
| 逃逸缺陷（合入后发现） | 守卫缺口 | 每月 ≤ 1，且当月补守卫 |
| `verify` 时长 / CI 时长 | 反馈速度 | 15s / ≤ 10 分钟 |

月度 15 分钟回顾：只回答三个问题——哪条红线是人工发现的（→ 补守卫）？哪类任务 token 超标（→ 拆卡或拆文件）？哪条文档超过 3 个月没人链接（→ 删或合并）？

---

## 9. M0 需要落地的 Agent 基建（并入 M0 的 4–6 天）

| 项 | 产出 | 验收 |
|---|---|---|
| 上下文层 | 根 `AGENTS.md`、`packages/core|db|sync|ui` 与 3 个 app 的 `AGENTS.md`、`docs/README.md` 索引 | 根 ≤ 150 行；索引 ≤ 40 行 |
| 任务卡 | 模板 + M0 拆成 5–8 张卡（骨架、部署脚本、CPU 实测、sahpool 实测、LocalDb 契约骨架、垂直切片） | 每张卡含可测验收与估时 |
| 验证脚本 | `pnpm check / test:contract / test:sync / test:worker / test:e2e / verify:ux / verify:budget / verify` | 空壳仓库上 `pnpm verify` 可运行并正确失败/通过 |
| UX 守卫 | `tokens.ts` → CSS、对比度脚本、`copy.ts` 与状态表快照骨架、截图快照骨架 | 故意改坏对比度能被 CI 抓到 |
| 决策固化 | ADR-0001 至 0006 | 6 个文件 |
| 开源门面 | README 首屏、CONTRIBUTING、PR 模板（DoD）、Issue 模板、CHANGELOG、SECURITY | 新访客 1 分钟知道怎么部署、怎么贡献 |
| 质量日志 | `docs/metrics/agent-log-2026-12.md` 历史手工记录 + `pnpm metrics` 按需报告 | — |

**M0 Agent 基建的最终验收（可以真的做一次）：** 开一个全新 Agent 会话，只给它仓库和一句「按任务卡 M0-02 实现，直到 `pnpm verify` 通过」，不加任何其他提示，它能在 15 分钟内跑起项目并交付通过 CI 的 M0-02。做不到，修上下文层，而不是加长 prompt。

---

## 10. 模板附录

### 10.1 ADR 模板

```markdown
# ADR-0007 · <决策标题>
状态：提议 | 采纳（2026-12-19）| 废弃（被 ADR-XXXX 取代）
复审：2027-03（触发：<协议 / 数据模型 / 相关范围变更时提前复审>）
保护：packages/sync/, apps/worker/src/   # 可选：所保护文件 / 目录；近 30 天改动 > 5 次会进月审清单
复审：2027-03（触发：<协议 / 数据模型 / 相关范围变更时提前复审>）
保护：packages/sync/, apps/worker/src/   # 可选：所保护文件 / 目录；近 30 天改动 > 5 次会进月审清单

## 背景
（触发问题、约束、相关事实与来源）

## 决策
（一句话可判定的规则 + 必要的边界）

## 备选与否决理由
- 方案 B：…（为什么不选，什么条件下重新考虑）

## 后果
（正面、负面、成本、需要同步修改的测试/文档/迁移）
```

### 10.2 PR 模板

```markdown
## 任务卡
Closes docs/tasks/M1-07-tag-rename.md

## 改了什么（≤ 3 条）
-

## 验收
- [ ] 任务卡验收清单已勾选
- [ ] pnpm verify 全绿；无 skip / any / @ts-ignore
- [ ] （UI）截图变化已说明；（Worker）verify:budget 通过；（数据）迁移测试通过
- [ ] 新增依赖：无 / 已说明（KB、CPU）
- [ ] CHANGELOG Unreleased 已更新；任务卡尾注已追加

## 截图 / 证据
（前后对比或测试输出摘要）
```

### 10.3 提交信息

```text
<type>(<scope>): <一句话>
type: feat | fix | perf | refactor | test | docs | chore | build
例：feat(sync): 推送途中再编辑时不覆盖本地并保持 dirty
    fix(search): CJK bigram 后过滤修正「睡眠障碍」误命中共现
```

---

## 11. 与 v3.0 的衔接（已同步进主文档）

- v3.0 §5.4 仓库树已加入 `AGENTS.md`、`docs/`、`tests/ux`、`scripts/verify`；M0 内容已含 Agent 基建与上方最终验收。
- v3.0 的 §6.7（同步 18 场景）、§8（性能与质量）、§9.1（里程碑）、§10（决策）分别是本文 `test:sync`、`verify:budget`、任务卡拆分与 ADR 的来源；两者以 v3.0 为准，本文只负责「怎么让 Agent 稳定地实现它们」。
