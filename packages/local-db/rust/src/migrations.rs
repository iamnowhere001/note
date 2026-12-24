//! 本地 schema 迁移：SQL 必须与 `packages/db/src/local.ts` 完全一致（由 TS 侧 parity 测试校验）。
//! Rust 端版本记录在 `PRAGMA user_version`（v3.0 §5.5）。

use std::path::{Path, PathBuf};

use rusqlite::{Connection, Result as SqlResult};

pub const LOCAL_V1: &str = r#"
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
"#;

pub const LOCAL_V2: &str = r#"
ALTER TABLE notes ADD COLUMN never_synced INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN dirty INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN local_edit_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN pending_json TEXT;
"#;

/// v3（M6-07）：本机版本历史（设备本地，不参与同步）
pub const LOCAL_V3: &str = r#"
CREATE TABLE note_history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id  TEXT NOT NULL,
  content  TEXT NOT NULL,
  saved_at INTEGER NOT NULL
);
CREATE INDEX idx_note_history_note ON note_history(note_id, saved_at DESC, id DESC);
"#;

/// v4（M8-02 / ADR-0016）：时间胶囊解锁时间（NULL = 普通卡片）
pub const LOCAL_V4: &str = r#"
ALTER TABLE notes ADD COLUMN unlock_at INTEGER;
"#;

/// v5（M44-01 / ADR-0029）：待发 mutation 类型（put 写入 / delete 彻底删除）
pub const LOCAL_V5: &str = r#"
ALTER TABLE pending_mutations ADD COLUMN kind TEXT NOT NULL DEFAULT 'put';
"#;

/// v6（M48-01 / ADR-0031）：按真实查询计划重建本地索引，待发队列按 note_id 唯一并建索引
pub const LOCAL_V6: &str = r#"
DROP INDEX idx_notes_created;
CREATE INDEX idx_notes_timeline ON notes(created_at DESC, id ASC);
DROP INDEX idx_notes_dirty;
CREATE INDEX idx_notes_dirty ON notes(local_edit_seq, updated_at) WHERE dirty = 1;
CREATE UNIQUE INDEX idx_pending_mutations_note ON pending_mutations(note_id);
"#;

/// v7（M66-01 / ADR-0050）：知识库文档本地表、docs_fts、本机 doc_history 与待发实体类型
pub const LOCAL_V8: &str = r#"
DROP INDEX idx_pending_mutations_note;
CREATE UNIQUE INDEX idx_pending_mutations_entity ON pending_mutations(entity_type, note_id);
"#;

pub const LOCAL_V7: &str = r#"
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
"#;

/// v9（M72-01 / ADR-0054）：文档域索引重建、脏队列索引与文档历史字节列
pub const LOCAL_V9: &str = r#"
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
"#;

pub const MIGRATIONS: &[(i64, &str)] = &[
    (1, LOCAL_V1),
    (2, LOCAL_V2),
    (3, LOCAL_V3),
    (4, LOCAL_V4),
    (5, LOCAL_V5),
    (6, LOCAL_V6),
    (7, LOCAL_V7),
    (8, LOCAL_V8),
    (9, LOCAL_V9),
];

pub fn latest_version() -> i64 {
    MIGRATIONS.last().map(|(v, _)| *v).unwrap_or(0)
}

pub fn schema_version(conn: &Connection) -> SqlResult<i64> {
    conn.query_row("PRAGMA user_version", [], |r| r.get(0))
}

/// 按版本号顺序执行迁移；每个迁移独立事务，失败回滚且不写版本号。
pub fn apply_migrations(conn: &Connection) -> SqlResult<i64> {
    apply_migrations_to(conn, MIGRATIONS)
}

pub fn apply_migrations_to(conn: &Connection, migrations: &[(i64, &str)]) -> SqlResult<i64> {
    let mut current = schema_version(conn)?;
    let mut ordered = migrations.to_vec();
    ordered.sort_by_key(|(v, _)| *v);
    for (version, sql) in ordered {
        if version <= current {
            continue;
        }
        conn.execute_batch("BEGIN IMMEDIATE")?;
        let res = (|| -> SqlResult<()> {
            conn.execute_batch(sql)?;
            conn.execute_batch(&format!("PRAGMA user_version = {version}"))?;
            Ok(())
        })();
        match res {
            Ok(()) => {
                conn.execute_batch("COMMIT")?;
                current = version;
            }
            Err(err) => {
                let _ = conn.execute_batch("ROLLBACK");
                return Err(err);
            }
        }
    }
    Ok(current)
}

/// 升级前备份 `.bak.<毫秒时间戳>`，只保留最近 `keep` 份（v3.0 §5.5）。
pub fn backup_before_migrate(db_path: &Path, keep: usize) -> std::io::Result<Option<PathBuf>> {
    if !db_path.exists() {
        return Ok(None);
    }
    let dir = db_path.parent().unwrap_or_else(|| Path::new("."));
    let file_name = db_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("note.db")
        .to_string();
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let backup = dir.join(format!("{file_name}.bak.{ts}"));
    std::fs::copy(db_path, &backup)?;

    let prefix = format!("{file_name}.bak.");
    let mut backups: Vec<PathBuf> = std::fs::read_dir(dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with(&prefix))
                .unwrap_or(false)
        })
        .collect();
    backups.sort();
    while backups.len() > keep {
        let old = backups.remove(0);
        let _ = std::fs::remove_file(old);
    }
    Ok(Some(backup))
}
