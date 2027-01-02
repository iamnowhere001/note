# ADR-0018 · 轻标记富文本与 @memo 提及（内容字符串内兼容扩展）

状态：采纳（2026-12-20，M10-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
用户提供 flomo 风格输入框参考图，要求输入框支持加粗、下划线、删除线、无序/有序列表（选区浮出工具条、底部 `Aa` 格式面板与列表按钮）以及 `@memo` 提及已有卡片。v3.0 原范围写「明确不做 Markdown/富文本」，本次属于产品范围变化，由用户明确要求实现。约束：不改协议 / SQLite schema / 同步状态机、不加运行时依赖、旧卡片与旧客户端保持可读、单文件 ≤ 600 行、首屏 CSS 预算 15KB。

## 决策
1. **存储不变，内容内嵌轻标记 Markdown 子集**：沿用 `notes.content` 字符串，不新增字段、不改协议与数据库迁移。
   - 行内：`**加粗**`、`__下划线__`、`~~删除线~~`；列表行：`- `（无序）/ `1. `（有序）；提及：`@[摘要](note:<id>)`；反斜杠转义 `**`/`__`/`~~`/`@[`/`\`。旧纯文本内容按原样显示。
   - 纯逻辑集中在 `apps/web/src/domain/rich/`：`richText.ts`（`parseInline` / `parseRich` / `richToPlain` / `escapeRichText` / `mentionMarkup` / `richVisibleLength` / `isRichEmpty`）与 `mention.ts`（`mentionLabel` / `detectMentionToken` / `filterMentionOptions`）。
2. **编辑器采用原生 contentEditable + `document.execCommand`，不引入编辑器依赖**：`components/rich/RichEditor.tsx` 以 DOM 为编辑期真源，`onInput`/组合结束序列化为轻标记 `value`；`richDom.ts` 负责 `fillEditor` / `serializeEditor`（兼容 `b/strong/u/s/strike/ul/ol/div/br` 与嵌套列表扁平化，不使用 `innerHTML` 写入）；`richSelection.ts` 负责选区恢复、`styleWithCSS=false` 的加粗/下划线/删除线/列表命令与格式态读取。
3. **提及在 DOM 与渲染层统一为 `data-mention-id` 胶囊**：编辑器内 `<span class="rich-mention" data-mention-id contenteditable="false">@摘要</span>`；`RichContent.tsx` 渲染为可点击 `<button class="rich-mention">`，点击写 `#/note/<id>` 跳转。属性名避开 App 现有的 `[data-note-id]` 聚焦滚动选择器。
4. **交互入口**：选中文字时浮出 B/U/S/无序/有序工具条（位于编辑器容器内绝对定位，`z-30`）；底部工具栏重排为 `# / 图片 / Aa / 无序 / 有序 / @ / 时间胶囊`，`Aa` 展开常驻格式栏；快捷键 `Cmd/Ctrl+B`、`Cmd/Ctrl+U`、`Cmd/Ctrl+Shift+X`、`Cmd/Ctrl+Enter` 发送、`Esc` 关闭弹层；`@` 与 `#` 复用同一补全弹层（`role=listbox`），排除当前卡片，最多 6 条。卡片编辑态同样使用 `RichEditor`，`RichContent` 用于时间线、搜索高亮、历史版本。
5. **兼容处理**：`noteCharCount`、`richVisibleLength`、复制/相关摘要改为按 `richToPlain` 纯文本计数与复制；草稿仍以轻标记字符串存 `localStorage`；导出/备份仍保存原始 `content` 字符串（不丢标记）。

## 与既有约定 / 文档的偏差
- v3.0「不做 Markdown/富文本」的范围声明因用户要求调整（以本 ADR + 任务卡 M10-01 为准）；未改协议版本与任何 SQL 迁移。
- 未引入编辑器运行时依赖；样式控制在 CSS gzip ≤ 15KB 预算内（复用 `.composer-tool` 按钮类与 Tailwind 工具类，`styles/rich.css` 仅保留核心排版）。
- 未处理：CaptureApp 快捷小窗仍为 textarea；ConflictView 仍显示原始标记；导出/备份字数统计仍按原始 `content`（非阻断，后续按需统一）。

## 后果
- 旧版本客户端读取新内容时会原样显示轻标记字符，不丢数据；同步/冲突/历史/备份链路零改动。
- 轻标记语义与边界（转义、嵌套、列表、提及、字素计数）由 `domain/rich/*.test.ts` 与 `e2e/rich-editor.spec.ts` 6 条用例锁定。
- 后续若需更丰富的富文本，可在此 ADR 基础上评估结构化 JSON 字段或独立渲染器，但需另行升级协议与迁移。