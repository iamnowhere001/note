# M131-01 · 地图解读补首次发送预览与显式重试

档位：M（文案 / 组件 / E2E 多文件，UI 卡需截图证据）
何时读我：改地图 AI 解读交互、首次发送预览或错误重试前。上游：`docs/design/ai-shell-audit.md` P1（地图解读是唯一无首次发送预览的入口）、`docs/spec/Note-产品与技术方案-v3.0.md` §3.15、`docs/design/llm-annotation.md` L116（地图保持独立形态）。

## 视觉目标
- 首次点「用 AI 解读」：在「地形解读」块内原地出现两行确认（发给谁 + 约多少内容）与「发送并解读 / 取消」，不发请求；沿用该块左侧金线与淡金底，不新造卡片。
- 失败时错误行尾补「再试一次」文字按钮，与周记 / 相关挑选的错误行同一视觉语言；按钮不挤换行。

## 目标
- 新增 `note.llm.notice.map.v1` 本机首次预览标记（与其它 10 个任务同一套 localStorage 约定）：未标记时先预览，确认才发送并标记；取消不发请求、不标记。
- `mapSendSummary` 给出发送摘要（高地数 / 摘录段数 / 约字数），预览文案复用 `llmPrivateNote` 已有承诺；失败行补显式「再试一次」。
- 不抽共享壳，保留地图独立 UI 形态。

## 非目标
- 不做请求中止 / 取消（待拍板③）；不改提示词、缓存键与协议；不改其它入口的 `role` / 文案。

## 验收标准（可测）
- [x] `domain/map/mapInsight.ts` 新增 `MAP_NOTICE_KEY / mapNoticeSeen / markMapNoticeSeen / collectMapSnippets / mapSendSummary` + 单测通过。
- [x] 首次点击 `CognitiveMapView` 只开预览、零请求；确认后才请求并写缓存；取消后仍无请求；再次解读直接请求。
- [x] 失败时 `ReadingBlock` 错误行带「再试一次」，点击后重新请求并成功。
- [x] 更新 / 新增 `e2e/map-insight-next.spec.ts`、`e2e/settings-llm.spec.ts` 并实跑通过（含 axe 不回归）。
- [x] `pnpm verify` 通过；附地图预览截图自评。

## 涉及文件（预期）
`apps/web/src/{domain/map/mapInsight.ts,domain/map/mapInsight.test.ts,design/mapCopy.ts,components/map/MapDetail.tsx,views/CognitiveMapView.tsx,styles/map.css}`、`e2e/{map-insight-next,settings-llm}.spec.ts`、任务卡。

## 规模 / 风险
约 9 文件 / 约 160 行。风险：中低——地图是唯一不走 `useAnnotationRequest` 的 AI 入口，状态复位（切时间窗 / 地形重算）须清空预览。

## 实际改动与偏差


- 领域：`mapInsight.ts` 新增 `MAP_NOTICE_KEY / mapNoticeSeen / markMapNoticeSeen / collectMapSnippets / mapSendSummary`；`mapCopy.ts` 新增 `MAP_AI_NOTICE_COPY / mapAiPreviewTitle / mapAiPreviewBody`。
- 交互：`CognitiveMapView` 区分 `runInsight` 与 `askLlm`，首次点按只开预览、确认才请求并写标记、取消不发不标记、地形重算清空预览；`MapDetail.ReadingBlock` 渲染预览块与错误行「再试一次」；样式拆到独立 `styles/map-ai-preview.css`（避免 `map.css` 破 1041 行基线），全部用 rem 与现有令牌。
- 偏差：`styles/map-ai-preview.css` 为新增样式文件（守卫允许且零 px 新增）；未改其它入口 `role`，P1-3 读屏语义统一留后续卡。

## 验收证据
- 单测：`mapInsight.test.ts` 10 passed（含预览摘要与标记、摘录收集 2 例）。
- E2E：`map-insight-next.spec.ts`（4 例，含预览零请求/取消/确认/重试）、`settings-llm.spec.ts`（地图入口）与 `map.spec.ts` 全部 passed。
- `pnpm verify` VERIFY_OK；`pnpm verify:guards` GUARDS_OK。
- 截图（本机 `.screenshots/m131/`）：`preview-desktop-light.png`、`preview-mobile-light.png` 自评——预览位于「地形解读」块内、两行说明 + 发送/取消一行排布，移动端不溢出；未单独截到暗色（默认主题浅色，样式复用既有 `--surface / --line / --ink-muted` 令牌）。
地图解读补首次发送预览（每设备一次，确认才发、取消不记）与错误行重试；地图状态复位清空预览
