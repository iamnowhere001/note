//! Rust LocalDb：rusqlite 单写者实现，与 TS/WASM 版共用同一套契约。

use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};

use crate::doc_history;
use crate::docs;
use crate::migrations::{apply_migrations, backup_before_migrate, latest_version, schema_version};
use crate::rows::{row_to_note, NOTE_COLUMNS};
use crate::search::{build_search_text, search_notes};
use crate::state;
use crate::tags::unique_tags;
use crate::types::{
    ExecResponse, LocalDbError, LocalNote, LocalSetting, NoteHistoryEntry, PendingMutation, SearchHit,
    SnapshotData, StoreOp, SyncMeta, TagCount,
};

pub struct LocalDb {
    pub(crate) conn: Connection,
    tx_depth: u32,
}

const SAVEPOINT_SQL: [&str; 4] = [
    "SAVEPOINT note_sp_0",
    "SAVEPOINT note_sp_1",
    "SAVEPOINT note_sp_2",
    "SAVEPOINT note_sp_3",
];
const RELEASE_SQL: [&str; 4] = [
    "RELEASE note_sp_0",
    "RELEASE note_sp_1",
    "RELEASE note_sp_2",
    "RELEASE note_sp_3",
];
const ROLLBACK_SQL: [&str; 4] = [
    "ROLLBACK TO note_sp_0",
    "ROLLBACK TO note_sp_1",
    "ROLLBACK TO note_sp_2",
    "ROLLBACK TO note_sp_3",
];

impl LocalDb {
    pub fn open_in_memory() -> Result<Self, LocalDbError> {
        let conn = Connection::open_in_memory()?;
        let db = Self { conn, tx_depth: 0 };
        apply_migrations(&db.conn)?;
        Ok(db)
    }

    /// 打开磁盘数据库；升级前自动备份 .bak（保留最近 3 份），WAL + foreign_keys + busy_timeout。
    pub fn open(path: &Path) -> Result<Self, LocalDbError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| LocalDbError::Other(format!("无法创建数据库目录：{e}")))?;
        }
        if path.exists() {
            let probe = Connection::open(path)?;
            let version = schema_version(&probe).unwrap_or(0);
            drop(probe);
            if version > 0 && version < latest_version() {
                backup_before_migrate(path, 3)
                    .map_err(|e| LocalDbError::Other(format!("备份数据库失败：{e}")))?;
            }
        }
        let conn = Connection::open(path)?;
        // WAL 下 synchronous=NORMAL 已足够安全（崩溃不丢已提交事务，仅断电可能回滚最后一个事务），
        // 避免每次提交都 fsync；临时表/索引放内存，页缓存 8MB 覆盖个人卡片库常用工作集。
        conn.execute_batch(
            "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -8000;",
        )?;
        let db = Self { conn, tx_depth: 0 };
        apply_migrations(&db.conn)?;
        Ok(db)
    }

    pub fn schema_version(&self) -> Result<i64, LocalDbError> {
        Ok(schema_version(&self.conn)?)
    }

    /// 保存点事务：可嵌套；异常回滚到保存点并继续抛出。按嵌套深度复用缓存语句，避免每次重编译。
    pub fn transaction<T>(
        &mut self,
        f: impl FnOnce(&mut Self) -> Result<T, LocalDbError>,
    ) -> Result<T, LocalDbError> {
        let depth = self.tx_depth;
        self.tx_depth = depth + 1;
        let idx = depth as usize;
        let dynamic = if idx >= SAVEPOINT_SQL.len() {
            Some((
                format!("SAVEPOINT note_sp_{depth}"),
                format!("RELEASE note_sp_{depth}"),
                format!("ROLLBACK TO note_sp_{depth}"),
            ))
        } else {
            None
        };
        let savepoint = dynamic.as_ref().map(|s| s.0.as_str()).unwrap_or(SAVEPOINT_SQL[idx]);
        let release = dynamic.as_ref().map(|s| s.1.as_str()).unwrap_or(RELEASE_SQL[idx]);
        let rollback = dynamic.as_ref().map(|s| s.2.as_str()).unwrap_or(ROLLBACK_SQL[idx]);
        if let Err(err) = self.conn.prepare_cached(savepoint).and_then(|mut s| s.execute([])) {
            self.tx_depth = depth;
            return Err(err.into());
        }
        match f(self) {
            Ok(value) => {
                let committed = self.conn.prepare_cached(release).and_then(|mut s| s.execute([]));
                self.tx_depth = depth;
                committed?;
                Ok(value)
            }
            Err(err) => {
                let _ = self.conn.prepare_cached(rollback).and_then(|mut s| s.execute([]));
                let _ = self.conn.prepare_cached(release).and_then(|mut s| s.execute([]));
                self.tx_depth = depth;
                Err(err)
            }
        }
    }

    pub fn get_note(&self, id: &str) -> Result<Option<LocalNote>, LocalDbError> {
        let sql = format!("SELECT {NOTE_COLUMNS} FROM notes WHERE id = ?1");
        let note = self
            .conn
            .query_row(&sql, params![id], row_to_note)
            .optional()?;
        Ok(note)
    }

    pub fn list_notes(&self) -> Result<Vec<LocalNote>, LocalDbError> {
        let sql = format!("SELECT {NOTE_COLUMNS} FROM notes ORDER BY created_at DESC, id ASC");
        let mut stmt = self.conn.prepare(&sql)?;
        let rows = stmt.query_map([], row_to_note)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_dirty_notes(&self) -> Result<Vec<LocalNote>, LocalDbError> {
        let sql = format!(
            "SELECT {NOTE_COLUMNS} FROM notes WHERE dirty = 1 ORDER BY local_edit_seq ASC, updated_at ASC"
        );
        let mut stmt = self.conn.prepare(&sql)?;
        let rows = stmt.query_map([], row_to_note)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn put_note(&mut self, note: &LocalNote) -> Result<(), LocalDbError> {
        self.transaction(|db| put_note_inner(&db.conn, note))
    }

    pub fn delete_note(&mut self, id: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| delete_note_inner(&db.conn, id))
    }

    /// 记录一个旧版本（M6-07，设备本地）；每张卡片最多保留最近 30 条
    pub fn record_history(&mut self, note_id: &str, content: &str, saved_at: i64) -> Result<(), LocalDbError> {
        self.transaction(|db| record_history_inner(&db.conn, note_id, content, saved_at))
    }

    pub fn list_history(&self, note_id: &str) -> Result<Vec<NoteHistoryEntry>, LocalDbError> {
        let mut stmt = self.conn.prepare(
            "SELECT id, content, saved_at FROM note_history WHERE note_id = ?1 ORDER BY saved_at DESC, id DESC LIMIT 30",
        )?;
        let rows = stmt.query_map(params![note_id], |r| {
            Ok(NoteHistoryEntry {
                id: r.get(0)?,
                content: r.get(1)?,
                saved_at: r.get(2)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn get_pending(&self, note_id: &str) -> Result<Option<PendingMutation>, LocalDbError> {
        state::get_pending(&self.conn, note_id)
    }

    pub fn list_pending(&self) -> Result<Vec<PendingMutation>, LocalDbError> {
        state::list_pending(&self.conn)
    }

    pub fn put_pending(&mut self, p: &PendingMutation) -> Result<(), LocalDbError> {
        self.transaction(|db| state::put_pending(&db.conn, p))
    }

    pub fn delete_pending(&mut self, note_id: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| state::delete_pending(&db.conn, note_id))
    }

    pub fn get_setting(&self) -> Result<Option<LocalSetting>, LocalDbError> {
        state::get_setting(&self.conn)
    }

    pub fn put_setting(&mut self, s: &LocalSetting) -> Result<(), LocalDbError> {
        self.transaction(|db| state::put_setting(&db.conn, s))
    }

    pub fn get_meta(&self) -> Result<SyncMeta, LocalDbError> {
        state::get_meta(&self.conn)
    }

    pub fn put_meta(&mut self, meta: &SyncMeta) -> Result<(), LocalDbError> {
        self.transaction(|db| state::put_meta(&db.conn, meta))
    }

    pub fn get_draft(&self, key: &str) -> Result<String, LocalDbError> {
        state::get_draft(&self.conn, key)
    }

    pub fn put_draft(&mut self, key: &str, content: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| state::put_draft(&db.conn, key, content))
    }

    pub fn delete_draft(&mut self, key: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| state::delete_draft(&db.conn, key))
    }

    pub fn clear_all(&mut self) -> Result<(), LocalDbError> {
        self.transaction(|db| state::clear_all_data(&db.conn))
    }

    pub fn clear_image_cache(&mut self) -> Result<i64, LocalDbError> {
        self.transaction(|db| state::clear_image_cache(&db.conn))
    }

    pub fn search_notes(&self, query: &str) -> Result<Vec<SearchHit>, LocalDbError> {
        search_notes(&self.conn, query)
    }

    pub fn list_tags(&self) -> Result<Vec<TagCount>, LocalDbError> {
        let mut stmt = self.conn.prepare(
            "SELECT t.id AS key, t.name AS name, COUNT(nt.note_id) AS count
             FROM tags t LEFT JOIN note_tags nt ON nt.tag_id = t.id
             GROUP BY t.id, t.name
             ORDER BY count DESC, t.name ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(TagCount { key: r.get(0)?, name: r.get(1)?, count: r.get(2)? })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn snapshot(&self) -> Result<SnapshotData, LocalDbError> {
        let mut notes = std::collections::HashMap::new();
        for n in self.list_notes()? {
            notes.insert(n.id.clone(), n);
        }
        let mut pending = std::collections::HashMap::new();
        for p in self.list_pending()? {
            pending.insert(p.note_id.clone(), p);
        }
        let mut kbs = std::collections::HashMap::new();
        for kb in self.list_kbs()? {
            kbs.insert(kb.id.clone(), kb);
        }
        let mut docs = std::collections::HashMap::new();
        for d in self.list_docs()? {
            docs.insert(d.id.clone(), d);
        }
        let mut doc_pending = std::collections::HashMap::new();
        for p in self.list_doc_pending()? {
            doc_pending.insert(p.entity_id.clone(), p);
        }
        Ok(SnapshotData {
            notes,
            pending,
            setting: self.get_setting()?,
            meta: self.get_meta()?,
            kbs,
            docs,
            doc_pending,
            local_meta: self.list_local_meta()?,
        })
    }

    pub fn import_snapshot(&mut self, snapshot: &SnapshotData) -> Result<(), LocalDbError> {
        self.transaction(|db| import_snapshot_inner(&db.conn, snapshot))
    }

    /// 批量应用前端操作：整批共享一次外层提交，逐条失败仅影响自身（与逐条 apply_op 等价）。
    pub fn apply_ops(&mut self, ops: &[StoreOp]) -> Vec<ExecResponse> {
        if ops.is_empty() {
            return Vec::new();
        }
        let result = self.transaction(|db| {
            let mut out = Vec::with_capacity(ops.len());
            for op in ops {
                // 单条操作各自一个保存点：失败的 op 回滚自身，不影响同批其余 op
                match db.transaction(|db| apply_op_conn(&db.conn, op)) {
                    Ok(cleared) => out.push(ExecResponse::ok(cleared)),
                    Err(err) => out.push(ExecResponse::err(&err)),
                }
            }
            Ok(out)
        });
        match result {
            Ok(out) => out,
            Err(err) => (0..ops.len()).map(|_| ExecResponse::err(&err)).collect(),
        }
    }

    /// 应用一条前端操作（与 TS `StoreOp` 对应），返回 clearImageCache 的清理条数。
    pub fn apply_op(&mut self, op: &StoreOp) -> Result<Option<i64>, LocalDbError> {
        self.transaction(|db| apply_op_conn(&db.conn, op))
    }
}
fn apply_op_conn(conn: &Connection, op: &StoreOp) -> Result<Option<i64>, LocalDbError> {
    match op {
        StoreOp::PutNote { note } => put_note_inner(conn, note)?,
        StoreOp::DeleteNote { id } => delete_note_inner(conn, id)?,
        StoreOp::PutPending { pending } => state::put_pending(conn, pending)?,
        StoreOp::DeletePending { note_id } => state::delete_pending(conn, note_id)?,
        StoreOp::PutSetting { setting } => state::put_setting(conn, setting)?,
        StoreOp::PutMeta { meta } => state::put_meta(conn, meta)?,
        StoreOp::ClearAll => state::clear_all_data(conn)?,
        StoreOp::ClearImageCache => return Ok(Some(state::clear_image_cache(conn)?)),
        StoreOp::ImportSnapshot { snapshot } => import_snapshot_inner(conn, snapshot)?,
        StoreOp::PutHistory { note_id, content, saved_at } => {
            record_history_inner(conn, note_id, content, *saved_at)?
        }
        StoreOp::PutKb { kb } => docs::upsert_kb(conn, kb)?,
        StoreOp::DeleteKb { id } => docs::delete_kb(conn, id)?,
        StoreOp::PutDoc { doc } => docs::put_doc(conn, doc)?,
        StoreOp::DeleteDoc { id } => docs::delete_doc(conn, id)?,
        StoreOp::PutDocPending { pending } => state::put_doc_pending(conn, pending)?,
        StoreOp::DeleteDocPending { entity_id } => state::delete_doc_pending(conn, entity_id)?,
        StoreOp::PutLocalMeta { key, value } => state::put_local_meta(conn, key, value)?,
        StoreOp::PutDocHistory { doc_id, title, content, saved_at, force_new } => {
            doc_history::add_doc_history(conn, doc_id, title, content, *saved_at, *force_new)?
        }
        StoreOp::RenameDocHistory { id, name } => doc_history::rename_doc_history(conn, *id, name.as_deref())?,
        StoreOp::DeleteDocHistory { id } => doc_history::delete_doc_history(conn, *id)?,
        StoreOp::ResetDocsData => docs::reset_docs_data(conn)?,
    }
    Ok(None)
}

/// 快照导入只替换笔记域：文档域表、文档待发与文档同步元数据保留（ADR-0061）
fn import_snapshot_inner(conn: &Connection, snapshot: &SnapshotData) -> Result<(), LocalDbError> {
    state::clear_note_domain_data(conn)?;
    for note in snapshot.notes.values() {
        put_note_inner(conn, note)?;
    }
    for p in snapshot.pending.values() {
        state::put_pending(conn, p)?;
    }
    if let Some(setting) = &snapshot.setting {
        state::put_setting(conn, setting)?;
    }
    state::put_meta(conn, &snapshot.meta)?;
    Ok(())
}

fn put_note_inner(conn: &Connection, note: &LocalNote) -> Result<(), LocalDbError> {
    let mut prev_stmt = conn.prepare_cached("SELECT content FROM notes WHERE id = ?1")?;
    let previous: Option<String> = prev_stmt
        .query_row(params![note.id], |r| r.get(0))
        .optional()?;
    drop(prev_stmt);
    let rowid = upsert_note_row(conn, note)?;
    // 只有正文变化才重建 FTS 与标签索引；置顶/回收站/同步元数据更新跳过派生写入
    if previous.as_deref() != Some(note.content.as_str()) {
        reindex_note(conn, rowid, &note.id, &note.content)?;
    }
    Ok(())
}

fn delete_note_inner(conn: &Connection, id: &str) -> Result<(), LocalDbError> {
    let rowid: Option<i64> = conn
        .prepare_cached("SELECT rowid FROM notes WHERE id = ?1")?
        .query_row(params![id], |r| r.get(0))
        .optional()?;
    if let Some(rid) = rowid {
        remove_note_index(conn, rid, id)?;
    }
    conn.execute("DELETE FROM notes WHERE id = ?1", params![id])?;
    conn.execute("DELETE FROM note_history WHERE note_id = ?1", params![id])?;
    Ok(())
}

fn record_history_inner(
    conn: &Connection,
    note_id: &str,
    content: &str,
    saved_at: i64,
) -> Result<(), LocalDbError> {
    conn.prepare_cached("INSERT INTO note_history (note_id, content, saved_at) VALUES (?1, ?2, ?3)")?
        .execute(params![note_id, content, saved_at])?;
    conn.prepare_cached(
        "DELETE FROM note_history WHERE note_id = ?1 AND id NOT IN (
           SELECT id FROM note_history WHERE note_id = ?1 ORDER BY saved_at DESC, id DESC LIMIT 30
         )",
    )?
    .execute(params![note_id])?;
    Ok(())
}

fn note_tag_ids(conn: &Connection, note_id: &str) -> Result<Vec<String>, LocalDbError> {
    let mut stmt = conn.prepare_cached("SELECT tag_id FROM note_tags WHERE note_id = ?1")?;
    let rows = stmt.query_map(params![note_id], |r| r.get::<_, String>(0))?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

/// 只清理本次改动可能遗留的孤儿标签，避免每次写入扫描整张 tags 表
fn cleanup_orphan_tags(conn: &Connection, candidates: &[String]) -> Result<(), LocalDbError> {
    if candidates.is_empty() {
        return Ok(());
    }
    let mut stmt = conn.prepare_cached(
        "DELETE FROM tags WHERE id = ?1 AND NOT EXISTS (
           SELECT 1 FROM note_tags WHERE tag_id = ?1
         )",
    )?;
    for tag_id in candidates {
        stmt.execute(params![tag_id])?;
    }
    Ok(())
}

fn upsert_note_row(conn: &Connection, note: &LocalNote) -> Result<i64, LocalDbError> {
    let mut stmt = conn.prepare_cached(
        "INSERT INTO notes (
           id, content, created_at, client_created_at, updated_at, pinned, deleted_at,
           conflict_of, attachments_json, server_rev, dirty, local_edit_seq, never_synced,
           unlock_at, rev, last_device_id
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, '')
         ON CONFLICT(id) DO UPDATE SET
           content = excluded.content,
           created_at = excluded.created_at,
           client_created_at = excluded.client_created_at,
           updated_at = excluded.updated_at,
           pinned = excluded.pinned,
           deleted_at = excluded.deleted_at,
           conflict_of = excluded.conflict_of,
           attachments_json = excluded.attachments_json,
           server_rev = excluded.server_rev,
           dirty = excluded.dirty,
           local_edit_seq = excluded.local_edit_seq,
           never_synced = excluded.never_synced,
           unlock_at = excluded.unlock_at
         RETURNING rowid",
    )?;
    let rowid: i64 = stmt.query_row(
        params![
            note.id,
            note.content,
            note.created_at,
            note.client_created_at,
            note.updated_at,
            if note.pinned { 1 } else { 0 },
            note.deleted_at,
            note.conflict_of,
            serde_json::to_string(&note.attachment_ids)?,
            note.server_rev,
            if note.dirty { 1 } else { 0 },
            note.local_edit_seq,
            if note.never_synced { 1 } else { 0 },
            note.unlock_at,
            note.server_rev
        ],
        |r| r.get(0),
    )?;
    Ok(rowid)
}

fn reindex_note(conn: &Connection, rowid: i64, note_id: &str, content: &str) -> Result<(), LocalDbError> {
    let old_tag_ids = note_tag_ids(conn, note_id)?;
    conn.prepare_cached("DELETE FROM notes_fts WHERE rowid = ?1")?.execute(params![rowid])?;
    conn.prepare_cached("INSERT INTO notes_fts(rowid, search_text) VALUES (?1, ?2)")?
        .execute(params![rowid, build_search_text(content)])?;
    conn.prepare_cached("DELETE FROM note_tags WHERE note_id = ?1")?.execute(params![note_id])?;
    if content.contains('#') {
        let mut upsert_tag = conn.prepare_cached(
            "INSERT INTO tags(id, name, name_key) VALUES (?1, ?2, ?3)
             ON CONFLICT(name_key) DO UPDATE SET name = excluded.name",
        )?;
        let mut insert_link = conn.prepare_cached(
            "INSERT OR IGNORE INTO note_tags(note_id, tag_id, position) VALUES (?1, ?2, ?3)",
        )?;
        for (position, tag) in unique_tags(content).iter().enumerate() {
            upsert_tag.execute(params![tag.key, tag.name, tag.key])?;
            insert_link.execute(params![note_id, tag.key, position as i64])?;
        }
    }
    cleanup_orphan_tags(conn, &old_tag_ids)?;
    Ok(())
}

fn remove_note_index(conn: &Connection, rowid: i64, note_id: &str) -> Result<(), LocalDbError> {
    let old_tag_ids = note_tag_ids(conn, note_id)?;
    conn.prepare_cached("DELETE FROM notes_fts WHERE rowid = ?1")?.execute(params![rowid])?;
    conn.prepare_cached("DELETE FROM note_tags WHERE note_id = ?1")?.execute(params![note_id])?;
    cleanup_orphan_tags(conn, &old_tag_ids)?;
    Ok(())
}
