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