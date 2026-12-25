# M95-04 · 知识库拆包与分层加载：docs.css 资产化 + 总览/知识库页/文档页/编辑器分级懒加载与空闲预热

档位：L

何时读我：改动知识库路由壳、文档页 / 编辑器加载方式或 docs.css 引入方式时。

## 背景与痛点
- `DocsView` 分块 319KB（gzip 83.8KB）：把 97KB 的 `docs.css` 以 `?inline` 字符串打进 JS，每次挂载还要用 `useLayoutEffect` 动态创建 `<style>` 注入；同时静态 import 了 `DocsOverview` 与 `KbPage`（后者又静态 import `DocPage` → Markdown 解析管线）。
- 于是只想打开总览也要下载整个知识库链路；文档页（193KB）与编辑器（973KB / gzip 316KB）的加载时机不受控，首次进入编辑还可能闪「编辑器加载中…」并吃到 Suspense 揭示节流。
- 进入总览 / 知识库首页 / 文档页的停留期没有利用空闲时间预热下一层分块。

## 目标
1. `docs.css` 从 `?inline` 改为普通 `import '../styles/docs.css'`，由 Vite 随 `DocsView` 懒分块产出独立 CSS 资产，去掉动态注入 `<style>` 的代码。
2. 分层懒加载（全部复用 M95-01 的 `createLazyView`，预取后同步渲染不挂起）：`DocsView` → `DocsOverview` / `KbPage`；`KbPage` → `DocPage`；`DocPage` → `DocEditor`（ref 透传保持可用）。
3. 空闲预热下一层（尊重 `navigator.connection.saveData`）：总览预热 `KbPage`；知识库首页/目录预热 `DocPage`；文档页预热 `DocEditor`。
4. 进入编辑改用 `startTransition`：编辑器分块未就绪时保留阅读页，不闪加载占位；空闲预热完成后点编辑直接进入。
5. 结果：首开知识库只取 `DocsView`（约 15KB JS + 74KB CSS），文档树 / 文档渲染 / 编辑器按路径逐层加载；切换与进入编辑实测数十毫秒级。

## 非目标
不改知识库路由、数据模型、Markdown 渲染与编辑交互；不改设置页结构（169KB 分块实测首开约 42ms，已达标，不做无收益拆分）；不新增依赖。

## 拆解与依赖
| 步 | 子目标 | 文件 | 验证 | 依赖 |
|---|---|---|---|---|
| 1 | `docs.css` 资产化并拆总览 / 知识库页 | `views/DocsView.tsx` | 构建产物 `DocsView-*.css`；`docs-overview.spec.ts`、`docs-tree.spec.ts` | 无 |
| 2 | 知识库页拆文档页 + 首页/目录空闲预热 | `components/docs/KbPage.tsx` | `docs-tree.spec.ts`；无占位闪屏 | 步 1 |
| 3 | 文档页拆编辑器（ref 透传）+ 空闲预热 + 过渡进入编辑 | `components/docs/DocPage.tsx` | `docs-editor.spec.ts`、`docs-edit-entry-chrome.spec.ts`、`docs-history.spec.ts` | 步 2 |
| 4 | 构建体积与切换耗时复测 | 临时脚本 + 任务卡证据 | 分块体积；总览 / 知识库 / 文档 / 编辑耗时 | 步 3 |

## 验收标准（可测）
- [x] 构建产物：`DocsView-*.js` 14.77KB（gzip 5.39KB）+ 独立 `DocsView-*.css` 74KB（gzip 12.0KB）；`KbPage-*.js` 31.79KB（gzip 9.77KB）；`DocPage-*.js` 193.22KB（gzip 58.33KB）；`DocEditor-*.js` 996.10KB（gzip 326.84KB）
- [x] 总览 / 知识库首页 / 文档页停留后空闲预热下一层，`saveData` 时跳过；页面切换不再闪现「正在载入…」占位
- [x] 进入编辑使用 `startTransition`，分块未就绪时保留阅读页而非「编辑器加载中…」占位；编辑器 `ref` 透传正常
- [x] 知识库相关 E2E：`docs-overview`、`docs-tree`、`docs-editor`、`docs-polish`、`docs-edit-entry-chrome`、`docs-history` 27 passed；`docs-assets`、`docs-editor-polish` 10 passed
- [x] `pnpm verify` 输出 `VERIFY_OK`

## 涉及文件（预期）
新增：`app/useIdlePreload.ts`（可复用的空闲预热 hook）、`components/docs/editor/docEditorLazy.ts`（编辑器懒加载 + 预热，顺带把 DocPage 收回 400 行以内）
修改：`views/DocsView.tsx`、`components/docs/KbPage.tsx`、`components/docs/DocPage.tsx`、`docs/tasks/README.md`、`CHANGELOG.md`

## 规模 / 风险
约 5 文件 / 约 90 行。风险：中低——`docs.css` 改为动态分块 CSS 后由 Vite 预加载器确保样式先于组件渲染；编辑器分块体积大（约 1MB），空闲预热会在文档页停留后额外下载一次，已用 `saveData` 与空闲槽规避影响；`startTransition` 只延后编辑态提交，阅读页在等待期间保持可交互。

## 验收证据
- 构建分块：`pnpm --filter @note/web build` → `DocsView-*.js 14.8 kB │ gzip 5.4 kB`、`DocsView-*.css 74 kB │ gzip 12.0 kB`、`KbPage-*.js 31.8 kB │ gzip 9.8 kB`、`DocPage-*.js 193.2 kB │ gzip 58.3 kB`、`DocEditor-*.js 996.1 kB │ gzip 326.8 kB`（优化前 DocsView 319KB 含内联 docs.css 与 KbPage/DocPage 静态链）
- 耗时实测（1280×860，预览服务）：总览→知识库页 56ms（已空闲预热）/ 40ms；知识库首页→文档页 18–29ms；文档页复开 30–34ms；文档页→编辑（已预热）61–66ms；无 Service Worker 冷分块：首页→总览 389ms、知识库页→新建文档 294ms（含建文档落库）、文档页→编辑 61ms
- 定向 E2E：`docs-overview/docs-tree/docs-editor/docs-polish/docs-edit-entry-chrome/docs-history` 27 passed；`docs-assets/docs-editor-polish` 10 passed
- 质量门：`pnpm verify` → VERIFY_OK
- M95-05 调整：bench 发现程序化点击入知识库时 `DocsOverview` 内层 Suspense 会闪占位，已将 `DocsOverview` 改为随 `DocsView` 同步渲染（`DocsView-*.js` 28.4KB / gzip 9.2KB），`KbPage` 懒加载与预热策略不变。

## 实际改动与偏差





（收尾时由 close-card 追加）
知识库拆包与分层加载：docs.css 改独立 CSS 资产，总览/知识库页/文档页/编辑器用 createLazyView 分级懒加载并在停留期空闲预热下一层；进入编辑用 startTransition 避免占位闪屏，DocPage 编辑器逻辑抽到 docEditorLazy.ts 保持文件 ≤400 行
