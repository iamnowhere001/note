//! pending_mutations / settings / local_meta / drafts 读写（与 TS `state-repo.ts` 一致）。

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};

use crate::types::{
    DocPendingMutation, LocalDbError, LocalSetting, PendingMutation, PendingPayload, SettingPending,
    SyncMeta,
};

const META_KEY: &str = "sync_meta";

struct PendingRow {
    mutation_id: String,
    note_id: String,
    base_rev: i64,
    edit_seq: i64,
    payload_json: String,
    created_at: i64,
    kind: String,
}

fn row_to_pending(row: PendingRow) -> Result<PendingMutation, LocalDbError> {
    let payload: PendingPayload = serde_json::from_str(&row.payload_json)?;
    Ok(PendingMutation {
        mutation_id: row.mutation_id,
        note_id: row.note_id,
        base_rev: row.base_rev,
        edit_seq: row.edit_seq,
        kind: if row.kind == "delete" { Some(row.kind) } else { None },
        payload,
        created_at: row.created_at,
    })
}

fn read_pending_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<PendingRow> {
    Ok(PendingRow {
        mutation_id: row.get(0)?,
        note_id: row.get(1)?,
        base_rev: row.get(2)?,
        edit_seq: row.get(3)?,
        payload_json: row.get(4)?,
        created_at: row.get(5)?,
        kind: row.get(6)?,
    })
}

pub fn get_pending(conn: &Connection, note_id: &str) -> Result<Option<PendingMutation>, LocalDbError> {
    let row = conn
        .query_row(
            "SELECT mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind
             FROM pending_mutations WHERE note_id = ?1 AND entity_type = 'note'
             ORDER BY created_at DESC LIMIT 1",
            params![note_id],
            read_pending_row,
        )
        .optional()?;
    match row {
        Some(r) => Ok(Some(row_to_pending(r)?)),
        None => Ok(None),
    }
}

pub fn list_pending(conn: &Connection) -> Result<Vec<PendingMutation>, LocalDbError> {
    let mut stmt = conn.prepare(
        "SELECT mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind
         FROM pending_mutations WHERE entity_type = 'note' ORDER BY created_at ASC",
    )?;
    let rows = stmt.query_map([], read_pending_row)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row_to_pending(row?)?);
    }
    Ok(out)
}

pub fn put_pending(conn: &Connection, p: &PendingMutation) -> Result<(), LocalDbError> {
    conn.execute(
        "DELETE FROM pending_mutations WHERE note_id = ?1 AND entity_type = 'note'",
        params![p.note_id],
    )?;
    conn.execute(
        "INSERT INTO pending_mutations
           (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind, entity_type)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'note')",
        params![
            p.mutation_id,
            p.note_id,
            p.base_rev,
            p.edit_seq,
            serde_json::to_string(&p.payload)?,
            p.created_at,
            p.kind.as_deref().unwrap_or("put")
        ],
    )?;
    Ok(())
}

pub fn delete_pending(conn: &Connection, note_id: &str) -> Result<(), LocalDbError> {
    conn.execute(
        "DELETE FROM pending_mutations WHERE note_id = ?1 AND entity_type = 'note'",
        params![note_id],
    )?;
    Ok(())
}

pub fn get_setting(conn: &Connection) -> Result<Option<LocalSetting>, LocalDbError> {
    let row = conn
        .query_row(
            "SELECT value_json, rev, dirty, local_edit_seq, pending_json FROM settings WHERE id = 1",
            [],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, Option<String>>(4)?,
                ))
            },
        )
        .optional()?;
    let Some((value_json, rev, dirty, local_edit_seq, pending_json)) = row else {
        return Ok(None);
    };
    let value = serde_json::from_str(&value_json).unwrap_or_else(|_| serde_json::json!({}));
    let pending: Option<SettingPending> = match pending_json {
        Some(raw) if !raw.is_empty() => serde_json::from_str(&raw).ok(),
        _ => None,
    };
    Ok(Some(LocalSetting {
        value,
        server_rev: rev,
        dirty: dirty == 1,
        local_edit_seq,
        pending,
    }))
}

pub fn put_setting(conn: &Connection, s: &LocalSetting) -> Result<(), LocalDbError> {
    let now = Utc::now().timestamp_millis();
    let pending_json = match &s.pending {
        Some(p) => Some(serde_json::to_string(p)?),
        None => None,
    };
    conn.execute(
        "INSERT INTO settings (id, value_json, rev, updated_at, dirty, local_edit_seq, pending_json)
         VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET
           value_json = excluded.value_json,
           rev = excluded.rev,
           updated_at = excluded.updated_at,
           dirty = excluded.dirty,
           local_edit_seq = excluded.local_edit_seq,
           pending_json = excluded.pending_json",
        params![
            serde_json::to_string(&s.value)?,
            s.server_rev,
            now,
            if s.dirty { 1 } else { 0 },
            s.local_edit_seq,
            pending_json
        ],
    )?;
    Ok(())
}

pub fn get_meta(conn: &Connection) -> Result<SyncMeta, LocalDbError> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT value FROM local_meta WHERE key = ?1",
            params![META_KEY],
            |r| r.get(0),
        )
        .optional()?;
    match raw {
        Some(text) => Ok(serde_json::from_str(&text).unwrap_or_default()),
        None => Ok(SyncMeta::default()),
    }
}

pub fn put_meta(conn: &Connection, meta: &SyncMeta) -> Result<(), LocalDbError> {
    conn.execute(
        "INSERT INTO local_meta(key, value) VALUES(?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![META_KEY, serde_json::to_string(meta)?],
    )?;
    Ok(())
}

pub fn get_draft(conn: &Connection, key: &str) -> Result<String, LocalDbError> {
    let content: Option<String> = conn
        .query_row("SELECT content FROM drafts WHERE key = ?1", params![key], |r| r.get(0))
        .optional()?;
    Ok(content.unwrap_or_default())
}

pub fn put_draft(conn: &Connection, key: &str, content: &str) -> Result<(), LocalDbError> {
    let now = Utc::now().timestamp_millis();
    conn.execute(
        "INSERT INTO drafts (key, content, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at",
        params![key, content, now],
    )?;
    Ok(())
}

pub fn delete_draft(conn: &Connection, key: &str) -> Result<(), LocalDbError> {
    conn.execute("DELETE FROM drafts WHERE key = ?1", params![key])?;
    Ok(())
}

pub fn clear_all_data(conn: &Connection) -> Result<(), LocalDbError> {
    for table in [
        "notes_fts",
        "note_tags",
        "tags",
        "notes",
        "note_history",
        "docs_fts",
        "docs",
        "knowledge_bases",
        "doc_history",
        "pending_mutations",
        "settings",
        "drafts",
    ] {
        conn.execute(&format!("DELETE FROM {table}"), [])?;
    }
    conn.execute("DELETE FROM local_meta", [])?;
    Ok(())
}

/// 仅清笔记域数据（备份/快照导入）：保留文档域表、文档待发与文档同步本地元数据（ADR-0061）
pub fn clear_note_domain_data(conn: &Connection) -> Result<(), LocalDbError> {
    for table in ["notes_fts", "note_tags", "tags", "notes", "note_history", "settings", "drafts"] {
        conn.execute(&format!("DELETE FROM {table}"), [])?;
    }
    conn.execute(
        "DELETE FROM pending_mutations WHERE entity_type = 'note'",
        [],
    )?;
    conn.execute("DELETE FROM local_meta WHERE key = ?1", params![META_KEY])?;
    Ok(())
}

pub fn clear_image_cache(conn: &Connection) -> Result<i64, LocalDbError> {
    let n = conn.execute("DELETE FROM attachments WHERE local_path IS NOT NULL", [])?;
    Ok(n as i64)
}

/// 文档域待发 mutation（entity_type = kb / doc）
pub fn get_doc_pending(conn: &Connection, entity_id: &str) -> Result<Option<DocPendingMutation>, LocalDbError> {
    let row = conn
        .query_row(
            "SELECT mutation_id, note_id, entity_type, base_rev, edit_seq, payload_json, created_at, kind
             FROM pending_mutations WHERE note_id = ?1 AND entity_type IN ('kb', 'doc')
             ORDER BY created_at DESC LIMIT 1",
            params![entity_id],
            read_doc_pending,
        )
        .optional()?;
    match row {
        Some(r) => Ok(Some(row_to_doc_pending(r)?)),
        None => Ok(None),
    }
}

pub fn list_doc_pending(conn: &Connection) -> Result<Vec<DocPendingMutation>, LocalDbError> {
    let mut stmt = conn.prepare(
        "SELECT mutation_id, note_id, entity_type, base_rev, edit_seq, payload_json, created_at, kind
         FROM pending_mutations WHERE entity_type IN ('kb', 'doc') ORDER BY created_at ASC",
    )?;
    let rows = stmt.query_map([], read_doc_pending)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row_to_doc_pending(row?)?);
    }
    Ok(out)
}

struct DocPendingRow {
    mutation_id: String,
    entity_id: String,
    entity_type: String,
    base_rev: i64,
    edit_seq: i64,
    payload_json: String,
    created_at: i64,
    kind: String,
}

fn read_doc_pending(row: &rusqlite::Row<'_>) -> rusqlite::Result<DocPendingRow> {
    Ok(DocPendingRow {
        mutation_id: row.get(0)?,
        entity_id: row.get(1)?,
        entity_type: row.get(2)?,
        base_rev: row.get(3)?,
        edit_seq: row.get(4)?,
        payload_json: row.get(5)?,
        created_at: row.get(6)?,
        kind: row.get(7)?,
    })
}

fn row_to_doc_pending(row: DocPendingRow) -> Result<DocPendingMutation, LocalDbError> {
    let payload: serde_json::Value = serde_json::from_str(&row.payload_json)?;
    Ok(DocPendingMutation {
        mutation_id: row.mutation_id,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        base_rev: row.base_rev,
        edit_seq: row.edit_seq,
        kind: row.kind,
        payload,
        created_at: row.created_at,
    })
}

pub fn put_doc_pending(conn: &Connection, p: &DocPendingMutation) -> Result<(), LocalDbError> {
    conn.execute(
        "DELETE FROM pending_mutations WHERE note_id = ?1 AND entity_type = ?2",
        params![p.entity_id, p.entity_type],
    )?;
    conn.execute(
        "INSERT INTO pending_mutations
           (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind, entity_type)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            p.mutation_id,
            p.entity_id,
            p.base_rev,
            p.edit_seq,
            serde_json::to_string(&p.payload)?,
            p.created_at,
            p.kind,
            p.entity_type,
        ],
    )?;
    Ok(())
}

pub fn delete_doc_pending(conn: &Connection, entity_id: &str) -> Result<(), LocalDbError> {
    conn.execute(
        "DELETE FROM pending_mutations WHERE note_id = ?1 AND entity_type IN ('kb', 'doc')",
        params![entity_id],
    )?;
    Ok(())
}

pub fn get_local_meta(conn: &Connection, key: &str) -> Result<Option<String>, LocalDbError> {
    let value: Option<String> = conn
        .query_row(
            "SELECT value FROM local_meta WHERE key = ?1",
            params![key],
            |r| r.get(0),
        )
        .optional()?;
    Ok(value)
}

pub fn list_local_meta(conn: &Connection) -> Result<std::collections::HashMap<String, String>, LocalDbError> {
    let mut stmt = conn.prepare("SELECT key, value FROM local_meta")?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    let mut out = std::collections::HashMap::new();
    for row in rows {
        let (k, v) = row?;
        out.insert(k, v);
    }
    Ok(out)
}

pub fn put_local_meta(conn: &Connection, key: &str, value: &str) -> Result<(), LocalDbError> {
    conn.execute(
        "INSERT INTO local_meta(key, value) VALUES(?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}