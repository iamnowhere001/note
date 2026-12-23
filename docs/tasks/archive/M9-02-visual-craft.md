# M9-02 · 视觉与交互再打磨（纸感受光、输入台与卡片手感、安静的空态与微动效）

何时读我：实现/评审此卡时。上游：`docs/design/visual-system.md`、体验不变量 E3/E4/E5/E8/E9；依赖：M4-03、M4-06、M9-01。

## 目标

在「纸 · 墨 · 金」现有系统上做一次以「手感」为中心的再打磨：让纸面有受光与层次、输入台与卡片的交互反馈更克制而明确、低频噪声（卡片底部虚线、过重的聚焦金边）降下来，整体向 flomo 级的安静与精致看齐。

## 非目标

不改 11 个不变量色值与对比度阈值；不改数据模型、同步、搜索、标签语义与路由；不新增运行时依赖；不改设置弹窗结构；不加成功类 Toast、不加新功能入口。

## 验收标准（可测）

- [ ] `tokens.test.ts` 全绿：11 个不变量色值未改；新增派生材质令牌仅用于受光边/聚焦光晕（浅深两套）。
- [ ] `copy.test.ts` 全绿：首页空态新增一句引导文案并入 `COPY`，无成功类提示与技术错误码。
- [ ] 输入台：聚焦光晕改为柔光环（不再粗金双边）；发送键 38px 常显形态（空态安静纸片 / 有内容墨色），发送瞬间有 320ms 微弹；工具按钮 32px 高、时间胶囊激活态有内描边。
- [ ] 卡片流：去掉「想起另一张」的虚线分隔，改为小星标 + 安静页脚文案（悬停变金）；置顶卡左侧有金色书签条；卡片圆角 18 / 内边距 18·22 / 列表间距 14；时间戳 11px 疏排；标签胶囊更轻。
- [ ] 侧栏：热力 0 档更淡（46%）、底衬 82%；统计数字与标签字距微调；激活导航图标轻微放大。
- [ ] 空态：金色小点 + 两侧短线作为落款；首页空态多一句引导。
- [ ] 菜单/下拉/补全统一 `pop-in` 入场；搜索结果悬停有轻微位移反馈。
- [ ] 周回顾空格与统计热力 0 档更淡；统计卡圆角 18 带受光边。
- [ ] 全局：`-webkit-tap-highlight-color: transparent`、按钮 `touch-action: manipulation`；`prefers-reduced-motion` 仍生效。
- [ ] `pnpm verify` 全绿；首屏 CSS gzip ≤ 15KB、JS ≤ 200KB。
- [ ] 截图核对：1440×900 浅/深（首页、菜单、搜索、设置、统计、周回顾、随机）、390×844 移动端。

## 涉及文件（预期）

`apps/web/src/styles/{tokens,base,foundation,sidebar,composer,cards,overlays,views,utilities}.css`、`components/{Composer,MemoCard,MemoMenu,Sidebar,Icon}.tsx`、`views/StatsView.tsx`、`design/copy.ts`、`docs/design/visual-system.md`、`CHANGELOG.md`。

## 估时 / 风险

≤ 1 个 Agent 工作轮；风险：首屏 CSS gzip 预算只剩约 1KB，新增规则需控制写法并复用已有类。

## 实际改动与偏差

完成：新增派生材质令牌 --sheen / --accent-ring-soft（浅深两套，不动 11 个不变量）；卡片/Composer/面板/统计卡加顶部受光边，卡片圆角 18、内边距 18/22/19、gap 14，去掉「想起另一张」虚线改为星标页脚，置顶卡加 3px 金色书签条，新建卡片 1.5s fresh-glow；输入台聚焦改柔光环、发送键 38px 纸片空态 + send-pop、「已记下」改占右侧提示位、桌面精细指针自动聚焦；侧栏热力 0 档 46%、空格淡化为 62% 线色，空态金点落款 + 首页引导句（COPY.emptyFirstHint），全局触控反馈。验证：pnpm verify 全绿（首屏 JS 172.5KB / CSS 14.4KB / 200·15），axe 首页与设置 0 serious/critical，5 张视觉快照重生成并核对 1440×900 浅/深与 390×844。偏差：修复 M9-01 遗留的 verify:ux 路径（src/design/*）；本机 Playwright 默认 headless shell 截图挂起，用临时 channel:'chromium' 配置跑 axe 与快照（未改 e2e 配置）。
