# M175-03 · 空白文档 4 个静态模板（决策记录 / 读书笔记 / 项目复盘 / 周记）

档位：M
何时读我：实现或评审空白文档起笔模板时。上游：`design/product-ux-plan-2026-12.md` 提案 C（M172-01 之后的不阻塞下一步）；依赖：无。

## 目标
空白文档的空态在「开始写 / 从卡片起文」之外，给四个纯 Markdown 静态模板（决策记录 / 读书笔记 / 项目复盘 / 周记），点一下把模板写入编辑区并进入编辑；不改数据模型、不调 AI。

## 非目标
不做自定义模板 / 模板管理、不做 AI 生成提纲、不改协议与 schema、不新增依赖。

## 验收标准（可测）
- [x] `domain/docs/docTemplates.ts` 四个模板（纯 Markdown、只有小节标题与留白提示），`docTemplates.test.ts` 锁定 id / 标签 / 非空正文 / 标题结构
- [x] 空文档空态显示「或从模板起笔」+ 四个模板按钮；点击后进入编辑、正文为对应模板；新文档「开始写 / 从卡片起文」行为不变
- [x] 模板按钮键盘可达、触屏命中区 ≥ 44px、颜色只用设计令牌、无零散 px；`pnpm ui:audit` 文档页无新增错误
- [x] E2E：新建空文档 → 点「读书笔记」→ 编辑器出现模板小节 → 完成编辑后正文仍在
- [x] `pnpm verify` 全绿（含 `verify:guards` / `verify:ux` / 预算）；ROADMAP S6 行同步

## 验收证据
- 单测：`docTemplates.test.ts` 4 passed、`docsCopy.test.ts` 3 passed（`pnpm --filter @note/web exec vitest run …`）。
- E2E：`e2e/docs-writing.spec.ts` ›「空白文档起笔模板（M175-03）› 空态给出四个模板…」chromium passed。
- 截图：`.screenshots/M175-03/desktop-light.png`、`desktop-dark-hover.png`（1440×900 浅 / 深）；窄屏 390×844 模板按钮命中区 78×44（`--control-touch`），四枚自动折两行。
- 命令：`pnpm verify` VERIFY_OK（9.9s）、`pnpm verify:guards` OK。

## 实际改动与偏差


- 新增 `domain/docs/docTemplates.ts`（四个纯 Markdown 模板）+ 单测；空态 `DocBlank` 底部加「或从模板起笔」纸签行，`DocPage` 复用既有 `insertRef + startEdit` 通道写入并进编辑；文案入 `docsCopy.ts`，样式入 `doc-empty.css`（全令牌、粗指针 44px）。
- 同步 `ROADMAP.md` S6 行（去掉「无模板入口」）。
- 缺口：未单独抓移动壳（isMobile）内新建文档截图（窄屏走桌面流 + 视口切换验证）；模板正文未新增快照断言，靠结构与关键词单测。
空白文档空态给四个静态模板（决策 / 读书 / 复盘 / 周记），点一下写入并进入编辑；单测 + E2E + 截图
