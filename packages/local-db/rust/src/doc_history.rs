//! 文档历史本机表（60s 合并、内容相同不新增、30 条 / 2MB 上限与旧条稀疏化；与 TS `doc-history-repo.ts` 一致）。

use rusqlite::{params, Connection, OptionalExtension};

use crate::types::{DocHistoryEntry, LocalDbError};

const DOC_HISTORY_MAX_BYTES: i64 = 2 * 1024 * 1024;

/// 文档历史：60s 合并、内容相同不新增、30 条 / 2MB 上限与旧条稀疏化（与 TS `doc-history-repo.ts` 一致）
pub fn add_doc_history(
    conn: &Connection,
    doc_id: &str,
    title: &str,
    content: &str,
    saved_at: i64,
    force_new: bool,
) -> Result<(), LocalDbError> {
    let latest: Option<(i64, String, String, i64, i64)> = conn
        .query_row(
            "SELECT id, title, content, saved_at, COALESCE(LENGTH(CAST(COALESCE(name, '') AS BLOB)), 0)
             FROM doc_history WHERE doc_id = ?1 ORDER BY saved_at DESC, id DESC LIMIT 1",
            params![doc_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .optional()?;
    if let Some((id, prev_title, prev_content, prev_saved, name_bytes)) = &latest {
        if prev_title == title && prev_content == content {
            return Ok(());
        }
        if !force_new && saved_at >= *prev_saved && saved_at - *prev_saved < 60_000 {
            let bytes = title.len() as i64 + content.len() as i64 + *name_bytes;
            conn.execute(
                "UPDATE doc_history SET title = ?1, content = ?2, saved_at = ?3, bytes = ?4 WHERE id = ?5",
                params![title, content, saved_at, bytes, id],
            )?;
        } else {
            let bytes = title.len() as i64 + content.len() as i64;
            conn.execute(
                "INSERT INTO doc_history(doc_id, title, content, saved_at, bytes) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![doc_id, title, content, saved_at, bytes],
            )?;
        }
    } else {
        let bytes = title.len() as i64 + content.len() as i64;
        conn.execute(
            "INSERT INTO doc_history(doc_id, title, content, saved_at, bytes) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![doc_id, title, content, saved_at, bytes],
        )?;
    }
    let (count, bytes): (i64, i64) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(bytes), 0) FROM doc_history WHERE doc_id = ?1",
        params![doc_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    if count <= 30 && bytes <= DOC_HISTORY_MAX_BYTES {
        return Ok(());
    }
    let mut stmt = conn.prepare(
        "SELECT id, bytes FROM doc_history WHERE doc_id = ?1 ORDER BY saved_at DESC, id DESC",
    )?;
    let mut list: Vec<(i64, i64)> = stmt
        .query_map(params![doc_id], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<Vec<_>, _>>()?;
    let mut total = bytes;
    while list.len() > 30 || total > DOC_HISTORY_MAX_BYTES {
        match list.pop() {
            Some((_, b)) => total -= b,
            None => break,
        }
    }
    let keep: Vec<i64> = list
        .iter()
        .enumerate()
        .filter(|(i, _)| *i < 10 || i % 10 == 0)
        .map(|(_, (id, _))| *id)
        .collect();
    if keep.is_empty() {
        conn.execute("DELETE FROM doc_history WHERE doc_id = ?1", params![doc_id])?;
        return Ok(());
    }
    let placeholders = keep.iter().map(|_| "?").collect::<Vec<_>>().join(",");
    let sql = format!(
        "DELETE FROM doc_history WHERE doc_id = ?1 AND id NOT IN ({placeholders})"
    );
    let mut values: Vec<rusqlite::types::Value> = Vec::with_capacity(keep.len() + 1);
    values.push(rusqlite::types::Value::Text(doc_id.to_string()));
    for id in keep {
        values.push(rusqlite::types::Value::Integer(id));
    }
    conn.execute(&sql, rusqlite::params_from_iter(values))?;
    Ok(())
}

pub fn list_doc_history(
    conn: &Connection,
    doc_id: &str,
    limit: i64,
) -> Result<Vec<DocHistoryEntry>, LocalDbError> {
    let mut stmt = conn.prepare(
        "SELECT id, doc_id, title, content, saved_at, name FROM doc_history
         WHERE doc_id = ?1 ORDER BY saved_at DESC, id DESC LIMIT ?2",
    )?;
    let rows = stmt.query_map(params![doc_id, limit], |r| {
        Ok(DocHistoryEntry {
            id: r.get(0)?,
            doc_id: r.get(1)?,
            title: r.get(2)?,
            content: r.get(3)?,
            saved_at: r.get(4)?,
            name: r.get(5)?,
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn rename_doc_history(conn: &Connection, id: i64, name: Option<&str>) -> Result<(), LocalDbError> {
    conn.execute(
        "UPDATE doc_history SET name = ?1,
           bytes = bytes - LENGTH(CAST(COALESCE(name, '') AS BLOB)) + LENGTH(CAST(COALESCE(?2, '') AS BLOB))
         WHERE id = ?3",
        params![name, name, id],
    )?;
    Ok(())
}

pub fn delete_doc_history(conn: &Connection, id: i64) -> Result<(), LocalDbError> {
    conn.execute("DELETE FROM doc_history WHERE id = ?1", params![id])?;
    Ok(())
}

