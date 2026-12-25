# M92-04 · 异步资源 hook 统一与死代码清理

何时读我：改 `apps/web/src/hooks/useAsyncResource.ts`、文档/笔记版本历史 hook 或清理未引用 hooks 时。

## 背景与痛点
- `useDocsHistory`（`hooks/useDocsStore.ts`）与 `useNoteHistory`（`hooks/useNoteHistory.ts`）几乎逐行相同：`useEffect` + stale 闭包守卫 + `loading` + 失败回退，仅加载函数与空值分支不同。
- 同类「加载中清空、过期结果丢弃、失败结束 loading」逻辑若再写第三份，容易漏掉某一分支（例如空值切换时残留旧列表）。
- `hooks/useSettingsList.ts` 全仓零引用（死代码），仍占用维护与审查成本。

## 目标
1. 新增 `hooks/useAsyncResource.ts`：`useAsyncResource(load, deps, fallback, { enabled })` 返回 `{ data, loading }`；deps 变化重新加载，加载中重置为 `fallback()` 并置 `loading`；`enabled=false` 时清空并结束 loading；过期结果（被新请求取代 / 依赖变化 / 卸载）一律丢弃；同步抛错与 Promise 拒绝都只结束 loading。导出纯函数 `createLatestGuard()` 作为「只认最新请求」守卫并带单测。
2. `useDocsHistory` 与 `useNoteHistory` 改用 `useAsyncResource`，对外签名与返回结构 `{ entries, loading }` 不变（`enabled` 分别由 `docId !== null` / `noteId !== null` 控制）。
3. 删除全仓零引用的 `hooks/useSettingsList.ts`。

## 非目标
不改 `useDocsSnapshot`；不迁移设置页其他加载逻辑；不新增依赖；不改调用方（`App.tsx`、`useDocHistoryPanel.ts`）。

## 验收标准（可测）
- [x] 新增 `hooks/useAsyncResource.ts` 与 `hooks/useAsyncResource.test.ts`：`createLatestGuard` 仅最新请求有效、被新请求取代后失效
- [x] `useDocsHistory` 与 `useNoteHistory` 不再各自实现 `useEffect` + stale 守卫 + loading 状态机
- [x] `hooks/useSettingsList.ts` 已删除且全仓无 `useSettingsList` 引用
- [x] 既有测试不改并全绿；`pnpm check`、`pnpm verify` 通过；定向 E2E `docs-history`、`related-dialog` 通过

## 涉及文件（预期）
- 新增：`apps/web/src/hooks/useAsyncResource.ts`、`useAsyncResource.test.ts`
- 修改：`apps/web/src/hooks/useDocsStore.ts`、`apps/web/src/hooks/useNoteHistory.ts`
- 删除：`apps/web/src/hooks/useSettingsList.ts`
- 文档：`docs/tasks/M92-04-async-resource-hook.md`、`docs/tasks/README.md`

## 规模 / 风险
约 7 文件 / 既有文件净减少约 35 行；风险：版本历史弹窗首屏 loading 与切换笔记/文档时旧结果丢弃必须保持。

## 验收证据
- 先红：`pnpm --filter @note/web exec vitest run src/hooks/useAsyncResource.test.ts` 失败（`./useAsyncResource.ts` 不存在）→ 绿：2 用例通过
- 复核：`useDocsHistory` / `useNoteHistory` 均只剩 10 行左右映射；源码/包/脚本零 `useSettingsList` 引用（仅设计文档与历史归档卡保留旧记录）
- 质量门：`pnpm check`（12 tasks successful，0 warnings/0 errors）；`pnpm verify` → VERIFY_OK（18.0s）
- 定向 E2E：`pnpm test:e2e docs-history related-dialog` 12 passed（含文档历史抽屉、笔记版本历史叠层与 Esc 分层关闭）
- 既有测试文件 0 改动

## 实际改动与偏差


新增 `hooks/useAsyncResource.ts`（含纯函数 `createLatestGuard`）与单测；`useDocsHistory` 与 `useNoteHistory` 改走 `useAsyncResource`（`enabled` 由 id 是否为空控制），对外签名与 `{ entries, loading }` 不变；删除零引用 `hooks/useSettingsList.ts`。
偏差：空值（关闭弹窗）时现在会把旧 entries 清空并结束 loading（此前 `useNoteHistory` 会残留旧列表但不展示），行为更一致且不影响既有用例。
新增 useAsyncResource hook + createLatestGuard 守卫，统一文档/笔记版本历史加载；删除零引用 useSettingsList.ts。
