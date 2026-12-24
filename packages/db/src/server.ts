/**
 * 服务端（D1）最小同步状态库。v3.0 §6.1。
 * 规则：只增不改已发布的迁移；每个迁移必须有「空库 → 最新」测试。
 * 服务端没有 FTS、没有 search_text、没有 tags / note_tags、没有 user_id（单实例单账号）。
 */

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

const m0001 = /* sql */ `
CREATE TABLE account (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  email         TEXT NOT NULL,
  auth_salt     TEXT NOT NULL,
  auth_kdf      TEXT NOT NULL,
  auth_key_hash TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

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
  last_device_id    TEXT NOT NULL
);
CREATE INDEX idx_notes_created ON notes(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notes_pinned  ON notes(pinned, created_at DESC) WHERE deleted_at IS NULL AND pinned = 1;
CREATE INDEX idx_notes_trash   ON notes(deleted_at) WHERE deleted_at IS NOT NULL;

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

CREATE TABLE changes (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  op          TEXT NOT NULL,
  rev         INTEGER NOT NULL,
  payload     TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (entity_type, entity_id, rev)
);
CREATE INDEX idx_changes_entity ON changes(entity_type, entity_id, rev);

CREATE TABLE mutation_results (
  mutation_id   TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE attachments (
  id           TEXT PRIMARY KEY,
  note_id      TEXT,
  mime         TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,
  thumb_sha256 TEXT,
  created_at   INTEGER NOT NULL,
  detached_at  INTEGER
);
CREATE INDEX idx_attachments_note ON attachments(note_id);
CREATE INDEX idx_attachments_gc   ON attachments(detached_at, created_at);

CREATE TABLE settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  value_json TEXT NOT NULL,
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  platform     TEXT NOT NULL,
  last_seen_at INTEGER,
  last_cursor  INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  revoked_at   INTEGER
);

CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,
  device_id    TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  expires_at   INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER,
  refreshed_at INTEGER,
  revoked_at   INTEGER
);
`;

const m0002 = /* sql */ `
CREATE TABLE api_tokens (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  token_hash      TEXT NOT NULL UNIQUE,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  revoked_at      INTEGER,
  rl_window_start INTEGER NOT NULL DEFAULT 0,
  rl_count        INTEGER NOT NULL DEFAULT 0
);
`;

const m0003 = /* sql */ `
CREATE TABLE passkeys (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  public_key   TEXT NOT NULL,
  sign_count   INTEGER NOT NULL DEFAULT 0,
  transports   TEXT NOT NULL DEFAULT '[]',
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE webauthn_challenges (
  challenge  TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
`;

const m0004 = /* sql */ `
ALTER TABLE notes ADD COLUMN unlock_at INTEGER;
ALTER TABLE note_revisions ADD COLUMN unlock_at INTEGER;
`;

const m0005 = /* sql */ `
CREATE TABLE blobs (
  key   TEXT NOT NULL,
  chunk INTEGER NOT NULL,
  data  BLOB NOT NULL,
  PRIMARY KEY (key, chunk)
);

CREATE TABLE setup_state (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
`;

const m0006 = /* sql */ `
-- changes 只存索引（快照在 pull 时 JOIN 主表），并新增一次性配对链接表
CREATE TABLE changes_v3 (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  op          TEXT NOT NULL,
  rev         INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (entity_type, entity_id, rev)
);
INSERT INTO changes_v3 (seq, entity_type, entity_id, op, rev, created_at)
  SELECT seq, entity_type, entity_id, op, rev, created_at FROM changes;
DROP TABLE changes;
ALTER TABLE changes_v3 RENAME TO changes;
CREATE INDEX idx_changes_entity ON changes(entity_type, entity_id, rev);
CREATE INDEX idx_changes_created ON changes(created_at);

CREATE TABLE pair_tokens (
  id                   TEXT PRIMARY KEY,
  token_hash           TEXT NOT NULL UNIQUE,
  created_by_device_id TEXT NOT NULL,
  created_at           INTEGER NOT NULL,
  expires_at           INTEGER NOT NULL,
  used_at              INTEGER,
  used_by_device_id    TEXT
);
CREATE INDEX idx_pair_tokens_expires ON pair_tokens(expires_at);
`;

const m0007 = /* sql */ `
-- M48-01 / ADR-0031：按真实查询计划重建索引，移除从未命中的冗余索引
DROP INDEX idx_changes_entity;      -- 与 UNIQUE(entity_type, entity_id, rev) 自动索引同列
DROP INDEX idx_changes_created;     -- changes 裁剪按主键 seq 范围扫描，无查询按 created_at 过滤
DROP INDEX idx_notes_pinned;        -- 没有按 pinned 过滤/排序的查询

DROP INDEX idx_notes_created;
CREATE INDEX idx_notes_created ON notes(created_at DESC, id DESC) WHERE deleted_at IS NULL;

DROP INDEX idx_attachments_gc;
CREATE INDEX idx_attachments_gc ON attachments(note_id, COALESCE(detached_at, created_at));

CREATE INDEX idx_note_revisions_updated ON note_revisions(updated_at);
CREATE INDEX idx_mutation_results_created ON mutation_results(created_at);
CREATE INDEX idx_sessions_device ON sessions(device_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);
CREATE INDEX idx_sessions_revoked ON sessions(revoked_at) WHERE revoked_at IS NOT NULL;
CREATE INDEX idx_pair_tokens_creator ON pair_tokens(created_by_device_id, created_at DESC);
CREATE INDEX idx_webauthn_challenges_expires ON webauthn_challenges(expires_at);
`;

const m0008 = /* sql */ `
-- M66-01 / ADR-0050：知识库与文档（服务端只存 Markdown 源与元数据，不建历史/派生列）
CREATE TABLE knowledge_bases (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  icon TEXT, sort_order INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER,
  rev INTEGER NOT NULL DEFAULT 1, last_device_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_kb_list ON knowledge_bases(sort_order, created_at, id) WHERE deleted_at IS NULL;

CREATE TABLE docs (
  id TEXT PRIMARY KEY, kb_id TEXT NOT NULL, parent_id TEXT,
  title TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '', icon TEXT,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at INTEGER NOT NULL, client_created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  deleted_at INTEGER, conflict_of TEXT, rev INTEGER NOT NULL DEFAULT 1,
  last_device_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_docs_tree ON docs(kb_id, parent_id, sort_order, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_docs_updated ON docs(updated_at DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_docs_trash ON docs(deleted_at) WHERE deleted_at IS NOT NULL;

ALTER TABLE attachments ADD COLUMN doc_id TEXT;
CREATE INDEX idx_attachments_doc ON attachments(doc_id);
`;

const m0009 = /* sql */ `
-- M72-01 / ADR-0054：文档域按查询计划重建索引，移除未命中索引并覆盖孤儿附件 doc_id 过滤
DROP INDEX idx_kb_list;
DROP INDEX idx_docs_tree;
DROP INDEX idx_docs_updated;
DROP INDEX idx_attachments_doc;

CREATE INDEX idx_kb_trash ON knowledge_bases(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX idx_docs_kb ON docs(kb_id, id);

DROP INDEX idx_attachments_gc;
CREATE INDEX idx_attachments_gc ON attachments(note_id, COALESCE(detached_at, created_at), doc_id);
`;

export const SERVER_MIGRATIONS: Migration[] = [
  { version: 1, name: 'init', sql: m0001 },
  { version: 2, name: 'api_tokens', sql: m0002 },
  { version: 3, name: 'passkeys', sql: m0003 },
  { version: 4, name: 'time_capsule', sql: m0004 },
  { version: 5, name: 'd1_storage_and_setup', sql: m0005 },
  { version: 6, name: 'sync_v3_and_pairing', sql: m0006 },
  { version: 7, name: 'db_index_optimization', sql: m0007 },
  { version: 8, name: 'docs', sql: m0008 },
  { version: 9, name: 'docs_index_optimization', sql: m0009 },
];

/** 与 apps/worker/migrations 下文件名一一对应；Worker 自迁移写入 d1_migrations 的 name 与此一致 */
export const SERVER_MIGRATION_FILES = [
  '0001_init.sql',
  '0002_api_tokens.sql',
  '0003_passkeys.sql',
  '0004_time_capsule.sql',
  '0005_d1_storage_and_setup.sql',
  '0006_sync_v3_and_pairing.sql',
  '0007_db_index_optimization.sql',
  '0008_docs.sql',
  '0009_docs_index_optimization.sql',
] as const;
export const LATEST_SERVER_SCHEMA_VERSION = SERVER_MIGRATIONS[SERVER_MIGRATIONS.length - 1]!.version;
