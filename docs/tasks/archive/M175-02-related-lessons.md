# M175-02 · 卡片相关笔记弹窗追加「相关的讲次」（复用 bridge 打分取 Top 1–2）

档位：M
何时读我：实现或评审卡片 → 思维工具的回路时。上游：`design/product-ux-plan-2026-12.md` 问题 11；依赖：`domain/learn/bridge.ts` 的画像文本与打分口径。

## 目标
在卡片「相关笔记」弹窗右侧面板的相关笔记列表之后，追加一行「相关的讲次」：用与「回到你的笔记」同一把尺（本机向量相似度 + 关键词命中）反向给 99 讲 / 九讲打分，取 Top 1–2 讲，点一下进入对应讲次；不新增内容、不改现有相关笔记排序与打分。

## 非目标
不做双向改写 / AI 推荐、不改 99 讲内容与 bridge 现有排序、不新增导航入口、不改协议。

## 验收标准（可测）
- [x] `domain/learn/relatedLessons.ts` 纯函数：`findRelatedLessons(content, limit=2)` 复用 `lessonProfileText` / `scoreBridge` / `BRIDGE_SEMANTIC_MIN` 与 `cachedEmbed`，按得分降序、同分按课程顺序
- [x] 单测：命中关键词的卡取到对应讲次（如「工作记忆 / 专注」→ 认知负荷理论）；空白正文返回空；limit 生效；无关键词但有语义相近的卡也能出讲次或为空而不报错
- [x] 相关笔记弹窗右侧面板的相关笔记列表后渲染「相关的讲次」行（空列表也显示，若无讲次则整行不渲染）；链接形如 `#/learn/<讲次 id>`，点击后进入该讲、弹窗自动关闭
- [x] 键盘可达、只用设计令牌、无零散 px；`pnpm ui:audit` 相关笔记无新增错误
- [x] E2E：打开某张含讲次关键词的卡片相关笔记 → 右栏「相关的讲次」出现「认知负荷理论」→ 点击跳到 `#/learn/load`
- [x] `pnpm verify` 全绿

## 验收证据
- 单测：`relatedLessons.test.ts` 4 passed（首选认知负荷理论 / 空白为空 / limit 与同分顺序 / 普通句子不报错）。
- E2E：`e2e/related-dialog.spec.ts` ›「相关的讲次（M175-02）…」chromium passed（整份 11 passed）；右栏出现「认知负荷理论」首位、点击进入 `#/learn/load` 且弹窗关闭。
- 截图：`.screenshots/M175-02/dialog-light.png`、`dialog-dark.png`（1440×900 浅 / 深）——相关笔记列表下细线分隔一行纸签。
- 命令：`pnpm verify` VERIFY_OK（见门禁记录）、`pnpm verify:guards` OK。

## 实际改动与偏差


- 新增 `domain/learn/relatedLessons.ts`（`findRelatedLessons`，复用 `lessonProfileText` / `scoreBridge` / `BRIDGE_SEMANTIC_MIN` 与 `cachedEmbed`）+ 单测；`bridge.ts` 导出 `notePlainText` 供反向打分复用。
- `RelatedDialog` 右栏相关笔记列表后渲染「相关的讲次」纸签链接（`#/learn/<id>`，hashchange 自动收起弹窗）；文案入 `relatedCopy.ts`，样式入 `related.css`（全令牌、粗指针 44px）。不改相关笔记排序与打分。
- 缺口：讲次行仅在右栏（窄屏需切到「相关笔记」页签）显示；未做 E2E 截图基线（非视觉基线范围）。
相关笔记弹窗右栏追加「相关的讲次」：复用 bridge 打分反向取 Top 1–2 讲，点开进讲次并关闭弹窗；单测 + E2E + 截图
