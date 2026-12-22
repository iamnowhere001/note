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