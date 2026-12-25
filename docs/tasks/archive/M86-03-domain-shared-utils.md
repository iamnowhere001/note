# M86-03 · 领域层零散工具去重：hashText / truncate / isRecord

何时读我：改 `domain/common/text.ts`、`domain/common/guards.ts` 或 `domain/{ai,walk,map,about,transfer}` 中相关工具导入时。

## 背景与痛点
- FNV-1a 32 位 `hashText` 在批注缓存键、漫步默认提示、地图解读键与地图布局抖动各自复制 4 份；`truncate` 在更新说明与更新日志各复制 1 份；`isRecord` 在大模型 JSON 解析、快照校验与备份导入各复制 1 份。
- 同一算法多处维护，后续改算法或修边界容易漏改；ZIP 魔数已统一到 `domain/transfer/zip.ts`，本次只复核不重复实现。

## 目标
1. 新增 `domain/common/text.ts` 提供唯一 `hashText`（FNV-1a 32 位）与 `truncate`（按码点截断并补 `…`），替换 4 处 `hashText` 与 2 处 `truncate` 局部实现。
2. 新增 `domain/common/guards.ts` 提供唯一 `isRecord`，替换 3 处局部实现（含 `llm.ts`、`snapshot.ts`、`backupImport.ts`）。
3. 保留既有导出兼容：`annotationKeys.ts` / `annotation.ts`、`mapLayout.ts` 的 `hashText` 与 `llm.ts` 的 `isRecord` 仍可导入且引用同一实现。

## 非目标
不改 FNV-1a 算法、截断长度/省略号语义与 `isRecord` 判定；不改 `contentHash`（64 位双 FNV）与 `paste.ts` 的带提示截断；不改 ZIP 读写；不新增依赖；不改未提交的外部 M85 文件。

## 验收标准（可测）
- [x] 新增 `domain/common/text.test.ts` 与 `guards.test.ts`：覆盖 FNV-1a 标准向量、无符号 32 位、按码点截断（含 emoji 不拆代理对、空串与 max=0）、`isRecord` 对对象/数组/null/原始值判定，并验证 `annotationKeys` / `mapLayout` / `llm` 的兼容导出引用同一实现
- [x] `guide.ts`、`mapInsight.ts`、`mapLayout.ts`、`annotationKeys.ts` 不再各自实现 FNV-1a；`releaseNotes.ts`、`changelog.ts` 不再各自实现 `truncate`；`llm.ts`、`snapshot.ts`、`backupImport.ts` 不再各自实现 `isRecord`
- [x] `isZipBytes` 仍为 `domain/transfer/zip.ts` 唯一实现（`SettingsTransfer` / `backupImport.ts` / `flomo.ts` 复用），无新增 ZIP 魔数判断
- [x] 相关领域单测与 `pnpm check` 通过；`pnpm verify` 仅受并发未提交 M85 影响（见尾注）

## 验收证据
- 先红：`pnpm --filter @note/web exec vitest run src/domain/common/text.test.ts src/domain/common/guards.test.ts` 失败（`./text.ts` / `./guards.ts` 不存在）→ 绿：同命令 2 文件 5 用例通过
- 回归：影响域单测 12 文件 82 用例通过（common / annotation / llm / guide / mapInsight / cognitiveMap / releaseNotes / changelog / recall questions / backupImport / flomo 等）
- 质量门：`pnpm check`（12 tasks successful）；`pnpm verify:guards` / `verify:docs-facts` 仅受并发未提交 M85-01 拖累（`DocPage.tsx` 401 行、`knowledge-base-docs.md` 523 行、活区卡数）
- 复核：`0x811c9dc5` 仅剩 `common/text.ts` 与 flomo 64 位双 FNV（`contentHash`，语义不同）；`isRecord` 仅剩 `common/guards.ts`；`isZipBytes` 仍只有 `transfer/zip.ts` 一处定义

## 涉及文件（预期）
- 新增：`apps/web/src/domain/common/text.ts`、`text.test.ts`、`guards.ts`、`guards.test.ts`
- 修改：`apps/web/src/domain/ai/annotationKeys.ts`、`ai/llm.ts`、`walk/guide.ts`、`map/mapInsight.ts`、`map/mapLayout.ts`、`about/releaseNotes.ts`、`about/changelog.ts`、`transfer/snapshot.ts`、`transfer/backupImport.ts`
- 文档：`docs/tasks/M86-03-domain-shared-utils.md`、`docs/tasks/README.md`

## 规模 / 风险
约 13 文件 / 80 增减行（净减少）；风险：FNV-1a 返回值须保持无符号 32 位、`truncate` 须保持按 Unicode 码点计数且不改变输出文本。

## 实际改动与偏差

新增 domain/common/text.ts（hashText、truncate）与 guards.ts（isRecord），替换 4 处 FNV-1a、2 处截断与 3 处记录守卫（mapInsight 同步复用）；保留 annotationKeys / mapLayout / llm 兼容导出；复核 isZipBytes 唯一实现。
