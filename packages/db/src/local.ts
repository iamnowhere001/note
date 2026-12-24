/**
 * 本地（Tauri rusqlite / Web sqlite-wasm）逻辑 schema：服务端表的超集。
 * 本地独有：同步列（server_rev / dirty / local_edit_seq）、tags / note_tags、notes_fts、
 * local_meta、drafts、outbox、review_seen、pending_mutations（待发队列，保证 mutationId 持久化）。
 */

const localV1 = /* sql */ `
CREATE TABLE notes (
  id                TEXT PRIMARY KEY,
  content           TEXT NOT NULL,
  created_at        INTEGER NOT NULL,
  client_created_at INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  deleted_at        INTEGER,
  conflict_of       TEXT,
  attachments_json  TEXT NOT NULL DEFAULT '[]',
  rev               INTEGER NOT NULL DEFAULT 1,
  last_device_id    TEXT NOT NULL DEFAULT '',
  -- 本地同步状态（§6.8）
  server_rev        INTEGER NOT NULL DEFAULT 0,
  dirty             INTEGER NOT NULL DEFAULT 0,
  local_edit_seq    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_notes_created ON notes(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notes_dirty   ON notes(dirty, server_rev) WHERE dirty = 1;

CREATE TABLE note_revisions (
  note_id          TEXT NOT NULL,
  rev              INTEGER NOT NULL,
  content          TEXT NOT NULL,
  pinned           INTEGER NOT NULL,
  deleted_at       INTEGER,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  updated_at       INTEGER NOT NULL,
  device_id        TEXT NOT NULL,
  PRIMARY KEY (note_id, rev)
);

CREATE TABLE tags (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE
);

CREATE TABLE note_tags (
  note_id  TEXT NOT NULL,
  tag_id   TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (note_id, tag_id)
);
CREATE INDEX idx_note_tags_tag ON note_tags(tag_id, note_id);

CREATE VIRTUAL TABLE notes_fts USING fts5(search_text, tokenize = 'unicode61 remove_diacritics 2');

CREATE TABLE settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  value_json TEXT NOT NULL,
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE local_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE drafts (
  key        TEXT PRIMARY KEY,
  content    TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE outbox (
  attachment_id TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('orig', 'thumb')),
  state         TEXT NOT NULL DEFAULT 'pending',
  attempts      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (attachment_id, kind)
);

CREATE TABLE pending_mutations (
  mutation_id  TEXT PRIMARY KEY,
  note_id      TEXT NOT NULL,
  base_rev     INTEGER NOT NULL,
  edit_seq     INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);

CREATE TABLE attachments (
  id           TEXT PRIMARY KEY,
  note_id      TEXT,
  mime         TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,
  thumb_sha256 TEXT,
  width        INTEGER,
  height       INTEGER,
  local_path   TEXT,
  created_at   INTEGER NOT NULL,
  detached_at  INTEGER
);

CREATE TABLE review_seen (
  note_id TEXT NOT NULL,
  shown_on TEXT NOT NULL,
  PRIMARY KEY (note_id, shown_on)
);
`;

/** v2：补齐 NoteStore 需要的客户端列（never_synced、settings 的 dirty/local_edit_seq/pending） */
const localV2 = /* sql */ `
ALTER TABLE notes ADD COLUMN never_synced INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN dirty INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN local_edit_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN pending_json TEXT;
`;

/** v3（M6-07）：本机版本历史（设备本地，不参与同步） */
const localV3 = /* sql */ `
CREATE TABLE note_history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id  TEXT NOT NULL,
  content  TEXT NOT NULL,
  saved_at INTEGER NOT NULL
);
CREATE INDEX idx_note_history_note ON note_history(note_id, saved_at DESC, id DESC);
`;

/** v4（M8-02 / ADR-0016）：时间胶囊解锁时间（NULL = 普通卡片） */
const localV4 = /* sql */ `
ALTER TABLE notes ADD COLUMN unlock_at INTEGER;
`;

/** v5（M44-01 / ADR-0029）：待发 mutation 类型（put 写入 / delete 彻底删除） */
const localV5 = /* sql */ `
ALTER TABLE pending_mutations ADD COLUMN kind TEXT NOT NULL DEFAULT 'put';
`;

/** v6（M48-01 / ADR-0031）：按真实查询计划重建本地索引，待发队列按 note_id 唯一并建索引 */
const localV6 = /* sql */ `
DROP INDEX idx_notes_created;
CREATE INDEX idx_notes_timeline ON notes(created_at DESC, id ASC);
DROP INDEX idx_notes_dirty;
CREATE INDEX idx_notes_dirty ON notes(local_edit_seq, updated_at) WHERE dirty = 1;
CREATE UNIQUE INDEX idx_pending_mutations_note ON pending_mutations(note_id);
`;

/** v7（M66-01 / ADR-0050）：知识库文档本地表、docs_fts、本机 doc_history 与待发实体类型 */
const localV7 = /* sql */ `
CREATE TABLE knowledge_bases (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  icon           TEXT,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  pinned         INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  deleted_at     INTEGER,
  rev            INTEGER NOT NULL DEFAULT 1,
  last_device_id TEXT NOT NULL DEFAULT '',
  server_rev     INTEGER NOT NULL DEFAULT 0,
  dirty          INTEGER NOT NULL DEFAULT 0,
  local_edit_seq INTEGER NOT NULL DEFAULT 0,
  never_synced   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_kb_list ON knowledge_bases(sort_order, created_at, id) WHERE deleted_at IS NULL;

CREATE TABLE docs (
  id                TEXT PRIMARY KEY,
  kb_id             TEXT NOT NULL,
  parent_id         TEXT,
  title             TEXT NOT NULL DEFAULT '',
  content           TEXT NOT NULL DEFAULT '',
  icon              TEXT,
  attachments_json  TEXT NOT NULL DEFAULT '[]',
  sort_order        INTEGER NOT NULL DEFAULT 0,
  pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at        INTEGER NOT NULL,
  client_created_at INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  deleted_at        INTEGER,
  conflict_of       TEXT,
  rev               INTEGER NOT NULL DEFAULT 1,
  last_device_id    TEXT NOT NULL DEFAULT '',
  server_rev        INTEGER NOT NULL DEFAULT 0,
  dirty             INTEGER NOT NULL DEFAULT 0,
  local_edit_seq    INTEGER NOT NULL DEFAULT 0,
  never_synced      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_docs_tree ON docs(kb_id, parent_id, sort_order, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_docs_updated ON docs(updated_at DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_docs_trash ON docs(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX idx_docs_parent ON docs(parent_id, sort_order);

CREATE VIRTUAL TABLE docs_fts USING fts5(search_text, tokenize = 'unicode61 remove_diacritics 2');

CREATE TABLE doc_history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id   TEXT NOT NULL,
  title    TEXT NOT NULL DEFAULT '',
  content  TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  name     TEXT
);
CREATE INDEX idx_doc_history_doc ON doc_history(doc_id, saved_at DESC, id DESC);

ALTER TABLE pending_mutations ADD COLUMN entity_type TEXT NOT NULL DEFAULT 'note';

ALTER TABLE attachments ADD COLUMN doc_id TEXT;
CREATE INDEX idx_attachments_doc ON attachments(doc_id);
`;

/** v8（M66-03）：待发队列唯一键从 note_id 改为 (entity_type, note_id)，允许卡片与知识库/文档同 id 共存 */
const localV8 = /* sql */ `
DROP INDEX idx_pending_mutations_note;
CREATE UNIQUE INDEX idx_pending_mutations_entity ON pending_mutations(entity_type, note_id);
`;

/** v9（M72-01 / ADR-0054）：文档域索引重建、脏队列索引与文档历史字节列 */
const localV9 = /* sql */ `
DROP INDEX idx_kb_list;
CREATE INDEX idx_kb_list ON knowledge_bases(sort_order, created_at, id);
CREATE INDEX idx_kb_dirty ON knowledge_bases(local_edit_seq, updated_at) WHERE dirty = 1;

DROP INDEX idx_docs_tree;
CREATE INDEX idx_docs_tree ON docs(kb_id, parent_id, sort_order, id);
CREATE INDEX idx_docs_dirty ON docs(local_edit_seq, updated_at) WHERE dirty = 1;
DROP INDEX idx_docs_updated;
DROP INDEX idx_docs_trash;
DROP INDEX idx_docs_parent;
DROP INDEX idx_attachments_doc;

ALTER TABLE doc_history ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
UPDATE doc_history SET bytes = LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(content AS BLOB)) + LENGTH(CAST(COALESCE(name, '') AS BLOB));
DROP INDEX idx_doc_history_doc;
CREATE INDEX idx_doc_history_doc ON doc_history(doc_id, saved_at DESC, id DESC, bytes);
`;

export const LOCAL_MIGRATIONS = [
  { version: 1, name: 'init', sql: localV1 },
  { version: 2, name: 'sync_columns', sql: localV2 },
  { version: 3, name: 'note_history', sql: localV3 },
  { version: 4, name: 'time_capsule', sql: localV4 },
  { version: 5, name: 'pending_kind', sql: localV5 },
  { version: 6, name: 'db_index_optimization', sql: localV6 },
  { version: 7, name: 'docs', sql: localV7 },
  { version: 8, name: 'pending_entity_unique', sql: localV8 },
  { version: 9, name: 'docs_index_optimization', sql: localV9 },
];
export const LATEST_LOCAL_SCHEMA_VERSION = LOCAL_MIGRATIONS[LOCAL_MIGRATIONS.length - 1]!.version;
