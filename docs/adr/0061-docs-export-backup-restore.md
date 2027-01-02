# ADR-0061 · 知识库与文档纳入本地导出、每周备份与恢复

状态：采纳（2026-12-28，M145-01；体检 P0：文档不在「导出全部数据」与每周 R2 备份里，清空本地却会清掉文档）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
知识库与文档已是一等实体（ADR-0049/0050），具备同步与本机历史，但数据搬运链路仍只覆盖卡片：
- 本地导出 ZIP 只有 `notes.json`、按月 Markdown、附件与 manifest；`StoreSnapshot` 仅含 notes/pending/setting/meta。
- 每周 R2 逻辑备份 `buildBackupLines` 只产出 note/revision/attachment/setting/change 行；`scripts/backup-restore.mjs` 也只回写这些表。
- 「清空本地数据」调用 `clearAll()` 会同时清空 docs/kbs；用户导出「全部数据」后清库/换机/服务器丢失，长文会整体丢失。
- 「导出知识库」只有扁平 Markdown，丢 id、树层级、时间戳与附件关联，且不能直接还原。

## 决策
- **格式只增不改**：导出 ZIP 在 v1 基础上新增 `knowledge-bases.json`、`docs.json`（保留 id、父级、排序、时间戳、置顶、图标、附件 id、rev 与 dirty 字段）与 `docs/<清洗后的知识库名>/<清洗后的树路径>.md`（正文前写 `# 标题`，供人读）。`manifest.counts` 只增 `knowledgeBases`、`docs` 两个可选计数字段；旧备份缺字段时按 0 处理且不判校验失败。`EXPORT_SCHEMA_VERSION` 保持 1（新增文件为可选扩展，旧客户端仍只读 `notes.json`）。
- **文档目录与路径安全**：知识库名、文档标题做跨平台文件名清洗（去 `\/:*?"<>|` 与控制字符、尾部点/空格、Windows 保留名、限 80 字节、重名加 `-2`、空标题用「未命名文档」）。导出 Markdown 不改写正文引用（保持 `attachment:<id>` / `doc:<id>` 原样），JSON 是还原的权威格式；不改写引用是相对设计草图的已知取舍（见任务卡）。
- **每周备份行类型扩展**：JSONL 新增 `kb`、`doc` 行；`attachment` 行新增可选 `docId`；`BackupCounts` 只增 `knowledgeBases`、`docs` 两个可选核对键；`BACKUP_VERSION` 保持 1（旧解析器忽略未知行类型，新解析器兼容旧备份）。
- **恢复**：`scripts/backup-restore.mjs` 解析 `kb`/`doc` 行并写入 `knowledge_bases`、`docs` 与 `attachments.doc_id`；旧备份（无 kb/doc 行）仍只还原卡片。客户端导入 ZIP 时按 id 还原知识库与文档树（覆盖模式先清文档域再写入；旧备份无文档段时不动本机文档）；合并模式只追加本机不存在的 id。导入的文档标记 `dirty` 以走正常同步推送（不直接写 D1）。本机文档历史与阅读位置继续不入备份（设备本地偏好）。
- **清空与预览文案如实**：清空本地数据说明补上知识库与文档；导入预览增加知识库 / 文档计数。

## 备选与否决理由
- **只导出扁平 Markdown**：无法还原 id、树、排序与附件关联，且清库后导入会变成一堆同名根文档。否决。
- **把文档塞进 `notes.json` 单一文件**：旧解析器会因未知实体报错或丢字段；破坏既有格式边界。否决。
- **恢复脚本直接写 D1 文档行但不带 doc 附件归属**：文档图片会变成孤儿附件被 GC。否决。

## 兼容性与后果
- 旧导出 ZIP / 旧 JSON 仍可导入（无文档段，只恢复卡片）；新导出 ZIP 在旧客户端只恢复卡片并忽略文档文件（不报错）。
- 备份文件体积随文档增长；仍按 gzip 分片 ≤ 4MB 上传。文档附件二进制与卡片附件一样只备份元数据（`docId` 关联），附件对象依赖 R2/本机可得文件，恢复时由客户端按 id 回拉或从导出包图片字节恢复。
- 不改协议、服务端 schema 与同步状态机；不改 `StoreSnapshot`（卡片快照保持原样）。

## 验收与回滚
- 验收：单测覆盖导出 ZIP 含知识库/文档文件与附件、ZIP 导入覆盖/合并还原文档、每周备份 kb/doc 行与计数核对、`backup-restore.mjs` 恢复出 `knowledge_bases`/`docs`/`attachments.doc_id`；相关 E2E（导出 → 清空 → 导入还原知识库文档）通过；`pnpm verify` 全绿。
- 回滚：导出 / 导入 / 备份对文档段的处理各自独立，可按提交 revert；旧格式始终兼容，无迁移。