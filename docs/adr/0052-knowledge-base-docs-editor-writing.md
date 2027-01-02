# ADR-0052 · 编辑器选型与保真契约、写作模式与本机历史

状态：采纳（2026-12-24，M65-04）；2026-12-26 由 ADR-0057 修订：下划线、字体颜色、背景颜色进入编辑 schema 支持子集（内联 HTML 白名单），不再是源码降级语法。
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
知识库文档既要「所见即所得」的长文编辑，又坚持 **Markdown 源为唯一事实源**：往返编辑不得丢格式或静默改写未触及的原文。编辑器方案会引入一批新的运行时依赖，属于需人工批准的红线项。同时长文写作需要安静、不打扰输入法/选区/手动滚动的写作模式（专注 / 打字机 / 段落聚焦）、查找替换、本机版本历史与结构操作可撤销。完整交互规则见 `docs/design/knowledge-base-docs.md` §3、§8、§10–§11 与 `docs/design/knowledge-base-docs-experience.md` §4–§6。

## 决策
- **编辑器选型**：**Milkdown 核心**（ProseMirror + remark/mdast，`@milkdown/react`）+ 自绘 UI（`apps/web/src/components/docs/`，文案/令牌全部走本仓库系统）+ **CodeMirror 6** 源码模式；阅读与编辑器共享 `unified/remark` 生态，减少两套解析差异。**不引** Crepe 整套 UI（含 Vue、体积大、观感与文案不可控）；不选 Vditor（Lute 以 HTML/DOM 为中心、内置 UI 与 CDN）、TipTap 官方 Markdown（往返保真不足）、BlockNote（块 JSON 存储违背 Markdown 唯一事实源）、`markdown-it`/`marked` 字符串渲染栈。
- **保真契约（硬约束）**：① 打开文档不编辑就关闭/切路由/切模式 → 不写文档行、源字节不变；② 未触及的原文块由 `preserveSource` 原样回写，被编辑块内允许规范化，编辑块外字节不动；③ 编辑器 schema 不支持的语法（原始 HTML、复杂表格、引用定义、未支持指令）不静默丢弃——阅读按纯文本/源码降级，编辑检测到即提示并默认停留源码模式；④ 固定 golden 语料（CommonMark 节选 + GFM 表格/任务/脚注 + 引用链接/定义 + 数学 + 图片 + 自定义 scheme + 提示块 + 混排缩进）断言 0 编辑字节一致、单点编辑 diff 限定；语料不过不得默认启用 WYSIWYG，降级为源码默认；⑤ 源码模式一键可用，与 WYSIWYG 共用同一自动保存通道与同一 `content` 事实源。
- **新增运行时依赖（人工批准清单，精确版本收敛 `pnpm-workspace.yaml` 的 `catalog` 并由 `apps/web` 显式声明）**：`@milkdown/*` 核心与常用插件（ProseMirror 系）、`@codemirror/*`（源码模式）、`unified` / `remark-parse` / `remark-gfm` / `remark-math` / `remark-rehype` 等 remark 生态、`lowlight`（按语言动态加载）；KaTeX 仅 P1 数学节点按需（不进 P0 依赖闭包）；不新增 Rust/Worker/`packages/core` 运行时依赖。先做独立 spike 分支实测 chunk 体积、往返保真与 Worker 无影响，再把精确版本写入 catalog 并锁定本 ADR 的验收数字。
- **体积与懒加载门**：首屏 JS 200KB / CSS 15KB 不变；`verify:budget` 断言 manifest 入口闭包不含 DocsView、渲染器、编辑器、KaTeX/Mermaid；路由 chunk 目标（spike 实测后在 `verify:budget` 锁定，阈值调整须人工批准）：知识库路由首进（DocsView + 阅读器 + `docs.css`）JS ≤ 220KB gzip、CSS ≤ 12KB gzip；编辑器按需 chunk（Milkdown 核心 + 自绘 UI + CodeMirror）≤ 450KB gzip；额外语言 ≤ 15KB gzip/个。
- **自动保存与同步节奏**：编辑事件只改内存文档模型；**400ms 防抖**写本地库（同事务更新 `docs`、`docs_fts`、按需 `doc_history`、`pending_mutations`），失焦/切路由/页面隐藏/退出编辑立即 flush；首次打开未编辑不写盘；同步 2s 防抖 / 持久输入最长 15s / 立即 flush；全程无「保存成功/同步成功」Toast（E9）。
- **写作模式（仅文档页生效，三开关互相独立、可叠加）**：专注模式 `⌘.`（Win `Ctrl+Shift+Enter`；不记忆、离开文档自动退出；收起侧栏/大纲/顶栏按钮，只留正文与等高空条，鼠标进入空条 0.4s 显示退出按钮；Esc 顺序先浮层/菜单 → 专注 → 退出编辑）；打字机模式 `⌃⌘T`（Win `Alt+Shift+T`；全局偏好；当前行对准正文中线，点击只放光标不滚、下一次按键再居中，拖选/有选区/IME 组字不居中，滚轮手滚后不拉回，结尾留半屏、开头不留白，阅读态不生效，reduced-motion 直接到位）；段落聚焦 `⌘⇧F`（Win `Ctrl+Shift+F`；默认关、全局偏好；非当前段/块降为 `--docs-dim` 且 ≥4.5:1，不靠低透明度；选中文字或滚动时暂停变淡）。
- **快捷键与作用域**：全局键仍只有 `useShortcuts.ts` 的 `⌘K` 搜索、`⌘N` / `⌘/` 新笔记、`⌘,` 设置——**`⌘/` 不用于快捷键一览**（速查放「设置 › 快捷键」）；文档内键 `⌘F` 查找 / `⌘⌥F` 替换（全部替换一步撤销，正则 P2）、`⌘K` 链接浮层（编辑态拦截冒泡，其它视图仍是全局搜索）、`E` 进入编辑（不提供双击进编辑）、`⌘Enter` 完成回阅读；键盘规则写成纯函数 `domain/docs/keys.ts`（IME 组合态全部让出），`e2e` 回归首页 `⌘K`/`⌘F`/`⌘/` 行为不变。
- **本机版本历史（P1 UI，快照写入 P0）**：`doc_history` 每篇 30 条且单篇累计 ≤2MB；进入编辑写首条基线，此后每次落库（400ms 防抖后）最多一条、60s 内覆盖最近一条、与上一条内容相同不新增、超限丢最旧并对 10 条以前做「每 10 条留 1」稀疏化；「更多 → 历史版本」抽屉就地显示段落级 diff（`--diff-add`/`--diff-del` 浅深过对比度）、可命名、一键恢复（旧版本仍在，恢复后可再撤销）、复制此版本；diff 为 `domain/docs/historyDiff.ts` 按行+段两级 LCS 纯函数，不引第三方 diff 依赖；仅本机，不同步/不入导出备份/FTS。
- **树与排序体验**：树移动/重命名/排序/置顶后 6s 内可撤销（树焦点 `⌘Z` 与正文编辑撤销分栈）；拖拽悬停有子文档节点 500ms 自动展开并滚入可见；每库排序偏好（手动 / 标题 / 最近更新 / 创建时间）存 `local_meta`，默认手动，仅手动模式写 `sort_order`。

## 备选与否决理由
- 仅 CodeMirror 6 源码/分屏：字节级无损最稳、体积最小，但达不到所见即所得；**保留为降级路线**（golden 语料不通过时默认启用），不作为主路线。
- TipTap 3 / Vditor / Crepe / BlockNote：往返保真、体积、许可或存储模型不满足（见上）；否决。
- 跟随 Quiet 的可改键位与自定义主题/CSS：与现有快捷键占用、设计令牌体系冲突，且扩大测试面；否决（键位固定，视觉只走「纸 · 墨 · 金」）。
- 引入 `jsdiff` 等差异库或服务端历史：一个纯函数即可覆盖段落级 diff，服务端历史已被 ADR-0050 否决；否决。

## 兼容性与后果
- **新增运行时依赖需人工批准**（本 ADR 即批准记录；具体精确版本与体积数字在 spike 后写入 catalog 并回填本 ADR 的验收记录）。依赖只进 `apps/web` 懒加载 chunk，`packages/core`/`sync`/`local-db`/Worker/Rust 不新增依赖，首屏零增量。
- 数据模型无需变更（`doc_history`/`local_meta` 已在 ADR-0050 的本地 v7 中）；同步协议不受编辑器影响。
- 文档快捷键只在 `#/docs/...` 路由与编辑态生效并拦截冒泡，不破坏全局 `⌘K`/`⌘N`/`⌘/`/`⌘,` 与 `⌘F` 浏览器查找；写作模式状态（专注不记忆、打字机/段落聚焦存本机）不进同步与备份。

## 验收与回滚
- M67-01 / M68-02 / M68-04 / M68-05：golden 语料全绿（0 编辑字节不变、单点 diff 限定）且「打开不编辑不写盘」；写作模式逐条规则单测/E2E（点击不滚、选区/IME 不居中、滚轮不拉回、专注不记忆）、开启段落聚焦后 axe 仍 0 serious/critical；查找替换与快捷键冲突回归；`pnpm verify` 全绿且 chunk 预算写回 ADR/报告。
- 回滚：关闭 WYSIWYG 默认走 CodeMirror 6 源码模式，可卸载编辑器/渲染依赖而不影响 Markdown 数据与同步；写作模式各自独立开关，可单独关闭。