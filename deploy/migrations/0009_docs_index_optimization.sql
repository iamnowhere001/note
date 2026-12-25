-- M72-01 / ADR-0054：文档域按查询计划重建索引，移除未命中索引并覆盖孤儿附件 doc_id 过滤
DROP INDEX idx_kb_list;
DROP INDEX idx_docs_tree;
DROP INDEX idx_docs_updated;
DROP INDEX idx_attachments_doc;

CREATE INDEX idx_kb_trash ON knowledge_bases(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX idx_docs_kb ON docs(kb_id, id);

DROP INDEX idx_attachments_gc;
CREATE INDEX idx_attachments_gc ON attachments(note_id, COALESCE(detached_at, created_at), doc_id);
