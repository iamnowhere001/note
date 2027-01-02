# 任务卡索引与模板

> 何时读我：每次开工前，先按 [`../architecture/task-execution-flow.md`](../architecture/task-execution-flow.md) 定档（S / M / L），M / L 在这里找当前任务卡；新卡复制本模板，≤ 80 行 / ≤ 1.5k tokens。
> 规则：S 快线不建卡（见流程文档）；M / L 一卡 = 一会话 = 一个主提交；L 卡必须先写「拆解与依赖」并在收尾前填「验收证据」（缺了 `close-card` 会拒绝）。完成后在卡尾追加「实际改动与偏差」三行、更新本表状态，并由 `pnpm close-card` 自动移入 `archive/`（活区只留进行中 / 搁置卡，≤ 3 张）。

## 当前任务（活区，≤ 3 张）

| 卡 | 内容 | 状态 |
|---|---|---|
| [M200-01](archive/M200-01-p0-redundancy-cleanup.md) | P0 冗余清理：Android 设置平台判定、复制链接统一、更新横幅与桌面菜单去重 | 已完成 |
| [M199-01](archive/M199-01-pwa-install-offline.md) | Web 端 PWA 收口：iOS 安装引导、启动图与离线轻提示 | 已完成 |
| [M196-01](archive/M196-01-sync-reliability.md) | 三端同步可靠性：请求超时、失败指数退避、Android / 桌面生命周期触发与错误反馈 | 已完成 |
| [M197-01](archive/M197-01-mobile-sync-ux.md) | 移动端同步连接与反馈：连接链接优先、剪贴板粘贴、顶栏入口与下拉同步 | 已完成 |
| [M198-01](archive/M198-01-remove-backup-nudge.md) | 移除同步页重复的「备一份恢复文件」提示（与「备份与迁移」导出重复） | 已完成 |
| [M175-01](archive/M175-01-ai-visibility.md) | 设置 › 智能顶部状态卡、配置后试用引导、用量月度摘要与自填单价估算、软提醒 | 已完成 |
| [M175-02](archive/M175-02-related-lessons.md) | 卡片相关笔记弹窗追加「相关的讲次」：复用 bridge 打分反向取 Top 1–2 讲 | 已完成 |
| [M175-03](archive/M175-03-doc-templates.md) | 空白文档 4 个静态模板（决策记录 / 读书笔记 / 项目复盘 / 周记） | 已完成 |
| [M195-01](archive/M195-01-android-bottom-compose-sheet.md) | Android 底部输入浮层：参考 flomo 移动端重做输入面板样式与交互（浮层 + 遮罩、无标题、单行工具 + 圆形发送键、补全贴底） | 已完成 |
| [M193-01](archive/M193-01-android-mobile-deep-polish.md) | Android 移动端体验深度打磨：输入面板手势闭环、卡片菜单避让视口、触控命中补齐 | 已完成 |
| [M194-01](archive/M194-01-walk-e2e-stale-time-assertion.md) | 修复随机漫步 E2E 对卡片时间格式的过时断言（M192-01 后既有失败） | 已完成 |
| [M192-01](archive/M192-01-three-client-design-polish.md) | 三端产品设计细节打磨：卡片时间精简、去重复入口与文案、触控目标对齐 44px | 已完成 |
| [M191-01](archive/M191-01-visual-snapshot-date-drift.md) | 修复日期相关视觉快照漂移：首页侧栏 12 周记录节律随当天日期滚动（`home-mobile-light`） | 已完成 |
| [M190-01](archive/M190-01-agent-iteration-review-optimize.md) | 对照 agent-iteration.md 的审视优化：证据门硬熔断、清理成本自报死规则、ADR 复审基线 | 已完成 |
| [M189-01](archive/M189-01-agent-iteration-2027.md) | Agent 协作与可持续迭代架构（2027）重构：基于 13 天迭代证据的批判性修订与四层架构 | 已完成 |
| [M188-01](archive/M188-01-android-adaptation-polish.md) | Android 横屏 / 宽屏适配与触屏细节打磨：宽屏保持手机骨架、矮视口面板收紧、安全区补全、长按不选中 | 已完成 |
| [M187-01](archive/M187-01-android-mobile-polish.md) | Android 移动端体验精修：全屏搜索、输入面板底栏与下滑收起、卡片时间与页头留白 | 已完成 |
| [M185-06](archive/M185-06-android-release.md) | Android 发布闭环（C4）：签名发布 CI、草稿 Release 追加、versionCode 校验、并入 `pnpm release` 与小米安装指引 | 已完成 |
| [M185-05](archive/M185-05-android-system-integration.md) | Android 系统集成（C3）：分享 intent、静态快捷方式、每日回顾通知、外链与 GitHub 更新检查 | 已完成 |
| [M186-01](archive/M186-01-android-performance.md) | Android 极致性能优化：冷启动降载、卡片离屏跳过布局与懒测溢出、insets 按帧合并、首帧底色/字体预写 | 已完成 |
| [M185-03](archive/M185-03-android-runtime-sync.md) | Android 运行时能力层 + 同步接入（C1）：平台能力表、桌面 hook 门控、MediaStore 导出、设备名与文案 | 已完成 |
| [M185-04](archive/M185-04-android-mobile-shell.md) | Android 手机骨架（C2）：底部输入坞 + 全屏输入面板 + 抽屉移动化 + 返回键分级栈 + insets/haptics | 已完成 |
| [M185-02](archive/M185-02-android-safe-area.md) | Android 真机安全区修复：edge-to-edge insets 桥、`--inset-*` 变量与设置页顶部留白 | 已完成 |
| [M185-01](archive/M185-01-android-shell.md) | Android 空壳跑通：apps/mobile 独立 Tauri 2 移动壳、本地库命令与 APK 构建 | 已完成 |
| [M184-01](archive/M184-01-page-switch-continuity.md) | 页面切换手感深度优化：交叉淡出转场、同页筛选免重挂、地图复开缓存、滚动记忆与冷分块反馈 | 已完成 |
| [M182-01](archive/M182-01-ai-config-multi-models.md) | 设置 › 智能：AI 增强（可选）更名 AI 配置，支持保存多个模型并切换 | 已完成 |
| [M183-01](archive/M183-01-walk-remove-tag-scope.md) | 随机漫步去掉页头标签范围下拉，候选池恒为全部未删笔记 | 已完成 |
| [M181-01](archive/M181-01-recall-five-entries.md) | 回看改回侧栏「回看」组五项入口，移除回看台单入口与时间镜头条 | 已完成 |
| [M180-01](archive/M180-01-sync-settings-experience.md) | 同步设置已登录页体验优化：设备清单降噪、账号状态可读、文案去行话 | 已完成 |
| [M179-01](archive/M179-01-sync-trust-safety.md) | 同步信任与数据安全优化：重置不丢本地改动、登录失效显式提示、分阶段进度 | 已完成 |
| [M178-01](archive/M178-01-icon-system.md) | 图标系统审查与设计优化：统一 24 网格 / 1.75 描边、重绘薄弱图标、合并重复包、收束尺寸阶梯并加守卫 | 已完成 |
| [M177-01](archive/M177-01-flow-verification-scope.md) | 任务执行流程验证裁剪落地：`pnpm verify:scoped` 按 git diff 跳过无关质量门步骤 + `pnpm screenshot --changed` 按 diff 选截图场景 | 已完成 |
| [M176-01](archive/M176-01-trash-in-settings.md) | 回收站并入设置 › 数据：笔记、知识库与文档共用一处回收，侧栏不再单列 | 已完成 |
| [M173-03](archive/M173-03-search-second-path.md) | 搜索零结果「翻一张旧笺」+ 标签 / 主题 chips（提案 E · W1） | 已完成 |
| [M173-07](archive/M173-07-doc-content-300k.md) | 知识库文档正文上限提到 30 万字、单张图片上限提到 10MB | 已完成 |
| [M173-02](archive/M173-02-composer-entry.md) | 输入台生活入口：今日一问芯片 + 空态导入直链 + manifest 快捷方式 + 能力可用时语音按钮（W1） | 已完成 |
| [M173-06](archive/M173-06-question-inbox.md) | 问句信箱：每日回顾页头下可收起的未答问题栏（卡里 / 批注 / 周记 / 今日一问），点一句写回应（提案 D · W1） | 已完成 |
| [M174-01](archive/M174-01-recall-hub-adr.md) | 决策卡：回看台与一级导航四组收敛（ADR-0065）+ 规格同步 | 已完成 |
| [M174-02](archive/M174-02-sidebar-four-groups.md) | 侧栏一级导航收敛为四组（记录 / 回看 / 书写 / 思考），分组可折叠（ADR-0065） | 已完成 |
| [M174-03](archive/M174-03-recall-hub-lens.md) | 回看台：五个回看页共用时间镜头条，侧栏「回看」收敛为单入口（ADR-0065） | 已完成 |
| [M173-05](archive/M173-05-desk-note.md) | 首页「桌边旧笺」：输入台下方一张旧卡，读一读 / 写一句 / 换一张 / 收起今日 + 设置开关（提案 B · W1） | 已完成 |
| [M173-04](archive/M173-04-review-reason.md) | 回顾有据：卡片「来由行」与完成页「重遇 / 回应 / 问题」关系小结（提案 D · W1） | 已完成 |
| [M172-03](archive/M172-03-stats-look-first.md) | 统计叙事调整：回看首屏、今日签「写 / 看」双面、连续 / 成长降权 | 已完成 |
| [M172-02](archive/M172-02-local-progress-backup.md) | 本机进度（学习 / 回顾 / 问句 / 漫步）随导出与备份，且不进同步 | 已完成 |
| [M172-01](archive/M172-01-doc-card-bridge.md) | 卡片与文档互生：doc: 回链渲染、文档「摘成卡片」、空白文档「从卡片起文」 | 已完成 |
| [M171-01](archive/M171-01-q5-real-env-check.md) | Q5 真实环境验账第一份记录：本机 `verify:full --bench` 实测 + R2/真机/7 天网络待用户环境清单 | 已完成 |
| [M170-01](archive/M170-01-cost-ledger.md) | 任务卡成本自报台账（E3）：卡头「成本自报：轮次 / 返工 / 模型」软提示；`pnpm metrics` 成本台账 + 最贵 3 类卡；AGENTS 模型分层 | 已完成 |
| [M169-01](archive/M169-01-ui-audit.md) | UI 体验机检骨架（Q2）：`pnpm ui:audit <路由…>` 两视口输出 axe serious/critical、横向溢出（错误）与命中区 / reduced-motion（提示）；`ui-checklist.md` / `commands.md` / `AGENTS.md` 接入 | 已完成 |
| [M168-01](archive/M168-01-design-long-docs.md) | design 长文瘦身：知识库 / 大模型批注设计文档的历史落地计划、开放问题与对照表移入 `docs/archive/*-history.md`，两篇均 ≤ 450 行 | 已完成 |
| [M167-01](archive/M167-01-copy-feature-split.md) | copy 文案按 feature 重组：review/weekly 键抽到 `reviewCopy.ts`，搜索/标签模板抽到 `searchCopy.ts`，`copy.ts` 汇入再导出 | 已完成 |
| [M166-01](archive/M166-01-e2e-affected.md) | E2E 受影响用例选择（E2）：`pnpm test:e2e:affected` 由 diff 映射到 spec + 冒烟（critical-path / a11y），`--list` 只列不跑 | 已完成 |
| [M165-01](archive/M165-01-adr-review.md) | ADR 复审机制（G4）：ADR 头部 `复审：YYYY-MM（触发：…）` / `保护：路径`；`pnpm adr:review` 输出到期 / 90 天未改 / 保护文件热点清单到 `.metrics/adr-review.md` | 已完成 |
| [M164-01](archive/M164-01-prettier-changed.md) | Prettier 改动文件检查：钩子查暂存改动文件（新增 / 原干净文件被改乱时拦截，存量脏文件跳过）；`pnpm format:changed` | 已完成 |
| [M163-01](archive/M163-01-doc-review-archive.md) | 文档复核标记：活文档内联 `最近复核：YYYY-MM`；`docs/design/official-site.md` 归档改链；`docs:budget` 列缺复核 / 超 6 个月未复核 | 已完成 |
| [M162-01](archive/M162-01-escape-loop.md) | 逃逸闭环：`fix` 提交需带回归测试或 `无需回归:` 说明；`metrics` 输出逃逸清单（是否带回归测试）；卡模板加逃逸闭环 | 已完成 |
| [M161-01](archive/M161-01-big-card-note.md) | 大卡说明：模板增「规模说明」，预估 > 25 文件或 > 1500 行缺三段时 `close-card` 拒绝；`metrics` 输出大卡清单 | 已完成 |
| [M160-01](archive/M160-01-doc-budget-archive.md) | 文档预算归档瘦身：6 篇旧设计 / 审计移入 `docs/archive/`、活文档 ≤ 5800 行、`pnpm docs:budget`、≥ 90% 禁上调规则 | 已完成 |
| [M159-01](archive/M159-01-deviation-ledger-weekly.md) | 偏差账本与周报：`--force` 自动记账 + 未清零 ≥ 2 阻塞收尾 + `--clear-deviation`；`metrics` 偏差账本 / S 快线段 / `--week` 周报 | 已完成 |
| [M158-01](archive/M158-01-evidence-gate-soft.md) | 证据门软记录与止红进 CI：`verify:full` 写 `.metrics/gate.json`、`close-card` 软提示、`experience.spec.ts` 进 CI 子集、红即停 | 已完成 |
| [M157-01](archive/M157-01-commit-attribution-a2.md) | 提交归因与 A2 审批痕迹：feat/fix/perf/refactor 需带卡号或 `[S]`；`scripts/verify/*` 与 `docs/spec/*` 改动需 `A2-approved:` | 已完成 |
| [M156-01](archive/M156-01-release-flow-reliability.md) | 发版流程可靠性：发布资产默认固定 macOS arm64（与宿主架构无关）、preflight 多 run CI 判定与等待、分支与 tag 原子推送、官网 release:sync 提示 | 已完成 |
| [M155-01](archive/M155-01-site-experience-design.md) | 官网产品体验优化：立场条「作者手记」、新增「别册 · 思维工具」区块（九板块目录纸 + 在线入口）、导航第 4 项、取舍引导句、中文眉题与页脚署名 | 已完成（验收未勾 1 项） |
| [M154-01](archive/M154-01-usability-polish.md) | 功能视角体验打磨：输入台 `⌘Enter` 不被补全吞、回顾回应聚焦、搜索浮层空闲预取、空文档开始写入口、回收站一键恢复、截图脚本选择器 | 已完成 |
| [M151-01](archive/M151-01-color-a-glyph-and-block-align.md) | 字体颜色 A 字形色块 + 段落 / 标题对齐（左 / 中 / 右 / 两端，`⌘⇧L/E/R/J`，块尾隐藏标记，ADR-0063） | 已完成 |
| [M153-01](archive/M153-01-doc-link-edit.md) | 文档链接编辑：编辑态链接浮条（地址 + 编辑 / 取消链接 / 打开）与「文本 + 链接」双字段弹层 | 已完成 |
| [M152-01](archive/M152-01-app-copy-deep-review.md) | 应用文案深度审查与精修：错字 / 重复 / 过期能力范围 / 格式统一，同步单测与 E2E 断言 | 已完成（验收未勾 1 项） |
| [M150-01](archive/M150-01-release-bilingual-assets.md) | GitHub Release 中英双语说明 + 资产规范化命名（macOS / Windows）+ 英文 README | 已完成 |
| [M149-01](archive/M149-01-first-screen-budget-margin.md) | 首屏预算余量：搜索浮层懒加载（239.8→236.1 KB），文档分组片段预计算 | 已完成 |
| [M148-01](archive/M148-01-docs-fts-search.md) | 文档全文搜索接入搜索浮层：`docs_fts` 查询、文档分组、1–2 字可搜与筛选语法隐藏（ADR-0050） | 已完成 |
| [M147-01](archive/M147-01-security-headers-error-boundary.md) | 安全响应头 / CSP（主题脚本外移）与全局渲染 ErrorBoundary | 已完成 |
| [M146-01](archive/M146-01-login-rate-limit.md) | 登录失败按 IP 限流（15 分钟 10 次）+ PBKDF2 迭代决策落 ADR-0062 + SECURITY.md 回写现行实现 | 已完成 |
| [M145-01](archive/M145-01-docs-backup-export.md) | 知识库与文档纳入导出 ZIP、每周 R2 逻辑备份、`backup:restore` 与导入 / 清空文案（ADR-0061） | 已完成 |
| [M144-01](archive/M144-01-release-network-resilience.md) | 发版网络韧性：系统代理自动探测、网络调用超时与瞬时重试、失败阶段耗时可观测 | 已完成 |
| [M143-01](archive/M143-01-desktop-viewport-adaptation.md) | 桌面分辨率适配：三档版心令牌、弹窗矮视口兜底、多视口 E2E 守卫 | 已完成 |
| [M142-01](archive/M142-01-reader-return-e2e.md) | 阅读页脉络回接、首页三栏带与思维工具全链路 E2E / 首屏预算收口 | 已完成 |
| [M141-01](archive/M141-01-bookend-atlas.md) | 卷首 / 尾声拆解：逐章导航、原生模块、九板块关联与总表 | 已完成 |
| [M140-02](archive/M140-02-atlas-overview-map.md) | 九板块总图：4×2 板块 + 6 基石基座 + 卷首/尾声门 + 右栏详情 | 已完成 |
| [M140-01](archive/M140-01-section-atlas-layout.md) | 板块脉络页「左图右读」重做：骨架、读法、接线与移动层条 | 已完成 |
| [M139-02](archive/M139-02-atlas-data-worldview.md) | 01 基本世界观并入统一脉络与九板块双向关系数据 | 已完成 |
| [M139-01](archive/M139-01-atlas-naming-entry.md) | 思维工具脉络命名与首页入口统一（九板块同一套「板块脉络」入口） | 已完成 |
| [M138-01](archive/M138-01-map-layout.md) | 认知地图总览版式重排：地形为主、旁白收口、高地一览通栏索引 | 已完成 |
| [M137-01](archive/M137-01-ci-gate.md) | CI 门禁归位（rust 平台门控、windows clippy、Linux e2e 稳定子集）+ 桌面壳 cargo clippy/test 进本地 verify | 已完成 |
| [M137-02](archive/M137-02-release-draft-flow.md) | 发布双阶段 draft-first：草稿 Release → Windows 构建等待 → 双平台核对转正；HEAD CI 门禁、doctor 版本判等与验收 | 已完成 |
| [M136-01](archive/M136-01-code-review-dedupe.md) | 代码审查：领域共享存储 / JSON 提取 / 周记内核，剪贴板与 AI 状态行组件，多选复用，死代码清理 | 已完成 |
| [M135-01](archive/M135-01-ai-request-stop.md) | AI 请求中可停止（11 入口）：停止等待、后台照常记用量写缓存、重试优先命中缓存（ADR-0060） | 已完成 |
| [M134-01](archive/M134-01-first-run-hint.md) | 首启轻引导：直接聚焦输入框 + 输入台下方一行可关闭轻提示（本机记忆，不写用户数据） | 已完成 |
| [M133-01](archive/M133-01-live-doc-files-50.md) | 活文档文件数预算 30 → 50（用户明确批准）；行数上限仍 7200 | 已完成 |
| [M132-01](archive/M132-01-ai-error-state-align.md) | AI 错误态对齐：文档四面板错误行改 `role=status`、通用 invalid_output 文案中立化、本周一页显示真实失败原因 | 已完成 |
| [M131-01](archive/M131-01-map-insight-preview.md) | 地图解读补首次发送预览（每设备一次，确认才发）与错误行「再试一次」 | 已完成 |
| [M130-01](archive/M130-01-settings-copy-ia-fix.md) | 设置文案收口：数据区「缓存」→「存储与缓存」、智能区「AI 缓存与用量 / AI 结果缓存」、导入导出脚注补云端备份互指 | 已完成 |
| [M129-01](archive/M129-01-live-doc-budget-7200.md) | 活文档总量行数预算 5600 → 7200（用户明确批准）；文件数上限仍 30 | 已完成 |
| [M128-01](archive/M128-01-settings-ia-audit.md) | 设置信息架构审计：4 组 10 区现状、同名混淆与死参数等差异、后续低风险收口建议（只审计不改行为） | 已完成 |
| [M127-01](archive/M127-01-ai-shell-audit.md) | AI 交互壳审计：11 任务 × 7 维度带证据矩阵，分清已对齐与真实差异，给后续卡建议（不改行为） | 已完成 |
| [M125-01](archive/M125-01-search-recent-remove.md) | 搜索「最近搜索」单条移除：词条旁移除按钮 + 纯函数 + 键盘 / 触屏可达 | 已完成 |
| [M124-01](archive/M124-01-brand-logo-refresh.md) | 应用标志焕新：墨玉底大纸页（金折角 + 金句点），适配 Web PWA / 桌面端 icns·ico·托盘 / 官网字标·favicon·og | 已完成 |
| [M123-01](archive/M123-01-empty-state-recovery.md) | 空态出口与搜索零结果恢复：搜索零结果给放宽 / 写一张 / 清空，回顾 / 周回顾 / 漫步空态给「去写一条」或「看全部」，触屏关搜索显示「关闭」 | 已完成 |
| [M122-01](archive/M122-01-readme-github-homepage.md) | GitHub 项目主页 README 改版：官网入口置顶、五个时刻真实截图、守住发版重写结构 | 已完成 |
| [M121-01](archive/M121-01-site-motion-polish.md) | 官网动效与交互细节打磨：首屏成组落位、纸面指针微倾、滚动揭示、索引金线与当前导航、FAQ/路线图/移动菜单细节 | 已完成 |
| [M120-01](archive/M120-01-official-site.md) | note. 官网（Astro 静态站）：P0 演示素材、P1 全部页面与移动端、P2 交互/SEO/a11y/Cloudflare Pages 上线 | 已完成 |
| [M110-01](archive/M110-01-app-copy-review-polish.md) | 应用文案审查与收敛优化：去重隐私说明、统一「点击」、清理零引用文案键 | 已完成 |
| [M103-03](archive/M103-03-windows-download-copy.md) | Windows 下载入口文案与 README 安装说明（双平台下载段 + 发版脚本同步） | 已完成（验收未勾 1 项） |
| [M103-02](archive/M103-02-windows-runtime-adaptation.md) | Windows 桌面端运行时适配：单实例/深链（ADR-0059）、导出路径与系统集成、菜单托盘、前端平台文案 | 已完成（验收未勾 6 项） |
| [M108-01](archive/M108-01-tools-deep-review-polish.md) | 思维工具深度审查与体验打磨：网格面板原地展开、99 讲目录检索、阅读进度线与文末已读、来源回链、地基/脉络已读联动 | 已完成 |
| [M109-01](archive/M109-01-editor-toolbar-tooltips.md) | 文档选区浮条提示优化：自绘气泡显示动作名 + 平台键帽（⌘ / Ctrl）+ Markdown 语法示例 | 已完成 |
| [M107-01](archive/M107-01-recall-pages-visual-unification.md) | 回看五页视觉一致性精炼：统一受光纸面 / 分段控件 / 区块标题 / 空态与完成圆标，修统计吸顶目录遮挡、地图移动端溢出、漫步最近几程裁切与回顾焦点态 | 已完成 |
| [M106-02](archive/M106-02-kb-doc-full-bleed-paper.md) | 知识库文档页整页一纸到底：知识库工作区铺满窗口白纸，去独立白卡片 / 描边 / 圆角，左栏发丝分隔线贯穿整页 | 已完成 |
| [M106-01](archive/M106-01-doc-head-icon-inline.md) | 文档页标题图标与标题同行（有图标时在左对齐首行；无图标时「添加图标」浮在上方不占行） | 已完成 |
| [M105-02](archive/M105-02-ai-copy-and-doc-ai-style.md) | 全应用 AI 文案统一（「大模型」→「AI」等）+ 文档选区浮条 / AI 改写浮层 / 旁注抽屉样式优化 | 已完成 |
| [M105-01](archive/M105-01-settings-general-merge-review.md) | 设置 › 通用 去掉桌面客户端下载，每日回顾并入通用页内分章（旧深链 `#/settings/review` 落通用） | 已完成 |
| [M104-10](archive/M104-10-weekly-page-map-next.md) | 回顾・本周一页 + 地图解读 2.0：周回顾可把一周收成一页（关键词 ≤3 + 三条要点 + 一个问题，缓存 `note.weekly.page.v1.*`，预览确认后存卡）；地图解读加「可以接着写」2 条（可选字段，兼容旧缓存） | 已完成 |
| [M104-09](archive/M104-09-llm-related-pick-tag-suggest.md) | 联想・相关挑选 + 标签建议：相关右栏 top 8 → ≤3 条 + 理由（缓存 `note.related.ai.v1.*`）；标签建议仅已有标签、点 chip 才加且可撤销 | 已完成 |
| [M104-08](archive/M104-08-doc-ai-draft-polish-insert.md) | 文档 AI 起草：选区润色 / 改写（四动作 + diff 预览确认后替换）+ 要点抽屉插入文末 | 已完成 |
| [M104-07](archive/M104-07-doc-ai-digest-qa.md) | 文档 AI 只读②：文档要点（3–5 条要点 + `note.doc.ai.v1.*.digest` 缓存）+ 文档问答（本机切块 top 3、可点引用 chip、依据不足固定句） | 已完成 |
| [M104-06](archive/M104-06-doc-ai-selection.md) | 文档选区问 AI：阅读 / 编辑选区浮条 + 旁注抽屉（解释 / 反问 / 找相关卡片本机召回）+ 缓存 `note.doc.ai.v1.*` | 已完成 |
| [M104-05](archive/M104-05-annotation-lens-weekly-v2.md) | 批注视角 + 周记批注 v2：换个视角（提问 / 盲点 / 行动 / 连接）与缓存 v3 分槽、周记 3 关键词 + 拉扯 + 一问 JSON 契约与缓存 v2 | 已完成 |
| [M104-04](archive/M104-04-llm-controls.md) | 设置 › 智能 功能开关 + 配置摘要态 + 缓存与用量：任务开关与入口门控、摘要 / 展开规则、分类型缓存统计与清除、本机用量账本（含调试桶） | 已完成 |
| [M104-03](archive/M104-03-llm-playground.md) | 设置 › 智能「大模型试一试」校样台：任务 chips、三来源素材、对开校样、展开全文、再跑 / 复制、调试记录、本次参数与移动端纵向 | 已完成 |
| [M104-02](archive/M104-02-llm-task-registry.md) | 大模型任务注册表与统一运行：现有四个任务迁入 `runLlmTask`，统一运行元信息（耗时 / usage / 缓存命中） | 已完成 |
| [M104-01](archive/M104-01-editor-inline-color-toolbar.md) | 编辑态选区浮条对齐飞书：下划线、字体颜色、背景颜色、配色面板与清除格式（内联 HTML 白名单，ADR-0057） | 已完成 |
| [M103-01](archive/M103-01-windows-build-release-pipeline.md) | Windows 桌面端构建与发布链路：GitHub Actions 构建 NSIS + latest.json 合并 + 本地演练脚本 | 已完成 |
| [M102-01](archive/M102-01-doc-export.md) | 文档与知识库 Markdown 导出：单篇菜单导出 + 知识库批量选择打包 ZIP（一篇一个 `.md`） | 已完成 |
| [M101-07](archive/M101-07-text-pipeline-fixtures.md) | 三套文本管线共享 fixtures：笔记富文本 / 文档阅读 / 编辑器支持门一致性语料 | 已完成 |
| [M101-06](archive/M101-06-style-docs-ratchet.md) | 样式与文档棘轮守卫：CSS 单文件上限 + 活文档总量预算 | 已完成 |
| [M101-05](archive/M101-05-split-app-root.md) | 拆分 App.tsx：派生数据 hook + 视口 / 浮层组件，App.tsx 收敛为组合根 | 已完成 |
| [M101-04](archive/M101-04-split-view-domain.md) | 拆分 `domain/notes/view.ts`：格式 / 文本派生 / 标签树 / 搜索四模块 + 稳定出口 | 已完成 |
| [M101-03](archive/M101-03-metrics-on-demand.md) | 度量日志下线入库快照，改为本地按需生成（`.metrics/agent-log.md`） | 已完成 |
| [M101-02](archive/M101-02-push-plan-shared-kernel.md) | 同步裁决共享基座归位：push-plan 共享类型 / 写语句辅助 + notes/docs 同场景矩阵 | 已完成 |
| [M101-01](archive/M101-01-rust-in-guards-and-ci.md) | Rust 纳入守卫与 CI：`.rs` 红线、quick 拆分、clippy/test | 已完成 |
| [M100-01](archive/M100-01-import-reset-keeps-schema-version.md) | 导入 / 清空本地库保留 schema 版本，重开不再退回空库 | 已完成 |
| [M100-02](archive/M100-02-startup-switch-craft.md) | 启动与切换手感收尾：LCP、启动占位、设置冷开、滚动复位与离线壳预缓存 | 已完成 |
| [M99-01](archive/M99-01-cjk-punct-emphasis.md) | 文档中文标点贴边加粗 / 斜体兼容（阅读与编辑一致） | 已完成 |
| [M98-02](archive/M98-02-section-atlas-rename-row-redesign.md) | 思维工具：板块「深读」改称「板块脉络」并重排首页入口行 | 已完成 |
| [M97-02](archive/M97-02-docs-outline-hierarchy.md) | 文档大纲对标语雀重排：四级标题入大纲、清晰层级缩进、左竖轨与头部图标 | 已完成 |
| [M98-01](archive/M98-01-remove-growth-extras.md) | 思维工具：移除成长战略 2 篇「延伸」与 extras 机制 | 已完成 |
| [M97-01](archive/M97-01-tools-kb-overview-redesign.md) | 思维工具首页按知识库总览风格重做：三列板块卡片 + 书签续读 + 网格/列表切换 | 已完成 |
| [M96-07](archive/M96-07-remove-live-notes-extra-and-images.md) | 思维工具：移除直播笔记延伸与全部配图 + 分批提交 | 已完成 |
| [M96-06](archive/M96-06-remove-thinking-framework-appendix.md) | 思维工具：移除《思考的框架》附录（数据 / 代码 / 静态内容 / 测试 / 文档） | 已完成 |
| [M96-03](archive/M96-03-section-atlas-growth-decision.md) | 02–09 只留正文 + 通用板块深读系统 + 02 成长战略 / 03 决策判断深读 | 已完成 |
| [M96-05](archive/M96-05-atlas-leader-evolution-meta.md) | 07 领导者 / 08 演化者 / 09 高观点：板块深读页与 02–09 收尾 | 已完成 |
| [M96-04](archive/M96-04-atlas-learning-money-society.md) | 04 学习教育 / 05 赚钱逻辑 / 06 参与者：板块深读页 | 已完成 |
| [M96-02](archive/M96-02-worldview-foundation.md) | 基本世界观：地基深读页 + 01 板块内嵌可折叠子类目 + 六讲只留正文 | 已完成 |
| [M96-01](archive/M96-01-thinking-tools-library.md) | 「探索利用」改版为「思维工具」：9 板块 99 讲静态武器库 + 九讲子类目 + 知识库式首页 | 已完成 |
| [M95-05](archive/M95-05-fade-bench-closeout.md) | 切换手感收尾：入场动画 120ms 纯淡入 + bench 知识库分层回归 + 消除入知识库占位闪屏 | 已完成 |
| [M95-04](archive/M95-04-docs-split-lazy-layers.md) | 知识库拆包与分层加载：docs.css 资产化 + 总览/知识库页/文档页/编辑器分级懒加载与空闲预热 | 已完成 |
| [M95-03](archive/M95-03-stats-split-defer.md) | 统计页拆包与延后渲染：ECharts 动态分块 + 视口内初始化 + 首屏外章节延迟挂载 | 已完成 |
| [M95-02](archive/M95-02-view-derived-cache.md) | 视图派生计算缓存与分钟时钟按天降噪：快照缓存、地图建图缓存、统计派生共用与 dayNow | 已完成 |
| [M95-01](archive/M95-01-switch-no-suspense-gate.md) | 页面切换去 Suspense 揭示节流：过渡更新 + 可预取视图 + 意图/空闲预取 | 已完成 |
| [M94-01](archive/M94-01-ui-craft-loop.md) | UI 交付闭环：自检清单、任务卡视觉字段与样式棘轮守卫（零散 px / !important / 裸 select） | 已完成 |
| [M93-01](archive/M93-01-editor-yuque-block-toolkit.md) | 编辑态语雀式块首胶囊（类型图标+六点柄）、完整块菜单与选区浮条样式菜单 | 已完成 |
| [M92-07](archive/M92-07-split-style-by-screen.md) | 样式大文件按屏拆分：docs.css 按屏、settings.css 按分区拆成子模块并保持产物不变 | 已完成 |
| [M92-06](archive/M92-06-split-large-components-batch1.md) | 大文件收敛第一批：UpdateIndicator / Sidebar / MemoCard 按职责拆分并掉出 400 行基线 | 已完成 |
| [M92-01](archive/M92-01-components-by-domain.md) | components 根目录按域归位：69 组件分域 + 引用更新 + 目录地图 + 根目录白名单守卫 | 已完成 |
| [M92-05](archive/M92-05-inline-confirm-unify.md) | 内联确认统一：设备撤销/去重/回收站文档共用 useInlineConfirm 与 SettingsInlineConfirm | 已完成 |
| [M92-04](archive/M92-04-async-resource-hook.md) | 异步资源 hook 统一（版本历史）与零引用 useSettingsList 清理 | 已完成 |
| [M92-03](archive/M92-03-menu-primitives.md) | 菜单原语统一：锚定菜单状态、浮层与菜单项样板收敛到 Menu.tsx | 已完成 |
| [M92-02](archive/M92-02-local-pref-factory.md) | 本地偏好存储工厂：收敛重复的 localStorage 与开关订阅样板 | 已完成 |
| [M91-01](archive/M91-01-kb-overview-ux-refine.md) | 知识库总览体验重构：书签式续读、内容线索卡片与紧凑分组收口 | 已完成 |
| [M90-01](archive/M90-01-selection-toolbar-style-menu.md) | 文档选区浮条：正文样式下拉可点击并按飞书文档风格重绘 | 已完成 |
| [M88-06](archive/M88-06-doc-edit-entry-shared-chrome.md) | 文档页编辑入口降摩擦与头部共享：点击正文进编辑、实时大纲与元信息 | 已完成 |
| [M88-05](archive/M88-05-editor-block-parity.md) | 编辑态块级对齐：提示块、代码块与表格 | 已完成 |
| [M88-04](archive/M88-04-editor-refs-and-links.md) | 编辑态引用与内链：卡片引用 / 嵌入、文档内链与斜杠插入 | 已完成 |
| [M88-03](archive/M88-03-editor-block-handle-drag.md) | 编辑态块首「+」手柄、块插入菜单与块级重排 | 已完成 |
| [M88-02](archive/M88-02-editor-contextual-tools.md) | 编辑态上下文工具：撤掉置顶常驻工具栏，选区浮条与顶栏承接命令 | 已完成 |
| [M87-01](archive/M87-01-kb-reading-layout-refine.md) | 知识库文档阅读页对标语雀重排：顶栏收口单行、标题占满正文列、嵌套折叠大纲去序号、正文节奏与编辑标题换行 | 已完成 |
| [M86-03](archive/M86-03-domain-shared-utils.md) | 领域层工具去重：hashText / truncate / isRecord 唯一实现与兼容导出 | 已完成 |
| [M86-02](archive/M86-02-shared-ui-small-components.md) | 界面小组件共享：SVG 包装、图片移除按钮与补全列表 | 已完成 |
| [M86-01](archive/M86-01-menu-submenus-shared-kernel.md) | 菜单子菜单共享内核：三个标签/页题菜单复用键盘与定位 | 已完成 |
| [M85-01](archive/M85-01-shortcuts-cheatsheet.md) | 快捷键速查重构：文档笔记快捷键补全、场景化检索、「按一下试试」与文档入口 | 已完成 |
| [M84-01](archive/M84-01-annotation-shared-kernel.md) | 大模型批注共享内核：单卡与周记复用存储与请求状态机 | 已完成 |
| [M82-01](archive/M82-01-dmg-adhoc-bundle-signing.md) | 桌面端 dmg 整包 ad-hoc 签名与发布校验（修「已损坏」与放行说明） | 已完成 |
| [M83-01](archive/M83-01-composer-edit-parity.md) | 输入台与编辑态正文同字（跟随阅读字体偏好）+ 富文本粘贴保留无序 / 有序列表 | 已完成 |
| [M80-02](archive/M80-02-sync-server-status-inline.md) | 同步设置页「服务器状态」直接展示：去掉「连接信息与用量」折叠 | 已完成 |
| [M81-01](archive/M81-01-composer-shared-submit.md) | 输入台与编辑态主行动键统一（主题色长条「记下」/ 图标方键「保存」）与共享输入壳 | 已完成 |
| [M80-01](archive/M80-01-sync-settings-layout.md) | 同步设置页布局重排：云同步总开关 → 账号 → 设备（含添加新设备）→ 云端备份（含恢复文件提示），更紧凑的页面节奏 | 已完成 |
| [M79-01](archive/M79-01-yuque-doc-header-icons.md) | 知识库文档页头部语雀化（两行头部/面包屑）与彩色圆角方块预设图标系统 | 已完成 |
| [M78-01](archive/M78-01-release-speedup.md) | 发版流程提速：E2E 生产预览多 worker 并行、质量门去重、桌面构建与 E2E 并发 | 已完成 |
| [M77-01](archive/M77-01-task-execution-flow.md) | 任务执行流程分档：S 快线 / M 标准 / L 复杂拆解与验收证据 | 已完成 |
| [M72-01](archive/M72-01-docs-db-index-and-cleanup.md) | 文档域数据库优化：服务端/本地索引重建与未命中索引清理、账号注销清理文档表、用量计入文档、本地文档历史写入热路径 | 已完成 |
| [M71-01](archive/M71-01-kb-p0-optimization.md) | 知识库体验优化 P0（参照语雀）：总览常用紧凑区、首页目录即首页、操作收口、⌘J、顶栏历史与常驻工具条 | 已完成 |
| [M71-02](archive/M71-02-kb-visual-polish.md) | 知识库页面像素级视觉优化（参照语雀）：去卡盒刊头、单张目录纸页、去盒左栏 | 已完成 |
| [M71-03](archive/M71-03-doc-page-ux-and-editor.md) | 知识库文档页整屏化、语雀式版式重排与编辑面板完善（图标工具条/撤销重做/删除线/任务清单/缩进/表格） | 已完成 |
| [M73-01](archive/M73-01-kb-import-markdown.md) | 知识库批量导入 Markdown：左栏「+」菜单（新建文档 / 导入 Markdown）、多文件一篇文档与逐文件跳过汇总 | 已完成 |
| [M74-01](archive/M74-01-docs-tree-drag-sort.md) | 文档树上下拖动排序：触摸长按拖动 + 任意排序模式落下固化顺序并切回手动 | 已完成 |
| [M75-01](archive/M75-01-kb-detail-polish.md) | 知识库细节打磨（对标语雀）：大纲序号与回顶、继续阅读与位置恢复、版式微调 | 已完成 |
| [M76-01](archive/M76-01-kb-reading-visual-upgrade.md) | 知识库阅读体验视觉升维（对标语雀）：白纸页、无衬线重标题、中性选中态、幽灵工具条 | 已完成 |
| [M88-01](archive/M88-01-doc-editor-polish.md) | 文档编辑器极致打磨：缺陷修复、剪贴板保真、浮层定位与写作手感 | 已完成 |
| [M69-01](archive/M69-01-stats-page-ux.md) | 记录统计页体验重构：纸面叙事、去重分层、年→月下钻合并与章节导航 | 已完成 |
| [M89-01](archive/M89-01-smart-settings-and-local-intel.md) | 设置「智能」极致打磨与本机智能能力升级 | 已完成 |
| [M68-05](archive/M68-05-docs-history.md) | 文档本机版本历史：抽屉列表、就地 diff、恢复/复制/命名/删除 | 已完成 |
| [M68-04](archive/M68-04-docs-writing-mode.md) | 文档写作模式：专注 / 打字机 / 段落聚焦（独立开关、偏好与快捷键） | 已完成 |
| [M68-03](archive/M68-03-docs-images-attachments.md) | 文档图片：粘贴/拖拽/选文件插入、上传失败重试、附件归属与 GC 扩展 | 已完成 |
| [M68-02](archive/M68-02-docs-editor.md) | 文档编辑器：Milkdown 所见即所得 + CodeMirror 源码模式、自动保存与降级、选区/斜杠/链接/查找替换 | 已完成 |
| [M68-01](archive/M68-01-docs-overview-tree.md) | 知识库总览与知识库页：路由入口、首页/目录/文档树（拖拽悬停展开/结构撤销/排序偏好）与回收站文档分组 | 已完成 |
| [M67-03](archive/M67-03-docs-paste-clipboard.md) | 富文本粘贴/复制管线：HTML→Markdown 白名单、超限降级提示、编辑器适配与复制三 MIME | 已完成（验收未勾 1 项） |
| [M67-02](archive/M67-02-docs-refs-outline-images.md) | 卡片引用/嵌入、文档内链与锚点、大纲滚动高亮、附件图片解析与缺失重试 | 已完成 |
| [M67-01](archive/M67-01-docs-reader-renderer.md) | 阅读渲染器：mdast 管线 + React 映射 + 代码高亮/复制/提示块/表格/图片/链接安全 + docs.css 基础排版 | 已完成（验收未勾 1 项） |
| [M66-03](archive/M66-03-web-docs-data-layer.md) | Web 文档数据层：store/docs store、hooks、outbox 接入、离线可写、本机历史与偏好 | 已完成 |
| [M66-02](archive/M66-02-kb-docs-sync-protocol.md) | 知识库文档同步：Worker 新实体、能力协商与 SyncEngine 接入 | 已完成 |
| [M66-01](archive/M66-01-kb-docs-schema-local-v7.md) | 知识库文档地基：服务端 0008 迁移、本地 v7 与共享 schema/限额 | 已完成 |
| [M65-04](archive/M65-04-kb-docs-editor-writing.md) | 决策卡：编辑器选型、保真契约与写作模式（ADR-0052） | 已完成 |
| [M65-03](archive/M65-03-kb-docs-render-paste.md) | 决策卡：文档渲染管线与粘贴/复制安全边界（ADR-0051） | 已完成 |
| [M65-02](archive/M65-02-kb-docs-data-sync.md) | 决策卡：知识库文档数据模型与同步协议（ADR-0050） | 已完成 |
| [M65-01](archive/M65-01-kb-docs-charter.md) | 决策卡：知识库文档为一等实体与粘贴规则修订（ADR-0049） | 已完成 |
| [M64-02](archive/M64-02-hook-adr-scan-and-limits.md) | 修复 commit-msg 钩子 ADR 扫描并放宽改动规模上限 | 已完成 |
| [M64-01](archive/M64-01-retire-api-token.md) | 下架连接令牌（个人 API Token 与开放接口） | 已完成 |
| [M63-01](archive/M63-01-sync-feedback-and-backlog.md) | 同步反馈与大批量积压加速 | 已完成 |
| [M61-01](archive/M61-01-sync-settings-plain.md) | 同步设置去技术化：note 账号主路径与折叠式账号安全 | 已完成 |
| [M62-04](archive/M62-04-walk-recent-trails-resume.md) | 漫步旧程回看与续走（R6 收尾一） | 已完成 |
| [M62-05](archive/M62-05-stats-recall-section.md) | 统计页「回看」分区（R9） | 已完成 |
| [M62-06](archive/M62-06-walk-write-back-and-annotation-cue.md) | 收步写卡与单卡批注并入边线索（R6 收尾二） | 已完成 |
| [M62-07](archive/M62-07-map-fallow-and-review-scope.md) | 地图荒高地标记与设为今天的回顾范围（R7 收尾） | 已完成 |
| [M62-08](archive/M62-08-question-ledger.md) | 问句台账（R8） | 已完成 |
| [M0-05](archive/M0-05-deploy-cpu.md) | wrangler 部署模板与真实免费账号 CPU 实测 | 已完成 |
| [M62-01](archive/M62-01-recall-events-and-review-feedback.md) | 回看回路第 1 波：口径对齐、回看事件账本与每日回顾反馈（R1–R3） | 已完成 |
| [M62-02](archive/M62-02-weekly-cover-and-lesson-bridge.md) | 回看回路第 2 波：每周重读覆盖优先、探索利用桥接语义召回与讲次标签（R4–R5） | 已完成 |
| [M62-03](archive/M62-03-walk-trails-and-map-window.md) | 回看回路第 3 波：漫步留痕与认知地图时间窗（R6–R7 起步） | 已完成 |
| [M24-01](M24-01-ui-acceptance-system.md) | Agent 自动化 UI 验收系统（统一入口 / 报告 / 布局性能稳定性） | 搁置（未开工；引用的 `docs/testing/` 不存在，验收系统改由治理方案 T1 双速门重立） |

## 下一步队列（待开始，存放于 `planned/`，不占活区 ≤ 3 张名额）

> 编辑器迭代序列（2026-12-25，M88-01 收尾后）：先上下文工具 → 块手柄 → 阅读态等价 → 再评估编辑入口合一；共用 `components/docs/editor/*`，按序串行。开工时把卡文件移入 `docs/tasks/` 根、在上表登记并从本节移除。

| 卡 | 内容 | 状态 / 开工前提 |
|---|---|---|


## 归档任务卡（已完成，保留作回归依据与决策追溯）

> 卡完成后由 `pnpm close-card` 自动移入 `archive/` 并把索引链接改到 `archive/<file>`；归档卡保留原验收清单与尾注，不再修改。

<details>
<summary>M0–M9（54 张）</summary>

| 卡 | 内容 | 状态 |
|---|---|---|
| [M0-01](archive/M0-01-foundation.md) | monorepo 骨架、共享契约与本地/服务端 schema | 已完成 |
| [M0-02](archive/M0-02-sync-slice.md) | 同步纵向切片：Worker API + 客户端状态机 + 双设备收敛 | 已完成 |
| [M0-03](archive/M0-03-web-slice.md) | Web 本地优先界面、搜索与体验守卫 | 已完成 |
| [M0-04](archive/M0-04-agent-infra.md) | Agent 上下文层、守卫脚本、ADR、开源门面 | 已完成 |
| [M0-06](archive/M0-06-local-db-contract.md) | sqlite-wasm OPFS sahpool 与 Rust LocalDb 契约骨架 | 已完成（WASM；Rust/跨浏览器实测未获取） |
| [M1-01](archive/M1-01-tag-tools.md) | 标签补全与重命名 / 合并 | 已完成 |
| [M1-02](archive/M1-02-local-search-fts.md) | 本地搜索接入 FTS（bigram + 精确后过滤） | 已完成 |
| [M1-03](archive/M1-03-export-import-zip.md) | 导出 ZIP / 导入 JSON（含 ZIP） | 已完成 |
| [M1-04](archive/M1-04-desktop-local-mode.md) | 桌面端本地模式（Tauri + Rust LocalDb） | 已完成（debug app 实测；release/dmg 未获取） |
| [M1-05](archive/M1-05-visual-system.md) | 视觉系统「纸 · 墨 · 金」与全界面精致化 | 已完成 |
| [M1-06](archive/M1-06-multi-level-tags.md) | 多级标签（侧栏层级树、父级聚合、面包屑与子标签导航） | 已完成 |
| [M1-07](archive/M1-07-tag-actions.md) | 标签操作（置顶、编辑名称/图标、移动到…、删除标签） | 已完成 |
| [M1-08](archive/M1-08-home-flomo-ux.md) | 主页面参考 flomo：独立卡片流、卡片「…」菜单、标签胶囊、顶栏搜索、标签页输入台 | 已完成 |
| [M1-09](archive/M1-09-sidebar-top-flomo.md) | 侧栏顶部参考 flomo：统计放大、12 周自然周热力与月份标签 | 已完成 |
| [M2-01](archive/M2-01-auth-security.md) | 鉴权全流程与安全边界 | 已完成 |
| [M2-02](archive/M2-02-sync-state-and-matrix.md) | 同步状态机对齐与 §6.7 场景矩阵 | 已完成 |
| [M2-03](archive/M2-03-weekly-backup-restore.md) | 客户端每周逻辑备份与 backup:restore 演练 | 已完成（R2 来源未实跑） |
| [M2-04](archive/M2-04-attachment-pipeline.md) | 附件 R2 流水线（客户端） | 已完成 |
| [M2-05](archive/M2-05-verify-and-docs.md) | M2 收敛验证与文档收尾 | 已完成（真机 GUI 双端未获取） |
| [M3-01](archive/M3-01-review-and-stats.md) | 每日回顾选卡/偏好/提醒、随机漫步与统计 | 已完成 |
| [M3-02](archive/M3-02-quick-capture.md) | 桌面快捷记录：托盘、全局快捷键、小窗、note:// 深链 | 已完成 |
| [M3-03](archive/M3-03-verify-and-docs.md) | M3 收敛验证与文档收尾 | 已完成 |
| [M4-01](archive/M4-01-flomo-import.md) | flomo HTML / ZIP 本地导入（解析、去重、预览、分批写入） | 已完成 |
| [M4-02](archive/M4-02-settings-redesign.md) | 设置页参考 flomo 双栏改造（分类导航 / 分组行 / 主题预览卡 / 快捷键速查） | 已完成 |
| [M4-03](archive/M4-03-visual-polish.md) | 视觉与交互精修（纸纹光晕、页头统一、卡片与输入台手感、细节动效） | 已完成 |
| [M4-04](archive/M4-04-macos-desktop-polish.md) | macOS 桌面端原生体验精修（中文菜单栏、Overlay 标题栏、托盘模板图标、窗口态记忆、快捷小窗手感、深链与访达显示） | 已完成 |
| [M4-05](archive/M4-05-tag-tree-polish.md) | 侧栏标签树细节精修（整行高亮、计数与「…」同位互换、子级引导线） | 已完成 |
| [M4-06](archive/M4-06-home-flomo-refine.md) | 主页面参考 flomo 精修（卡片标签行、完整时间、标签页面包屑与紧凑输入台） | 已完成 |
| [M4-07](archive/M4-07-settings-dialog-font.md) | 设置改为居中弹窗 + 字体设置（外观/字体/字号/行高下拉、实时预览、焦点管理与响应式） | 已完成 |
| [M5-01](archive/M5-01-measure-and-limits.md) | 真机实测冲刺：D1 查询数、真实账号 CPU 表、R2 恢复演练与国内网络 7 天记录 | 已完成 |
| [M5-02](archive/M5-02-desktop-remote-sync.md) | 桌面端远程同步：按 Worker origin 分库、服务器登录/测试连接、本地↔远程切换与首同步合并 | 已完成 |
| [M5-03](archive/M5-03-selfhost-and-deploy.md) | 自部署体验（BYOC 自己的服务器）：`selfhost`/`upgrade`/`doctor` 脚本、设置页部署向导、README | 已完成 |
| [M5-04](archive/M5-04-release-and-update.md) | 发布与更新：release dmg + 校验和、自签策略、版本号与 426 联动（updater/公证待拍板） | 已完成 |
| [M5-05](archive/M5-05-quality-gates-2.md) | 质量护栏 2.0：Playwright E2E、axe、视觉快照、2 万张搜索与 1 万张滚动基准 | 已完成 |
| [M5-06](archive/M5-06-cross-browser-quota.md) | 跨浏览器与配额：WebKit/Firefox OPFS 持久化、配额不足横幅与不丢已写数据 | 已完成 |
| [M5-07](archive/M5-07-wrap-up.md) | 收尾归位：README/ROADMAP/任务卡索引与文档登记，工作区干净 | 已完成 |
| [M6-01](archive/M6-01-quick-capture-media-shortcut.md) | 快捷小窗补图、剪贴板预填与全局快捷键自定义 | 已完成 |
| [M6-02](archive/M6-02-mobile-pwa.md) | 移动端 PWA：manifest/图标、离线壳、分享目标与安全区 | 已完成 |
| [M6-03](archive/M6-03-search-memory-pinyin.md) | 搜索记忆：最近搜索、拼音/首字母匹配、字段补全与排序切换 | 已完成 |
| [M6-04](archive/M6-04-topic-view.md) | 主题视图：保存搜索为侧栏入口（只读查询视图） | 已完成 |
| [M6-05](archive/M6-05-weekly-review.md) | 每周回顾：确定性周报页（本周卡片、活跃标签、热力片段与重读三张） | 已完成 |
| [M6-06](archive/M6-06-conflict-console.md) | 冲突副本处理台：并排对比、选左/选右/合并保存为新版本 | 已完成 |
| [M6-07](archive/M6-07-version-history-on-this-day.md) | 卡片版本历史界面（本机 30 条）+「那年今日」时间线轻提示与 `#/onthisday` | 已完成 |
| [M6-08](archive/M6-08-data-extras.md) | 数据小补：flomo 导入图片、回收站到期倒计时与二次确认、按标签导出 Markdown | 已完成 |
| [M7-01](archive/M7-01-related-notes.md) | 卡片联想：「想起另一张」（本机确定性向量，可一键关闭） | 已完成 |
| [M7-02](archive/M7-02-review-rhythm.md) | 回顾节律：久未回顾加权、轻度间隔与已回顾记录（仅本地） | 已完成 |
| [M7-03](archive/M7-03-personal-api-token.md) | 个人 API Token：capture 幂等限流与只读最近 N 条 | 已完成 |
| [M7-04](archive/M7-04-passkey.md) | 登录升级：Passkey（WebAuthn）免密登录（零新增依赖） | 已完成 |
| [M7-05](archive/M7-05-tray-review-status.md) | 菜单栏「今日是否已回顾」安静小标记（托盘） | 已完成 |
| [M7-06](archive/M7-06-voice-note.md) | 语音便签：按住说话 → 系统听写（本机）→ 纯文本卡片 | 已完成 |
| [M8-00](archive/M8-00-deploy-refresh.md) | M8 前置补账：刷新 `deploy/` 部署包与 README/ROADMAP 文档对账 | 已完成 |
| [M8-02](archive/M8-02-time-capsule.md) | 时间胶囊：协议 V2、`unlock_at` 全链路、到期前全读取面不可见 | 已完成 |
| [M9-01](archive/M9-01-engineering-refactor.md) | 工程整理：Web 分层目录、样式模块化、文档信息架构、守卫与 CI | 已完成 |
| [M9-02](archive/M9-02-visual-craft.md) | 视觉与交互再打磨：纸感受光、输入台与卡片手感、安静空态与微动效 | 已完成 |

</details>

<details>
<summary>M10–M19（13 张）</summary>

| 卡 | 内容 | 状态 |
|---|---|---|
| [M10-01](archive/M10-01-rich-text-mention.md) | 富文本轻标记与 @memo 提及（加粗/下划线/删除线/列表与卡片跳转） | 已完成 |
| [M11-01](archive/M11-01-performance.md) | Web 与 macOS 桌面端性能体验优化（快照复用、渐进时间线、桌面批量写入） | 已完成 |
| [M12-01](archive/M12-01-capture-experience-polish.md) | 对比参考后的记录、编辑、复查与移动体验修复 | 已完成 |
| [M12-02](archive/M12-02-experience-cohesion.md) | 全应用体验一致性精修（滚动复位、页头操作统一、卡片减噪、移动端设置与触屏目标） | 已完成 |
| [M12-03](archive/M12-03-release-flow.md) | 发版流程极速化：一条命令 `pnpm release`、并行质量门、复用 dist、幂等 GitHub Release | 已完成 |
| [M13-01](archive/M13-01-tag-bar-experience.md) | 标签栏体验升级：搜索、自定义排序弹窗、键盘导航与标签页操作菜单 | 已完成 |
| [M14-01](archive/M14-01-daily-review-experience.md) | 每日回顾体验升级：单张回顾舞台、进度与翻页、完成页与空态引导 | 已完成 |
| [M13-02](archive/M13-02-tag-tree-expand.md) | 多级标签展开/收起修复与交互优化（可折叠、箭头顶替 #、连续引导线、状态记忆） | 已完成 |
| [M15-01](archive/M15-01-heatmap-date-filter.md) | 热力日期筛选与交互打磨（悬浮提示、选中金环、日期路由、筛选条与空态、方向键导航） | 已完成 |
| [M16-01](archive/M16-01-settings-deep-optimize.md) | 设置板块功能梳理与深度优化（导航键盘与滚动复位、状态反馈、本地清空强提示、同源账号面板加载修复） | 已完成 |
| [M17-01](archive/M17-01-editor-polish.md) | 编辑器体验完善（标签实时着色、`---` 分割线、卡片编辑态统一工具与图片增删、非首屏视图按需加载） | 已完成 |
| [M18-01](archive/M18-01-engineering-quality-push.md) | 工程质量与开发效率优化（首屏预算余量、按需加载、分层守卫与侧栏对比度） | 已完成 |
| [M19-01](archive/M19-01-sync-devices-experience.md) | 同步与设备深度优化（状态检测/延迟、设备行内撤销与排序、备份历史、局部时钟与骨架加载） | 已完成 |

</details>

<details>
<summary>M20–M29（9 张）</summary>

| 卡 | 内容 | 状态 |
|---|---|---|
| [M20-01](archive/M20-01-code-perf-cleanup.md) | 代码深度优化（同步轮询零深拷贝、镜像克隆降本、搜索/标签热路径、Worker 鉴权合并查询与冗余清理） | 已完成 |
| [M21-01](archive/M21-01-stats-experience.md) | 统计模块体验完善（连续记录/单日最多/平均每条、按年与条数/字数趋势、月度日柱、时段/星期/字数分布、热力日期筛选） | 已完成 |
| [M22-01](archive/M22-01-weekly-review-experience.md) | 每周回顾体验深度优化（跨周回看与选周、深链、统计提示、热力日期跳转、重读/全部切换） | 已完成 |
| [M23-01](archive/M23-01-settings-transfer-storage.md) | 设置「数据」拆分为导入导出/缓存与体验深度优化（包预览、行内确认、存储概览、持久保护） | 已完成 |
| [M25-01](archive/M25-01-macos-update-experience.md) | macOS 应用内更新逻辑与产品体验极致优化（会话缓存/互斥/取消/超时、阶段与错误分类、状态机与横幅/关于页重做、发布说明入清单） | 已完成 |
| [M26-01](archive/M26-01-design-craft-daybook.md) | 视觉升维：「日帖」手账版式与纸感细节（日历撕页日签、日期报头、卡片纸片化、侧栏与输入台收敛） | 已完成 |
| [M27-01](archive/M27-01-tag-page-menu.md) | 标签页面包屑菜单：置顶/编辑标签图标/排序方式/笔记来源/多选笔记/导出/删除 | 已完成 |
| [M28-01](archive/M28-01-multiselect-ux.md) | 多选笔记体验优化（顶部计数头、左侧勾选与整卡点击、添加标签/复制/删除，去掉导出所选） | 已完成 |
| [M29-01](archive/M29-01-all-notes-category-filter.md) | 「全部笔记」改名与分类筛选（无标签 / 有图片 / 有链接，筛选条、面包屑与空态） | 已完成 |

</details>

<details>
<summary>M30–M39（10 张）</summary>

| 卡 | 内容 | 状态 |
|---|---|---|
| [M30-01](archive/M30-01-sidebar-row-toggle.md) | 侧栏展开/收起整行可点（「全部笔记」分类与标签树父标签） | 已完成 |
| [M31-01](archive/M31-01-inline-composer-tag-card-dblclick.md) | 标签页输入台当前标签内联进正文（同笔记 #标签 逻辑）+ 笔记卡片整卡双击进入编辑 | 已完成 |
| [M32-01](archive/M32-01-settings-local-smart.md) | 设置「本地智能」独立分类与体验优化（本机概览、可交互示例、开关即时生效、后续大模型增强落点） | 已完成 |
| [M33-01](archive/M33-01-update-topbar-indicator.md) | 桌面端更新提示改为顶栏按钮 + 弹层（长条收敛为状态按钮，点击查看进度与操作） | 已完成 |
| [M34-01](archive/M34-01-sync-settings-product.md) | 同步设置页产品化（云同步开关默认关、BYOC-only 布局、服务器卡片/空间/配对入口） | 已完成 |
| [M35-01](archive/M35-01-pair-link.md) | 一次性配对链接（`/pair` 落地页 + 设置页粘贴/生成，10 分钟一次有效） | 已完成 |
| [M36-01](archive/M36-01-single-page-setup.md) | 服务端单页 `/setup` 初始化 + 部署/升级/Agent 文档 + `recovery:owner` | 已完成 |
| [M37-01](archive/M37-01-sync-v3.md) | 同步协议 v3（快照首同步、changes 索引化与裁剪、批量原子裁决） | 已完成 |
| [M38-01](archive/M38-01-maintenance-cron.md) | 维护 Cron 化（`*/10` 定时清理 changes / 配对链接 / 回收站等） | 已完成 |
| [M39-01](archive/M39-01-auth-pbkdf2.md) | 认证简化：服务端 PBKDF2（CPU spike 后移除客户端 Argon2id） | 已完成 |

</details>

<details>
<summary>M40–M49（11 张）</summary>

| 卡 | 内容 | 状态 |
|---|---|---|
| [M40-01](archive/M40-01-learn-module.md) | 学习模块「学习 · 九讲」（三问地图、九讲讲义、学习体检、卡片桥接与写卡片、本地进度） | 已完成 |
| [M41-01](archive/M41-01-random-walk-serendipity.md) | 随机漫步升级：循迹 / 随缘双步法、可解释线索、收步小结与大模型向导接缝 | 已完成 |
| [M42-01](archive/M42-01-weekly-journal.md) | 每周回顾「一页周记」体验改版（周签首句、印章、四格批注、七日柱状节律、选周浮层） | 已完成 |
| [M43-01](archive/M43-01-cognitive-map.md) | 认知地图：等高线地形、金色高地与本机解读，预留大模型命名/解读接缝 | 已完成 |
| [M43-02](archive/M43-02-cognitive-map-nav-level.md) | 认知地图导航层级：与每日回顾平级的一级入口，独立路由 #/map | 已完成 |
| [M44-01](archive/M44-01-trash-purge.md) | 回收站：清空、单卡彻底删除（note.delete 物理删除）与删除时间 | 已完成 |
| [M45-01](archive/M45-01-account-security-ux.md) | 账号与安全交互精修：密码实时校验与明文切换、行内确认、新 Token 聚焦全选与复制降级 | 已完成 |
| [M46-01](archive/M46-01-spec-charter-ai.md) | 产品宪章与 AI 分层回写：v3.0 修订（富文本/认知地图/随机漫步接缝/学习九讲纳入，AI 三层策略）与 ADR-0030 追认 | 已完成 |
| [M47-01](archive/M47-01-note-dedupe.md) | 设置「笔记去重」：扫描重复导入的普通卡片、分组预览、移入回收站并支持撤销 | 已完成 |
| [M48-01](archive/M48-01-db-design-deep-optimization.md) | 数据库设计深度优化：按查询计划重建服务端/本地索引、GC 查询改写、跳过无变化的 FTS/标签重建 | 已完成 |
| [M49-01](archive/M49-01-engineering-config-optimization.md) | 工程配置与依赖治理深度优化：pnpm catalog 单一版本源、包自包含 devDeps、Turbo 缓存输入修正与 CI 缓存 | 已完成 |

</details>

<details>
<summary>M50–M60（16 张）</summary>

| 卡 | 内容 | 状态 |
|---|---|---|
| [M50-01](archive/M50-01-home-core-polish.md) | 主页面核心体验细节打磨（输入台粘贴/拖入图片、移动端紧凑输入台、平台键帽与字数、发送回顶反馈、回到顶部按钮、当前导航回顶、零计数弱化） | 已完成 |
| [M51-01](archive/M51-01-network-privacy-settings.md) | 设置「网络与隐私」：自动加载网络图片、自动检查更新开关与隐私边界说明 | 已完成 |
| [M52-01](archive/M52-01-settings-visual-polish.md) | 设置板块视觉细节优化（对齐主页面纸纹暖光、侧栏激活态、区块发丝线、纸卡与软控件） | 已完成 |
| [M53-01](archive/M53-01-llm-api-foundation.md) | 接入大语言模型 API：设置入口、OpenAI 兼容客户端基础能力与漫步/地图按需入口（ADR-0032） | 已完成 |
| [M54-01](archive/M54-01-annotation-kernel.md) | 「大模型批注」内核：提示词 v2、沉默哨兵、最小片段截断与缓存 v2（ADR-0033） | 已完成 |
| [M54-02](archive/M54-02-annotation-ui.md) | 页边朱批：批注组件、关于批注浮层、首次发送预览与漫步接入（ADR-0033） | 已完成 |
| [M55-01](archive/M55-01-annotation-card-entry.md) | 时间线卡片「…」菜单批注入口（请它批注 / 查看批注、卡片内展开、删卡清缓存；ADR-0033） | 已完成 |
| [M55-02](archive/M55-02-annotation-review-entry.md) | 每日回顾与每周回顾「重读三张」的按需批注入口（共享缓存；ADR-0033） | 已完成 |
| [M56-01](archive/M56-01-annotation-pair.md) | 相关笔记双栏「对读批注」（仅对读类、双卡各 ≤800、独立对读缓存；ADR-0033） | 已完成 |
| [M56-02](archive/M56-02-weekly-annotation.md) | 周记批注（L2）：跨卡「看见 + 一问」、独立提示词与周快照缓存（ADR-0034） | 已完成 |
| [M57-01](archive/M57-01-settings-import-export-experience.md) | 设置导入导出体验深度优化（备份预览校验、ZIP 图片恢复、覆盖/合并导入、上次导出详情、flomo 勾选/展开/进度/拖拽） | 已完成 |
| [M58-01](archive/M58-01-settings-platform.md) | 设置区分网页版与桌面客户端（平台标识、web 端下载 macOS 客户端引导、按环境差异化文案） | 已完成 |
| [M59-01](archive/M59-01-cognitive-map-polish.md) | 认知地图体验深度优化（命名清洗与去重、12 高地上限、牵引解读修复、触屏手势与缩放补偿、面板焦点/滚动、保存地形图 SVG） | 已完成 |
| [M60-01](archive/M60-01-sync-single-roundtrip.md) | 同步单往返：`POST /api/v1/sync`（P0，ADR-0035） | 已完成 |
| [M60-02](archive/M60-02-sync-outbox-planner.md) | 同步实现收敛：统一出站批次与裁决 handler 表（P1，ADR-0036） | 已完成 |
| [M60-03](archive/M60-03-attachment-missing.md) | 附件就绪合流：服务端 `missing` 回执（P2，ADR-0037） | 已完成 |

</details>

## 任务卡模板

```markdown
# M?-?? · <一句话标题>
档位：M / L
何时读我：实现/评审此卡时。上游：<设计文档章节>；依赖：<前置卡>。

## 目标
<可验收的增量，2–4 句。>

## 非目标
<明确不做什么，防止范围漂移。>

## 规模说明（大卡必填：预计 > 25 文件或 > 1500 行，或跨 ≥ 2 模块；非大卡删掉本节）
- 为何不拆：<拆开会破坏什么中间态，或同一职责为什么不能独立验证>
- 回滚顺序：<出问题先撤哪一步 / 哪个提交>
- 每步验证：<每步怎么证明没坏；大卡缺本节或留占位 close-card 会拒绝>

## 视觉目标（UI / 样式卡必填，非 UI 卡删掉本节；U1 视觉微调可只写「问题 + 改动前后对照」一句，U2 / U3 必填下列两项，见流程 §4）
- 参考图：<2–3 张对标产品同类页面截图 + 要抄的 3 个具体点；不写「要精致 / 有呼吸感」>
- 版式草图：<区块 → 层级 → 对齐与留白；或 1440×900 静态稿路径；大改先确认再写代码>

## 拆解与依赖（L 档必填）
| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |
|---|---|---|---|---|
| 1 | <单一子目标> | <路径> | <测试 / 命令> | — |

## 验收标准（可测，每条须能指向证据）
- [ ] <可执行断言/测试名/命令>
- [ ] <反例或边界>
- [ ] `pnpm verify` 全绿

## 验收证据（L 档必填）
- <验收项 → 测试名 / E2E 用例 / 截图（视口 + 主题 + 结论） / 命令结果；未取得写「未取得 + 原因」>

## 截图证据（UI / 样式卡必填，非 UI 卡删掉本节）
- <`pnpm screenshot <场景>` → 视口 + 主题 → 逐条写「看到什么」（按 docs/design/ui-checklist.md 10 条）→ 结论；未取得写「未取得 + 原因」>

## 涉及文件（预期）
<路径列表>

## 规模 / 风险
<预计文件数 / 行数；风险：…>

## 实际改动与偏差
（完成后追加 ≤ 3 行）

## 逃逸闭环
（合入后 7 天内若有 `fix` 提交引用本卡，补一行：现象 → 缺的验收 → 新增守卫 / 用例；没有就删掉本节）
```

## 决策卡（ADR / 宪章变更，先于实现提交）

> ADR 头部写 `复审：YYYY-MM（触发：…）`，可选 `保护：<路径…>`；每月跑 `pnpm adr:review` 生成 `.metrics/adr-review.md` 复审清单，逐条结论三选一：保留 / 更新 / 废弃。

> ADR 头部写 `复审：YYYY-MM（触发：…）`，可选 `保护：<路径…>`；每月跑 `pnpm adr:review` 生成 `.metrics/adr-review.md` 复审清单，逐条结论三选一：保留 / 更新 / 废弃。

> 触发：协议 / schema / 状态机语义、产品边界（v3.0 §1.1）、数据模型、新增运行时依赖。
> 规则：决策以 ADR 承载，**必须先于实现独立提交**（`docs(adr): 0038 <标题>`）；commit-msg 守卫会拒绝「新 ADR 与代码同 commit」「引用不存在的 ADR」「feat 改协议 / schema / 状态机却没引用已提交 ADR」。实现卡在「上游」里写 `ADR-0038`。

```markdown
# ADR-0038 · <决策一句话>
状态：提议 / 采纳（YYYY-MM-DD，卡号）

## 背景
<现状与代价，2–3 句。>

## 决策
<做什么、不做什么；是否改 v3.0 §1.1。>

## 备选与否决理由
<至少一条被否决的方案与原因。>

## 兼容性与后果
<表 / 迁移 / 协议版本 / 旧客户端 / 免费层 CPU / 首屏预算。>

## 验收与回滚
<怎么算成功；怎么撤。>
```

## 提交与尾注

- 提交信息：`<type>(<scope>): <一句话>`（feat | fix | perf | refactor | test | docs | chore | build）。`feat` / `fix` / `perf` / `refactor` 必须带 `M\d+-\d+` 卡号或 `[S]` 快线标记（S 档专用）；改动 `scripts/verify/*` 或 `docs/spec/*` 必须带 `A2-approved: <批准说明>`。
- 大卡（预计 > 25 文件或 > 1500 行，或跨 ≥ 2 模块）必须在卡内写「## 规模说明」（为何不拆 / 回滚顺序 / 每步验证），声明超阈值而缺失时 `close-card` 拒绝（`--force` 记偏差）；`pnpm metrics` 的「大卡清单」标出实际大卡带没带说明。
- 逃逸闭环：`fix` 提交必须带回归测试改动（`*.test.*` / `*.spec.*` / `e2e`），或在提交信息写明 `无需回归: <原因>`，否则 commit-msg 钩子拦截；卡合入后 7 天内有 `fix` 引用本卡号，就在卡内「## 逃逸闭环」补一行并每月对照 `pnpm metrics` 的「逃逸清单」清零。
- 完成后一条命令收尾：`pnpm close-card <卡ID> --summary "<实际改动与偏差，≤ 3 行>" --changelog "<用户可感知的一句话>"`（更新本表状态、追加卡尾注、在 `CHANGELOG.md` 顶部 Unreleased 追加一条用户语言条目；`--dry-run` 只预览）。验收清单未勾选会拒绝收尾，确需跳过用 `--force`（卡尾自动记偏差）；不写 CHANGELOG 用 `--no-changelog`。度量报告按需用 `pnpm metrics` 生成到 `.metrics/agent-log.md`（不入库），不要手填。
- `CHANGELOG.md` 只读写顶部 `## [Unreleased]`，不整读。
- 发现范围扩大：可逆、≤ 3 个文件且 ≤ 100 行的顺手改动，自行完成并写进「实际改动与偏差」；涉及红线（依赖 / 协议 / 数据模型 / 删改测试 / 不可逆操作）才追加 `## 发现` 并停下等确认。
