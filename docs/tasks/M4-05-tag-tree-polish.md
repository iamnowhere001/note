# M4-05 · 侧栏标签树细节精修（整行高亮、计数与「…」同位互换、子级引导线）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md`、体验不变量 E3/E5/E8；依赖：M1-06、M1-07、M4-03。

## 目标

对照参考交互精修侧栏标签树的视觉与手感：悬停/激活时整行一个圆角高亮（含展开箭头与「…」）；右侧计数与「…」同槽互换；展开的子级用淡色竖线引导；展开箭头改为实心小三角；行高与文字层级向参考图看齐，不改标签树的数据语义与展开规则。

## 非目标

- 不改 `buildTagTree` / `filterByTag` / 标签元数据与操作语义、路由与快捷键。
- 不新增运行时依赖、不改 tokens 色值与对比度阈值、不改 `scripts/verify/*`。
- 不做拖拽排序与自定义图标/颜色。

## 验收标准（可测）

- [x] 悬停 / 激活时 `.tag-row` 整行圆角高亮覆盖展开箭头、标签与右侧「…」。
- [x] 悬停、键盘聚焦或菜单展开时计数淡出、「…」在原位出现；触屏（`hover: none`）下两者并排常显不重叠。
- [x] 展开的父节点子级左侧有 1px 淡色引导线，止于最后一个子节点行中线；折叠后消失。
- [x] 展开箭头为实心小三角：展开朝下、折叠朝右（`aria-expanded` 驱动旋转）；叶子行占位保证 `#` 对齐。
- [x] 标签名 ink、计数 muted、`#` 金；激活行金底金字，`aria-current="page"`。
- [x] `pnpm verify` 全绿（首屏 CSS 12.8KB / 15KB、JS 193.5KB / 200KB）。

## 涉及文件（预期）

`apps/web/src/components/TagTree.tsx`、`components/Icon.tsx`、`styles.css`、`CHANGELOG.md`、`docs/tasks/README.md`、本卡。

## 估时 / 风险

≤ 0.5 个 Agent 工作轮；风险：CSS 预算（+0.6KB gzip）；`:has()` 依赖现代浏览器（Tauri WKWebView / Chromium 均支持）。

## 实际改动与偏差

- `TagTree.tsx`：行结构改为 `.tag-row`（整行高亮）+ `.tag-item-label` / `.tag-hash` / `.tag-name`；嵌套 `ul.tag-list` / `ul.tag-children` 承载引导线；`IconCaret` 替代线形 chevron。
- `styles.css`：重写标签树样式（36px 行高、整行 10px 圆角高亮、计数与 `.tag-more` 同位互换、`hover: none` 回落并排、子级引导线、展开入场动画）；`Icon.tsx` 新增 `IconCaret`。
- 偏差：未新增自动化用例（仓库暂无组件级 DOM 测试基建）；用 headless Chromium 在浅/深色、悬停/激活/折叠/菜单展开/键盘焦点/390px 触屏视口截图核对。
