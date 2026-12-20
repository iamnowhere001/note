//! notes 表行映射与列名常量（与 TS `notes-repo.ts` 保持一致）。

use rusqlite::Row;

use crate::types::LocalNote;

pub const NOTE_COLUMNS: &str = "id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, server_rev, dirty, local_edit_seq, never_synced, unlock_at";

pub fn prefixed_columns(prefix: &str) -> String {
    NOTE_COLUMNS
        .split(", ")
        .map(|c| format!("{prefix}.{c}"))
        .collect::<Vec<_>>()
        .join(", ")
}

pub fn parse_attachments(json: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(json).unwrap_or_default()
}

pub fn row_to_note(row: &Row<'_>) -> rusqlite::Result<LocalNote> {
    let attachments_json: String = row.get(8)?;
    Ok(LocalNote {
        id: row.get(0)?,
        content: row.get(1)?,
        created_at: row.get(2)?,
        client_created_at: row.get(3)?,
        updated_at: row.get(4)?,
        pinned: row.get::<_, i64>(5)? == 1,
        deleted_at: row.get(6)?,
        conflict_of: row.get(7)?,
        attachment_ids: parse_attachments(&attachments_json),
        server_rev: row.get(9)?,
        dirty: row.get::<_, i64>(10)? == 1,
        local_edit_seq: row.get(11)?,
        never_synced: row.get::<_, i64>(12)? == 1,
        unlock_at: row.get(13)?,
    })
}
