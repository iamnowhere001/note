# M149-01 · 首屏预算余量：搜索浮层懒加载

档位：M（构建产物与入口闭包优化，不改功能语义；补回 M148-01 占用的首屏预算）
何时读我：再加首屏代码触到 240 KB 预算、或调整搜索浮层加载方式前。

## 目标
- 搜索浮层改为 `React.lazy` 且仅在打开时挂载加载，减少首屏闭包并保持关闭即卸载；文档搜索结果片段在 `searchLocalDocs` 预计算，组件只负责展示。
- 首屏 JS 从 239.8 KB 降到 ≤ 237 KB，留出预算余量。

## 非目标
不改搜索行为、排序、高亮与文档分组规则；不改 `@note/core` 包导出与 store 分层规则（子路径导出被 `verify:guards` 的 Web 分层守卫拒绝，已放弃）；不升级运行时依赖；不改预算阈值。

## 验收标准（可测）
- [x] `SearchDocsGroup` 接收预计算 `snippet`，不再自行调用核心片段函数；`searchLocalDocs` 统一计算片段（与文档分组规则同处）。
- [x] `AppOverlays` 用 `lazy` 加载 `SearchOverlay` 且 `search.open` 时才渲染；关闭卸载、重开行为与原先一致。
- [x] E2E `search-docs.spec.ts`、`ux-search-recent.spec.ts` 全绿（搜索浮层首开无抖动、文档分组与最近搜索行为不变）。
- [x] 首屏 JS 236.1 KB / 240 KB（较 239.8 KB 释放 3.7 KB 余量），`pnpm verify` 全绿。

## 实际改动与偏差


- 搜索浮层首次打开时才下载其分块（本地静态资源）；关闭时组件卸载，重开重置查询与最近搜索偏好（与原先 effect 重置一致）。
- 尝试把 `@note/core/docs-search` 作为子路径导出并按需加载，但 Web 分层守卫只允许精确包名 `@note/core`（改动守卫规则需人工批准），已回退为精确包名静态导入；文档搜索纯函数仍在首屏闭包中。
- 依赖更新未在本卡处理：lockfile 锁定精确版本，升级需单独验证构建、E2E 与体积影响。

## 验收证据
- 质量门：`pnpm verify` VERIFY_OK（首屏 JS 236.1 KB / 240 KB、全量单测与守卫通过）。
- E2E：`pnpm exec playwright test -c e2e/playwright.config.ts search-docs.spec.ts ux-search-recent.spec.ts` 3 passed。
搜索浮层改为 lazy 懒加载且仅打开时挂载，SearchDocsGroup 接收预计算片段，首屏 JS 239.8→236.1 KB
