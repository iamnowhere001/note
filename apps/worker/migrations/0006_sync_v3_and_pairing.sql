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
