# M50-01 · 主页面核心体验细节打磨（写得更顺手、反馈看得见、信息更安静）
何时读我：打磨首页/标签页主时间线的记录、阅读、导航细节时。上游：`docs/design/visual-system.md`（输入台 / 卡片 / 首屏）、`docs/product/invariants.md`；依赖：M26-01、M29-01、M31-01。

## 目标
围绕主页面核心循环「记 → 看 → 找 → 回」，把真实摩擦点逐项修到好用：
1. **记录**：主输入台支持粘贴（⌘V）与拖入图片（与快捷小窗一致）；窄屏输入台从「工具行 + 发送行」两层收成「正文与发送同排 + 工具行」两层，390px 高度约 214 → 126px，360/320 不再出现三层堆叠；7 个工具与发送键全部保留且触控 ≥44px。
2. **提示**：发送键旁显示平台化快捷键帽（macOS `⌘↵` / 其他 `Ctrl↵`）与带单位的字数（`12 字`），顶栏搜索键帽按平台显示 `⌘K` / `Ctrl K`；窄屏隐藏计数避免首字输入时正文区抖动。
3. **反馈**：滚到下方后在吸顶输入台记下卡片，自动平滑回到顶部展示刚生成的卡片（已置顶/尊重减少动态效果）；长列表滚动超过一屏后右下出现「回到顶部」纸片按钮。
4. **导航**：再次点击当前已激活的导航（品牌名、全部笔记、当前标签）回到页面顶部；侧栏分类计数为 0 时弱化显示，不制造视觉噪音。

## 非目标
- 不改卡片时间格式、日签报头与卡片主体的既有规格（M26-01 / M4-06 已定）；不新增依赖；不改路由与数据模型；不动卡片编辑栏的触控布局。
- 不引入「保存/同步成功」类成功 Toast（E9）。

## 验收标准（可测）
- [x] `apps/web/src/design/copy.test.ts` 覆盖 `composerCountShort` / `composerHintFor` / `backTop` 文案。
- [x] `e2e/home-polish.spec.ts`：390/360/320 输入台高度受控、发送键与正文同排且位于工具行上方、工具全部 ≥44px 且无横向溢出。
- [x] `e2e/home-polish.spec.ts`：向主输入台粘贴图片出现待发送缩略图、可发送成卡片；拖入图片显示「松开以添加图片」遮罩并可加入；卡片编辑态同样可粘贴补图。
- [x] `e2e/home-polish.spec.ts`：滚动到下方记下新卡片后回到顶部并看到 `.is-fresh` 新卡；已「回到顶部」按钮出现/点击回顶/消失；再次点击侧栏品牌名回顶。
- [x] 既有 `experience` / `cohesion` / `rich-editor` / `category-filter` / `a11y` e2e 保持通过；视觉快照按新布局更新。
- [x] `pnpm verify` 全绿（CSS 预算 ≤ 15KB 不变）。

## 涉及文件（预期）
`apps/web/src/components/Composer.tsx`、`components/rich/RichEditor.tsx`、`components/MemoEditFields.tsx`、`components/BackTop.tsx`（新）、`components/MemoList.tsx`、`components/CategoryNav.tsx`、`components/TopBar.tsx`、`App.tsx`、`app/scroll.ts`（新）、`design/copy.ts`、`styles/composer.css`、`styles/touch.css`、`styles/cards.css`、`styles/sidebar.css`、`design/copy.test.ts`、`e2e/home-polish.spec.ts`（新）、`docs/design/visual-system.md`、e2e 视觉快照。

## 估时 / 风险
≤ 1 个 Agent 工作轮；风险：首屏 CSS 预算紧张（新增样式需控制在余量内）、移动端网格布局需覆盖 320/360/390 与粗指针平板。

## 实际改动与偏差

主输入台支持粘贴与拖入图片（含卡片编辑态），RichEditor 补 onPasteImages 并拆出 RichCompletionList.tsx；Composer 加拖入遮罩、平台化键帽与「N 字」，copy.ts 拆出 composerCopy.ts 以守住 600 行。
窄屏/粗指针输入台改为「正文+发送同排 / 工具行独立」两行网格（390px 214→128px、320px ≤180px，≤374px 收窄内边距），窄屏隐藏键帽与字数防抖动；新增 useFreshNote（发送后列表回顶 + is-fresh）、scroll.ts/BackTop（>720px 出现，含 reduced-motion）、当前导航再点回顶、侧栏零计数 .is-zero 弱化。
验证：copy.test 新断言、e2e/home-polish.spec.ts 7 例与 visual（快照仅 mobile 更新）通过；experience/cohesion/rich-editor/category-filter/a11y 36 passed；pnpm verify 全绿（JS 193.5/200KB、CSS 14.9/15KB）。偏差：窄屏不显示桌面键帽与实时字数；未整仓提交（工作树含其它会话改动）。
