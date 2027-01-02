# ADR-0050 · 知识库文档数据模型与同步协议（服务端零解析、无历史与 diff3）

状态：采纳（2026-12-24，M65-02）
复审：2027-04（触发：季度规则审计或相关决策调整）

## 背景
知识库文档需要多设备同步、冲突不丢内容、旧客户端不受影响，同时必须守住 Cloudflare 免费层硬约束（单请求 10ms CPU、D1 500MB、计算只在客户端）。把 Markdown diff3、服务端文档历史、FTS 或派生列放在 Worker 会打穿 CPU/容量预算；文档体积（上限 100k 码元）也远大于卡片。完整表结构、字段与裁决矩阵见 `docs/design/knowledge-base-docs.md` §5–§6。

## 决策
- **服务端 D1（`0008_docs.sql`，只增不改，同步 `deploy/migrations/`）**：新增 `knowledge_bases`、`docs` 两表（字段同 `notes` 同构语义 + `kb_id`/`parent_id`/`title`/`icon`/`sort_order`/`attachments_json`/`deleted_at`/`conflict_of`/`rev`/`last_device_id` 与对应部分索引），`attachments` 增 `doc_id` 列与索引；`changes.entity_type` 增 `'kb' | 'doc'`（TEXT 列不改表）。不建 `doc_revisions`、`word_count`、`search_text`、标签或成员表；图标只存 32 个 emoji 白名单或 `NULL`。
- **本地 SQLite 迁移 v7（TS 与 Rust 同一份 SQL）**：`packages/db/src/local.ts`、`packages/local-db/src/migrations.ts`、`packages/local-db/rust/src/migrations.rs` 三处同步并过 parity/契约测试；新增 `knowledge_bases`、`docs`（含 `server_rev`/`dirty`/`local_edit_seq`/`never_synced`）、`docs_fts(search_text)`（FTS5 `unicode61`，rowid 取 `docs.rowid`，CJK bigram + 精确后过滤）、本机 `doc_history(id, doc_id, title, content, saved_at, name)`；`pending_mutations` 增 `entity_type TEXT NOT NULL DEFAULT 'note'`（`note | kb | doc`，`note_id` 列继续承载通用实体 id）；`local_meta` 增文档偏好键。`doc_history` 不入同步/导出/备份/FTS。
- **同步协议 v3 纯加法**：新增 mutation `kb.put`、`doc.put`、`doc.delete`（物理彻底删除，同 ADR-0029 语义）、`kb.delete`；`PushResult` 增可选 `kb` / `doc` / `conflictCopy`；`PullChange` / `SnapshotResponse` 增可选 `kb` / `doc` 快照。`POST /api/v1/sync` 增可选 `entities?: ('note'|'setting'|'kb'|'doc')[]`，`GET pull` / `GET snapshot` 增同名查询参数；**缺省等价于 `['note','setting']`**，新客户端始终声明全部四种。`PROTOCOL_VERSION` 保持 3。
- **游标陷阱与一次性文档快照**：`nextCursor` / `hasMore` 必须按原始 `changes` 行（不过滤实体）计算并推进，仅按能力过滤实体组装响应、按已装入实体统计 ≤512KB 字节预算；过滤后为空也下发新游标。新客户端在 `local_meta.docs_snapshot_done` 缺失时先执行一次性文档快照（`knowledgeBases` / `docs` 按 id keyset 分页，含软删墓碑；记住首页 `snapshotCursor`，全部页应用完再增量 pull；本地 `dirty` / 有待发的行不被快照覆盖；中断可幂等续跑）。
- **冲突裁决（同 note CAS；`doc` 为远端快照，`conflictCopy` 服务端生成）**：`remote.rev == baseRev` 接受；不一致但内容/元数据全同则幂等吸收；不一致且不同 → 原文保留远端，用本地已发 payload 新建冲突副本（新 UUID、`conflict_of=原 id`、同 `kb_id`/`parent_id`、标题加「（冲突副本）」）。本地软删遇远端更新 → 删除意图胜出，远端正文进入墓碑（30 天可恢复）；`gone` 时原文档不复活，本地非删除内容变新冲突副本；`kb.delete` 库内仍有 docs 行返回 `conflict`；`kb.put` 冲突保留远端元数据并轻提示。冲突副本与原文共享同一附件 id（`attachments_json` 记账、不复制 R2 对象），孤儿 GC 以 notes + docs 引用并集判断并沿用 7 天解绑保护。
- **调度与限额**：出站顺序 `doc.delete`/`kb.delete` 栅栏 → dirty 文档（2s 防抖、持续输入最长 15s、失焦/切路由/页面隐藏/立即 flush；重量 ≤200k 码元、大文档单独成批）→ dirty 卡片 → settings；既有卡片 450ms 防抖不动。限额初值写入共享 Zod/纯函数（spike 实测后再由后续 ADR 微调）：标题 200 / 知识库名 120 / 描述 500 码元，正文 100 000 UTF-16 码元（80% 轻提示、到顶阻止增长），`attachmentIds` ≤30，树深 8，单批 push 文本 ≤200k 码元，快照/pull 单页有效载荷 ≤512KB（至少 1 个实体保证前进），本地落库 400ms 防抖，本机历史 30 条/篇且单篇累计 ≤2MB（60s 合并、内容相同不新增、超限丢最旧并按每 10 条留 1 稀疏化），粘贴 HTML 原文 ≤2MB / 转换结果 ≤100k 码元 / 内嵌图单张 ≤5MB、单次 ≤20 张、合计 ≤20MB。
- **服务端不做的事**：零 Markdown 解析、零 diff3、零服务端文档历史与派生列；Worker 只做 Zod 长度/枚举校验 + 单 `db.batch()`（doc 行 + changes + mutation_results + 附件绑定 + 冲突兜底）；维护 Cron（ADR-0026）扩展清理 30 天文档墓碑、已到期知识库及文档并解除附件归属，孤儿附件检查 notes+docs 并集；`usage`/导出容量口径随实际表补充。
- **新客户端 + 旧服务端**：未知 mutation 被 Zod 拒绝返回 `invalid`，客户端保留本地内容并进入「待服务器升级」屏蔽态（提示一次，升级后自动重推），不丢内容。

## 备选与否决理由
- 服务端保存 `doc_revisions` 并做 diff3：大文档快照会快速吃满 D1 500MB，diff3 与序列化计入 10ms CPU；且单作者文档冲突用「原文 + 冲突副本」更可解释；否决。
- 文档只存本机不同步：与「多设备同一知识库」目标冲突；否决。
- 把文档塞进 `notes` 表 + JSON 字段：树、知识库归属、FTS、回收站与限额语义全部缠绕，迁移与 Rust parity 风险高；否决。
- 首次升级用新表 SQL 批量导入旧卡片：无意义且产生双份数据；旧客户端由能力协商自然跳过文档实体，新客户端靠一次性快照补齐；否决。

## 兼容性与后果
- 旧客户端不声明 `kb`/`doc`，响应里不会出现这些实体，游标仍越过文档变更；升级后由 `docs_snapshot_done` 一次性快照补齐，不会漏或死循环。
- 本地迁移 v6→v7 幂等；`pending_mutations` 旧行默认 `'note'` 语义不变；`packages/local-db` 需扩 kb/docs CRUD、dirty/pending 与 docs FTS，Rust 实现过 parity/契约测试。
- D1 容量：10 万码元文档约 0.1–0.3MB/篇，无历史与派生列，个人数百篇远低于 500MB；`doc.put` 单批不解析正文，CPU 预算与 `note.put` 同量级（spike 实测后锁批量与字节门）。
- 协议仍为 v3，无需 426；旧备份（无文档）继续可恢复，新备份携带文档见实施卡 M69-02。

## 验收与回滚
- 先红后绿：M66-01 契约/迁移 parity/schema 单测；M66-02 `pnpm test:sync` + Worker 新旧客户端混跑、冲突副本、快照中断续跑、字节截断、维护清理矩阵全绿；`pnpm verify` 全绿。
- 回滚：`0008_docs.sql` 只增不改，旧 Worker 与旧客户端忽略新表；客户端隐藏知识库入口即可停止使用，文档数据仍保留在本地与 D1，不丢卡片数据。