# ADR-0057 · 文档行内格式白名单：下划线、字体颜色与背景颜色

状态：采纳（2026-12-26，M104-01）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
选区浮条参考飞书文档补齐行内能力，需要保存下划线、字体颜色与背景颜色。ADR-0051/0052 规定文档源里的原始 HTML 不解析、粘贴丢弃颜色与下划线、schema 不支持的语法强制源码模式；ADR-0049 要求 Markdown 为唯一事实源，不引入 HTML/JSON 存储模型。CommonMark/GFM 没有字体色、背景色、下划线的标准语法。

## 决策
- **扩展后的支持子集**（只此三种内联 HTML 写法，可嵌套、可与加粗 / 斜体 / 删除线 / 行内代码 / 链接组合）：
  - `<u>…</u>`；
  - `<span style="color:#RRGGBB">…</span>`；
  - `<span style="background-color:#RRGGBB">…</span>`（十六进制可 3 位或 6 位，输出归一为 6 位小写）。
- **读写同源**：阅读管线（`parse.ts`）与编辑器（Milkdown）共用同一 remark 插件，把成对的上述 HTML 节点转成 `underline` / `textColor` / `textBg` 三个 mdast 节点；编辑 schema 对应三个 mark，序列化回同样标签。往返稳定，`preserveSource` 语义不变（未触及块字节不变）。
- **严格白名单**：只认无属性的 `<u>` 与只含单条 `color` / `background-color` 的 hex `style` 的 `<span>`；其它属性、事件、其它 style 声明、其它标签继续按原始 HTML 处理（阅读显示纯文本，编辑器支持门强制源码模式）。渲染继续走 React 元素 / ProseMirror DOM，不使用 `dangerouslySetInnerHTML`。
- **粘贴与复制**：粘贴 HTML 时把 `<u>`、`<span style="color/background-color">`、`text-decoration: underline`、`<font color>`、`<mark>` 归一成上述 Markdown（hex / `rgb()` / 基础命名色）；复制 `text/html` 输出 `<u>` 与带 style 的 `<span>`；`.md` 导出原样保留。
- **不改协议 / 数据库 / 同步**：只扩大文档正文 Markdown 的支持子集；协议版本与服务端零变化。
- **修订范围**：ADR-0051「原始 HTML 一律纯文本、粘贴丢弃颜色」与 ADR-0052「不支持下划线 / 颜色 / 高亮」按本 ADR 收窄为上述例外白名单；段落对齐、字号、行内公式、评论仍不做（评论按 ADR-0049 永久不做）。
- **主题适配**：存储用户选择的原始色值，展示时用 `color-mix` 与 `--ink` / `--surface` 混合（暗色下自动提亮文字色、压暗背景色），保证深浅主题可读。

## 备选与否决理由
- 自定义纯文本语法（`==高亮==`、`++下划线++`）：非标准、易与正文冲突且无法表达自定义色；否决。
- 富文本 JSON 或原样 HTML 入库：破坏 Markdown 唯一事实源，重新打开 XSS / 样式注入面；否决。
- 颜色只存在本机偏好：换设备 / 导出即丢，不是文档内容；否决。
- 只做下划线 / 高亮不做字体色：覆盖不了飞书配色面板与「我的配色」；否决。

## 兼容性与后果
- 旧文档零变化；不含白名单标签的文档字节不变；不触碰协议、表结构与服务端。
- 白名单外 HTML 行为不变（纯文本/Source 降级）。
- 外部 Markdown 平台可能清理 `style`（颜色不显示但文字仍在），`<u>` 普遍支持。

## 验收与回滚
- 单测：词法解析 / 颜色归一、脏 HTML 不误放行、remark 插件嵌套 / 未闭合回退 / 往返、editorSupport 支持门、toolbar 激活态与 copy/paste。
- E2E：选区浮条应用下划线 / 字体色 / 背景色 / 恢复默认 / 清除格式，保存后阅读态与源码一致，复制 `text/html` 带样式；1440 浅/深与 390 截图与 axe。
- `pnpm verify` / `pnpm verify:full` 全绿。
- 回滚：移除插件与三个 mark 并恢复 editorSupport 检查；已写入的标签退化为原文文本，不丢内容。