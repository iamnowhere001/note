# M102-01 · 文档与知识库 Markdown 导出（单篇 + 批量选择）

档位：M
何时读我：改文档导出（`domain/docs/export.ts`、`app/docsExport.ts`）、「导出」菜单入口或 `KbExportDialog` 时。上游：`docs/design/knowledge-base-docs.md`、`docs/architecture/overview.md` §2。

## 目标
1. 文档页右上角「…」菜单新增「导出」：把当前文档导出为单个 Markdown 文件（`# 标题` + 正文，与导入规则可回环）；编辑态先 flush 再取库内最新内容。
2. 知识库支持批量导出：知识库首页「…」菜单与总览卡片「…」菜单新增「导出知识库」，打开选择对话框（默认全选、可逐篇勾选 / 全选 / 取消全选），确认后打包为一个 ZIP，**一篇文档对应一个 `.md` 文件**（同名自动 `-2` 后缀）。
3. 全部在客户端离线完成：Web 走浏览器下载，桌面端走 `save_backup` 落盘到下载目录并提示可直接在访达显示。

## 非目标
不改协议 / schema / 同步 / 数据库；不打包文档内图片附件（`attachment:` 引用按原文保留）；不导出知识库描述与目录层级（ZIP 内平铺 `.md`）；不新增依赖；不改导入逻辑。

## 验收标准（可测）
- [x] `domain/docs/export.test.ts`：文件名净化（非法字符 / 首尾点与空格 / 超长截断 / 空标题回落「未命名文档」）、单篇渲染（标题 + 正文、空正文）、批量 ZIP 只含选中且未删文档、一篇一个 `.md`、同名去重、树前序顺序、ZIP 可被 `readZip` 读回且内容一致
- [x] 文档页「…」菜单出现「导出」，点击下载 `<标题>.md`（Playwright 下载内容含 `# 标题` 与正文；编辑态未保存内容也能导出）
- [x] 知识库首页「…」菜单出现「导出知识库」；对话框默认全选、取消一篇后导出按钮计数变化，导出 ZIP 只含所选文档且一篇一个 `.md`
- [x] 文案全部进 `docsCopy.ts`（无硬编码中文、无技术错误码）；空库时「导出知识库」禁用；新增样式只用 CSS 变量（无新增零散 px / !important）
- [x] `pnpm verify` 全绿；相关 E2E（`e2e/docs-export.spec.ts`）通过

## 视觉目标
参考：现有文档页「…」菜单与知识库首页「…」菜单；设置页 flomo 导入选择列表（`settings-flomo-list`）。
1. 菜单项与现有项同行同高：左侧 15px 图标 + 文案，「导出」位于「复制链接」与「移动到…」之间，「导出知识库」位于「删除」之前。
2. 选择对话框：标题 + 一句说明；「已选 x / y 篇」与「全选 / 取消全选」同一行；列表行 checkbox + 标题、发丝线分隔、树层级缩进、超过 48vh 滚动；底部右对齐「取消 / 导出 N 篇」。
3. 浅 / 深主题只用 tokens.css 变量；1440×900 浅色截图自评通过（`/tmp/export-dialog.png`、`/tmp/export-kb-menu.png`、`/tmp/export-doc-menu.png`，已人工复核）。

## 涉及文件（预期）
新增 `apps/web/src/domain/docs/export.ts`（+ 测试）、`apps/web/src/app/docsExport.ts`、`apps/web/src/components/docs/KbExportDialog.tsx`、`e2e/docs-export.spec.ts`；改 `DocPage.tsx`、`KbHome.tsx`、`DocsOverview.tsx`、`DocsKbCard.tsx`、`useDocsActions.ts`、`design/docsCopy.ts`、`styles/docs/kb-home.css`。

## 规模 / 风险
约 12 文件 / 约 350 行。风险：低——纯客户端导出，不碰同步与存储结构；桌面端复用既有 `save_backup` 落盘。

## 实际改动与偏差



- 落地 `domain/docs/export.ts`（文件名净化、`# 标题` + 正文渲染、树前序候选、批量 ZIP 一篇一个 `.md` 同名去重）与 `app/docsExport.ts`（Web 直接下载 / 桌面 `save_backup` 落盘 + 访达提示）；`useDocsActions` 增 `exportDocMarkdown` / `exportKbDocs`；文档页「…」菜单加「导出」，知识库首页「…」菜单加「导出知识库」并打开 `KbExportDialog` 多选对话框。
- 偏差：总览卡片 / 「常用」条目的「…」菜单未加导出入口（入口集中在知识库首页「…」菜单，控制改动文件数在 M 档内）；文档正文里的 `attachment:` 图片引用按原文保留，不随 ZIP 打包图片附件；ZIP 内 `.md` 平铺（不保留目录层级）。
- 验证：`export.test.ts` 11 passed；`e2e/docs-export.spec.ts` 3 passed；`pnpm verify` → `VERIFY_OK（6.7s）`。
新增文档单篇导出与知识库批量导出（多选对话框 → 一篇一个 .md 的 ZIP）；Web 直接下载、桌面走 save_backup；未改协议、schema 与同步。
