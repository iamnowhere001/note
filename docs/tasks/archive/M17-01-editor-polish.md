# M17-01 · 编辑器体验完善（标签实时着色、`---` 分割线、卡片编辑态统一工具与图片）

何时读我：实现/评审此卡时。上游：用户提供的 flomo 编辑器参考截图（第二张）、`docs/design/visual-system.md`、ADR-0021；依赖：M10-01、M12-01、M12-03。

## 目标

对照参考截图把编辑器补齐为完整、一致的富文本工作区：输入台与卡片编辑态的 `#标签` 实时着色；`---` 独占行成为分割线并在卡片正文渲染为分隔线；卡片编辑态底部工具栏与输入台同构（`# 标签`、`图片`、`Aa 格式`、`无序/有序列表`、`@ 提及`），编辑时可用标签补全、`@memo` 提及补全与增删图片；同时把非首屏视图改为按需加载，让首屏 JS/CSS 预算回到安全余量。

## 非目标

- 不改协议、SQLite schema、同步裁决与标签解析规则（`# 标签` 带空格仍是普通文本）；不引入 Markdown 全量、不做高亮/斜体/标题。
- 不新增运行时依赖；不改 11 个不变量色值；不改 `scripts/verify/*` 阈值。
- 不支持把图片插入正文中间（仍为卡片底部附件）；不改变时间胶囊/时间线布局。

## 验收标准（可测）

- [x] `parseRich('上\n---\n下')` 解析为 `flow / divider / flow`；`---` 允许首尾空白与 ≥3 个 `-`；`richToPlain` 保留 `---` 行；`richVisibleLength('---')` 为 3（`richText.test.ts`）。
- [x] 编辑器 DOM 往返：含分割线的内容 `fillEditor` → `serializeEditor` 原样还原（含前后行）；`<hr>` 也序列化为 `---`。
- [x] `RichContent` 把分割线渲染为 `.rich-divider`，不泄漏 `---` 文本；`Aa` 格式面板新增「分割线」按钮可在光标处插入 `---`。
- [x] 输入台与卡片编辑态内 `#标签` 通过 `CSS.highlights`（`rich-tag`）使用 `--accent` 着色；补全插入/提及插入/发送清空后高亮同步更新；无 Highlight API 时不报错。
- [x] 卡片编辑态底部工具栏含 `# 标签`、`图片`、`格式`、`无序列表`、`有序列表`、`@ 提及卡片`；`Aa` 切换常驻格式栏；`⌘Enter` 保存、`Esc` 取消、字数与超限提示保持。
- [x] 编辑态输入 `#` 触发标签补全、输入 `@` 触发提及补全且不出现当前卡片；选中补全后落库并在卡片上体现。
- [x] 编辑态图片：已移除/新增图片随保存写回 `attachmentIds`，卡片附件网格更新；取消不改库；处理中禁用保存；合计 ≤ 9 张。
- [x] 懒加载后路由切换/设置弹窗/历史弹窗行为不变；首屏资产 `dist/assets` 只剩入口 JS/CSS，`pnpm verify` 全绿（JS ≤ 200KB、CSS ≤ 15KB，阈值未改）。
- [x] 新增文案全部进 `copy.ts` 并纳入 `copy.test.ts` 必选键；浅/深色与 390px 移动端编辑态工具不横向溢出。

## 涉及文件（预期）

`apps/web/src/domain/rich/richText.ts`、`components/rich/{richDom.ts,RichEditor.tsx,RichContent.tsx,RichFormatBar.tsx,RichTools.tsx(新),RichCandidates.tsx(新)}`、`components/{Composer.tsx,MemoCard.tsx,MemoList.tsx,MemoEditFields.tsx(新),EditAttachments.tsx(新),Icon.tsx}`、`hooks/useComposerImages.ts`、`hooks/useNoteActions.ts`、`app/lazyViews.ts(新)`、`App.tsx`、`views/*`、`design/copy.ts`、`styles/{rich,cards,composer}.css`、`vite.config.ts`、`docs/adr/0021-*.md`（新）、`docs/design/visual-system.md`、`docs/README.md`、`docs/tasks/README.md`、本卡、单测与 e2e。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：contentEditable 选区/IME 与分割线往返、CSS Custom Highlight API 兼容性（不支持时静默回退）、首屏预算贴线（需靠真实代码分割腾出余量）、编辑态图片移除的注册表/同步细节。

## 实际改动与偏差



- 分割线：`RichBlock` 新增 `divider`，`DIVIDER_LINE_RE` 在 `parseRich` 最先匹配；`richToPlain` 保留 `---` 行；`richDom` 生成/序列化 `div[data-divider]`（兼容 `<hr>` → `---`）。编辑器插入改为块级方案（按光标所在顶层块在其后插入分割线与新空行 div），避免行内 `br` 光标归位导致二次键入落进分割线块；正文 `RichContent` 渲染 `<hr class="rich-divider">`。
- 标签实时着色：`richDom` 用 `CSS.highlights`（`rich-tag`）给编辑区非原子节点文本着色，模块级 `editorRoots` 注册/释放；无 Highlight API 时静默跳过（无 `any`）；`::highlight(rich-tag)` 使用 `--accent`。
- 统一工具栏：新增 `RichTools`（`# 标签`、可选图片、`Aa 格式`、无序/有序列表、`@ 提及`）供输入台 `Composer` 与卡片编辑态共用；`RichCandidateContext` 通过 `App` 注入标签与提及候选，`MemoEditFields` 传入 `excludeMentionId` 排除当前卡片；`RichFormatBar` 增加「分割线」按钮（`IconDivider`）。
- 卡片编辑态：从 `MemoCard` 拆出 `MemoEditFields` + `EditAttachments`，支持既有附件缩略图移除、新选图片（沿用 `useComposerImages(onError, reserved)` 合计 ≤ 9）、保存时 `onEdit(id, content, attachmentIds)` 写回内容与 `attachmentIds`（`useNoteActions` 调 `engine.editNote` 后 `linkAttachmentsToNote`），`Esc` 取消不改库，超限/处理中禁用保存。
- 预算：非首屏视图与 `SettingsView`/`HistoryDialog` 走 `app/lazyViews.ts` 的 `React.lazy`，`App` 用 `Suspense` 包住；`vite.config.ts` 动态 chunk 输出到 `chunks/`，首屏静态闭包预算实测 JS 161.5 KB / CSS 13.7 KB（阈值未改）。并行任务 M18-01 重构了 `scripts/verify/budget.mjs` 并对分层/守卫做了配套调整，本卡实现与其改动已共同通过 typecheck、单测与守卫。
- 偏差：未新增独立的 E2E 快照测试；`TagView` 仍为同步导入（体积小，首屏预算已满足）；编辑态图片在正文中通过底部附件网格呈现（与参考图一致，不支持正文中间插图）。e2e `e2e/rich-editor.spec.ts` 新增 4 个用例覆盖标签高亮、分割线往返、编辑态统一工具栏/补全、编辑态图片增删。
完成：对照 flomo 参考图补齐编辑器体验——编辑器（输入台与卡片编辑态）内 #标签 用 CSS Custom Highlight 实时着色；--- 独占行解析为 divider 并在正文渲染分隔线（编辑态保留字面与空行往返）；卡片编辑态底部工具栏与输入台同构（# 标签 / 图片 / Aa 格式 / 无序列表 / 有序列表 / @ 提及，Aa 展开含分割线的格式栏），支持标签补全、@ 提及补全（排除当前卡片）与已有/新增图片增删（合计 ≤ 9、保存写回 attachmentIds、取消不改库）；非首屏视图 React.lazy + Suspense 按需加载腾出首屏预算。；偏差：TagView 保持同步导入；删除已废弃的 RichEditor.showFormatBar 与 .rich-inline-format-bar 样式；同步更新 cohesion/experience 旧断言并修正 44px 亚像素取整断言；与并发 M18-01 共享的 App.tsx/lazyViews/vite 配置已合流。；验证：pnpm verify 全绿（首屏 JS 161.5/200KB、CSS 13.7/15KB）；web 单测 56 文件 276 例全过；pnpm test:e2e 34 通过 2 跳过（rich-editor 10 例含新增 4 例）；390/1440px 编辑态截图核对无横向溢出。
