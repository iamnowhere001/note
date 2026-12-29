# 「大模型批注」· 历史落地记录与文案草案（归档附录）

> 何时读我：追溯大模型批注的文案草案表、分阶段落地记录、开放问题与实现对照表时；现行设计以 [`design/llm-annotation.md`](../design/llm-annotation.md) 与 ADR 为准。

## 10. 文案系统（`design/annotationCopy.ts`，并入 `COPY`）

| 键 | 文案（草案） | 使用处 |
|---|---|---|
| `annotAsk` | 请它批注 | 各入口按钮（漫步沿用可保留「让大模型批注」，建议统一为短句） |
| `annotBusy` | 正在批注… | 请求中 |
| `annotAgain` | 再问一句 | 已呈现后的再次请求（换角度、替换） |
| `annotBadge` | 大模型批注 | 署名签 / 读屏 `aria-label` |
| `annotShowLocal` | 看本机提示 | 漫步位切回本机列表 |
| `annotBackToAi` | 回到批注 | 切回缓存批注 |
| `annotSilence` | 这一次没有批注。 | 沉默态 |
| `annotWeekly` | 周记批注 | 每周回顾页周记批注入口 / 容器 aria-label |
| `annotWeeklyNote` | 只看这一周，指出一处拉扯，再问一句；不替你写周记。 | 周记批注展开态静态小字（预览与结果都显示） |
| `annotWeeklyAgain` | 换一条 | 周记批注再次请求（附带上一句、换角度、替换） |
| `annotWeeklySilence` | 这一周没有批注。 | 周记批注沉默态 |
| `annotWeeklyPreviewBody` | 这一周 N 张卡片中按时间取 M 张片段（每张不超过 160 字）{、常写标签 x 个}；N=M 时省略「中按时间取 M 张」 | 周记批注首次发送预览 |
| `annotAboutTitle` | 关于批注 | 浮层标题 |
| `annotAbout1` | 它只提一句问题，不替你改写、总结或续写。 | 浮层 |
| `annotAbout2` | 它不属于卡片：不会写进正文，不进导出、同步与备份。 | 浮层 |
| `annotAbout3` | 正文改了就失效，清掉就消失；不需要它时，关掉大模型增强即可。 | 浮层 |
| `annotAboutModel` | 本次：{model} · {相对时间} | 浮层（模型名触屏可读） |
| `annotClearOne` | 清除这条批注 | 浮层 |
| `annotPreviewTitle` | 会发送给 {provider}（{model}）： | 首次发送预览 |
| `annotPreviewBody` | 这张卡片（约 {n} 字）{、上一张片段}{、共享线索 x 条} | 首次发送预览 |
| `annotPreviewSend` | 发送并批注 | 首次发送预览 |
| `annotPreviewCancel` | 取消 | 首次发送预览 |
| `annotSettingsNote` | 大模型批注只在你点它的时候出现：它提一句问题，不替你写；你看不见它的时候，它不会出现。 | 设置 › 智能 › 大模型增强（总开关说明下方静态小字） |
| `annotTooShort` | （不显示入口，无需文案） | < 8 字卡片 |

文案规则沿用 E4/E9：说人话、无技术码、无「成功」类 Toast；错误继续走 `llmErrorText`，只微调 `llmErrInvalidOutput` 为「模型这次没有给出合格的提问，再试一次。」

---

## 11. 隐私与红线自检

对照 v3.0 §3.15 五条统一红线：

| 红线 | 本设计的落点 |
|---|---|
| 1 归因诚实 | 署名签恒显「大模型批注」；模型名进「关于批注」浮层；本机提示保留「本机提示」徽标；两者不混用措辞 |
| 2 默认不联网 | `readActiveLlmConfig()` 唯一闸门；开关关闭时入口与缓存批注都不渲染；无自动/后台/定时调用；e2e 断言关开关零请求 |
| 3 最小片段 | §8.1 表格的截断常量；`buildAnnotationPrompt` 纯函数单测锁定出站文本；首次发送预览展示片段清单；不整库上传 |
| 4 服务端零 AI | 不新增 Worker 路由、不存密钥、不落库批注；客户端直连用户填写的端点；不改协议、schema、迁移 |
| 5 可关闭、可清除 | 总开关立即隐藏全部入口与批注；「清除这条批注」+ 设置「清除大模型缓存」 |

另对照体验不变量：E3（只用令牌）、E4（文案唯一来源）、E5/E8（键盘、浮层焦点、aria-live、axe）、E6（静默/请求中/错误/沉默/关闭全状态）、E7（首屏预算）、E9（无成功 Toast、无打扰）、E10（批注不入备份导出，不存在可丢失资产）。

---

## 12. 度量与验收

**不度量点击率、不度量「批注数」**——自用产品不做增长指标，也不做任何上报。只看质量与克制：

| 维度 | 目标 | 检查方式 |
|---|---|---|
| 契约 | 黄金集 12 张自选卡片，模型输出 ≥ 10 张通过五项质量标尺；**0 张越界**（总结/建议/夸奖/编造） | 开发期手工跑一次，结论记入任务卡尾注 |
| 沉默 | 流水账/纯链接卡片输出 `无`，不硬凑 | 黄金集反例 3 张 |
| 花费 | 单次发送 ≤ 约 1200 字 + 240 字 + 线索；无自动调用 | `buildAnnotationPrompt` 单测断言截断与字段清单 |
| 首屏 | JS ≤ 200 KB / CSS ≤ 15 KB 不回退 | `pnpm verify:budget` |

**验收断言（中文行为句，沿用仓库测试命名）**：

- `domain/ai/annotation.test.ts`：批注只接受一句问句，非问句判为 `invalid_output`；「无」判为沉默且不写入缓存；提示词只包含截断后的限定片段；缓存键含正文哈希与提示词版本；正文变更后读不到旧批注；同一张卡只保留最新正文的批注；缓存超过 100 条淘汰最旧；关闭总开关时不读取缓存；清缓存同时清理旧前缀；导出与备份不含批注键。
- `api/llm.test.ts`：`requestAnnotation` 60s 超时、DeepSeek 关闭思考、沉默与坏输出分类、失败不抛异常。
- `e2e/llm-annotation.spec.ts`：漫步首次点「请它批注」出现发送预览 → 确认 → 呈现并标「大模型批注」；「再问一句」替换旧批注；「关于批注」浮层可开合、Esc 归还焦点；清除这条批注回到本机提示；关闭总开关后入口与缓存批注都消失且零请求；错误行内提示无 Toast；axe 0 serious/critical。
- `pnpm verify` 全绿。

---

## 13. 分阶段落地建议

| 阶段 | 建议卡 | 范围 | 关键风险 |
|---|---|---|---|
| 已完成 | M53-01 | 大模型客户端、设置入口、漫步/地图接缝 | — |
| **P0** | M54-01 · 批注内核 | `domain/ai/annotation.ts`（类型、截断、prompt v2、解析、缓存 v2、淘汰、gates）；`api/llm.ts` 的 `requestAnnotation`；`llmCache` 前缀扩展；`annotationCopy.ts`；原 `requestGuideAnnotation`/`guide.ts` 大模型部分迁移；修 G1/G2/G3/G4/G5/G9 | 改测试与旧缓存键兼容；提示词需用真实模型跑黄金集校准 |
| **P0** | M54-02 · 页边批注视觉 | `AnnotationNote.tsx` + `styles/annotation.css`（或动态加载）；「关于批注」浮层；首次发送预览；`WalkStage` 接入并删旧 `walk-muse-*` 大模型样式；浅/深/移动截图目检 | 首屏预算（漫步懒加载不占）；不要破坏既有 `walk.spec.ts` 语义 |
| P1（已完成） | M55-01 · 时间线卡片入口 | 「…」菜单「请它批注 / 查看批注」（懒加载菜单项与批注组件）+ 卡片内展开可收起；删卡尽力清缓存 | 首屏 JS 余量极窄（199.7/200 KB）；只进菜单不进悬停 |
| P1（已完成） | M55-02 · 回顾入口 | 每日回顾、每周回顾「重读三张」下方的按需批注（`AnnotationEntry` 一行按钮，共享缓存） | 回顾舞台一次一张的版式与翻页焦点 |
| P2（已完成） | M56-01 · 对读批注 | 相关笔记双栏的「对读批注」（仅对读类，双卡各 ≤800 字 + 共同标签 + 相关度；独立对读缓存） | 已按右栏每张相关卡工具栏入口 + 左栏下方批注落定；窄屏切回本笔记页签 |
| **L2（已完成）** | M56-02 · 周记批注 | 跨卡「看见 + 一问」：两句、独立提示词/输出契约、周快照缓存、每周回顾页按需入口（详见 [ADR-0034](../adr/0034-weekly-annotation.md)） | 首屏文案余量；两句契约偏严时允许行内重试，不自动重发 |

> 2026-12-23 落地记录：M55-01/M55-02 已实现。时间线入口把菜单项（`AnnotationMenuItem`）与批注组件（`AnnotationNote`）全部按需加载，首屏仍守住预算（JS 199.7/200 KB、CSS 14.9/15 KB）；入口按钮与 `.review-annot`/`.annot-embedded` 间距只进懒加载分块（`views.css` / `annotation.css`）。
>
> 2026-12-23 落地记录（M56-01 对读批注）：内核新增 `ANNOTATION_PAIR_PROMPT`（只允许对读）、`clipPairContent`（每张前 800 字）、对读摘要/预览与独立缓存命名空间 `note.annot.v2.pair.*`；相关笔记弹窗右栏每张相关卡工具栏出现「对读批注」，左栏本笔记下方懒加载 `AnnotationNote`（引子「与『…』对读」、首次预览、可收起）；编辑保存/切换当前笔记/关闭总开关自动收起，窄屏点入口切回本笔记页签；样式只进 `related.css`（打开弹窗时内联注入，不占首屏）。
>
> 2026-12-23 落地记录（M56-02 周记批注，ADR-0034）：新增独立内核 `domain/ai/weeklyAnnotation.ts` + 懒加载提示词 `design/weeklyAnnotationPrompt.ts` + `api/llm.ts` 的 `requestWeeklyAnnotation`；周记缓存 `note.annot.week.v1.*` 独立 24 条上限、预览标记 `note.llm.notice.week.v1`；每周回顾页「首句」与「四格数字」之间出现「周记批注」入口，展开复用 `.annot` 页边朱批，带两句形态、首次预览与哲学小字；文案只新增 4 个键 + 1 个摘要函数，首屏预算仍守住（JS 198.6/200 KB、CSS 14.8/15 KB）。

**需要拍板的开放问题**（建议默认值）：

1. 是否跨入口共享同一份批注缓存？——建议：共享；但只由入口主动打开才显示（时间线菜单显示「查看批注」）。
2. 首次发送前是否要预览确认？——建议：要，每设备一次。
3. 「再问一句」是替换还是保留多条？——建议：替换，只留一条。
4. 时间线卡片菜单增加入口会不会破坏安静？——建议：只进「…」菜单，普通卡片不挂任何 AI 痕迹。
5. 关闭总开关后，本地已缓存的批注保留还是清掉？——建议：不读不显示、保留存储；需要彻底清除时用设置里的「清除大模型缓存」。
6. 是否提供「问法类型」手动选择？——建议：v2 不做，模型自选，「再问一句」避重。

---

## 附录 A：与现行代码的对应改动（实现时参考）

- 新增：`apps/web/src/domain/ai/annotation.ts`（+ `.test.ts`）、`apps/web/src/design/annotationCopy.ts`（+ 并入 `copy.ts` 的测试）、`apps/web/src/components/AnnotationNote.tsx`、`apps/web/src/styles/annotation.css`、`e2e/llm-annotation.spec.ts`。
- 调整：`domain/walk/guide.ts` 只保留本机提示，大模型相关迁出（`GuideLine` 保留用于本机提示）；`api/llm.ts` 以 `requestAnnotation` 取代 `requestGuideAnnotation`；`domain/ai/llm.ts` 的 `normalizeGuideText` 迁为批注解析的一部分；`domain/ai/llmCache.ts` 前缀加 `note.annot.`；`components/walk/WalkStage.tsx` 换用 `AnnotationNote`；`components/SettingsLlm.tsx` 加一行哲学说明；`design/llmCopy.ts` 微调 `llmErrInvalidOutput` 与隐私说明。
- 不动：`notes` / 同步协议 / D1 / 迁移 / Worker 路由 / 导出与备份 / `packages/*`。
- 文档回写顺序：先把本文收敛为 ADR-0033（批注：内核、入口与边界），再开任务卡；实现完成后回写 v3.0 §3.15 的 L1 行与 `visual-system.md` 新增视觉条目。
