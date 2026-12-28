//! 知识库 / 文档本地表读写与 docs_fts 索引（与 TS `docs-repo.ts` / `docs-index.ts` / `doc-history-repo.ts` 一致）。

use rusqlite::{params, Connection, OptionalExtension};

use crate::doc_history;
use crate::db::LocalDb;
use crate::search::build_search_text;
use crate::state;
use crate::types::{DocHistoryEntry, DocPendingMutation, LocalDbError, LocalDoc, LocalKb};

pub const KB_COLUMNS: &str =
    "id, title, description, icon, sort_order, pinned, created_at, updated_at, deleted_at, server_rev, dirty, local_edit_seq, never_synced";

pub const DOC_COLUMNS: &str = "id, kb_id, parent_id, title, content, icon, attachments_json, sort_order, pinned, created_at, client_created_at, updated_at, deleted_at, conflict_of, server_rev, dirty, local_edit_seq, never_synced";

fn parse_attachments(json: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(json).unwrap_or_default()
}

fn row_to_kb(row: &rusqlite::Row<'_>) -> rusqlite::Result<LocalKb> {
    Ok(LocalKb {
        id: row.get(0)?,
        title: row.get(1)?,
        description: row.get(2)?,
        icon: row.get(3)?,
        sort_order: row.get(4)?,
        pinned: row.get::<_, i64>(5)? == 1,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
        deleted_at: row.get(8)?,
        server_rev: row.get(9)?,
        dirty: row.get::<_, i64>(10)? == 1,
        local_edit_seq: row.get(11)?,
        never_synced: row.get::<_, i64>(12)? == 1,
    })
}

fn row_to_doc(row: &rusqlite::Row<'_>) -> rusqlite::Result<LocalDoc> {
    let attachments: String = row.get(6)?;
    Ok(LocalDoc {
        id: row.get(0)?,
        kb_id: row.get(1)?,
        parent_id: row.get(2)?,
        title: row.get(3)?,
        content: row.get(4)?,
        icon: row.get(5)?,
        attachment_ids: parse_attachments(&attachments),
        sort_order: row.get(7)?,
        pinned: row.get::<_, i64>(8)? == 1,
        created_at: row.get(9)?,
        client_created_at: row.get(10)?,
        updated_at: row.get(11)?,
        deleted_at: row.get(12)?,
        conflict_of: row.get(13)?,
        server_rev: row.get(14)?,
        dirty: row.get::<_, i64>(15)? == 1,
        local_edit_seq: row.get(16)?,
        never_synced: row.get::<_, i64>(17)? == 1,
    })
}

pub fn get_kb(conn: &Connection, id: &str) -> Result<Option<LocalKb>, LocalDbError> {
    let sql = format!("SELECT {KB_COLUMNS} FROM knowledge_bases WHERE id = ?1");
    Ok(conn.query_row(&sql, params![id], row_to_kb).optional()?)
}

pub fn list_kbs(conn: &Connection) -> Result<Vec<LocalKb>, LocalDbError> {
    let sql = format!("SELECT {KB_COLUMNS} FROM knowledge_bases ORDER BY sort_order, created_at, id");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], row_to_kb)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn list_dirty_kbs(conn: &Connection) -> Result<Vec<LocalKb>, LocalDbError> {
    let sql = format!(
        "SELECT {KB_COLUMNS} FROM knowledge_bases WHERE dirty = 1 ORDER BY local_edit_seq, updated_at"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], row_to_kb)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn upsert_kb(conn: &Connection, kb: &LocalKb) -> Result<(), LocalDbError> {
    conn.execute(
        "INSERT OR REPLACE INTO knowledge_bases
           (id, title, description, icon, sort_order, pinned, created_at, updated_at, deleted_at,
            server_rev, dirty, local_edit_seq, never_synced, rev, last_device_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, '')",
        params![
            kb.id,
            kb.title,
            kb.description,
            kb.icon,
            kb.sort_order,
            if kb.pinned { 1 } else { 0 },
            kb.created_at,
            kb.updated_at,
            kb.deleted_at,
            kb.server_rev,
            if kb.dirty { 1 } else { 0 },
            kb.local_edit_seq,
            if kb.never_synced { 1 } else { 0 },
            kb.server_rev,
        ],
    )?;
    Ok(())
}

pub fn delete_kb(conn: &Connection, id: &str) -> Result<(), LocalDbError> {
    conn.execute("DELETE FROM knowledge_bases WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn get_doc(conn: &Connection, id: &str) -> Result<Option<LocalDoc>, LocalDbError> {
    let sql = format!("SELECT {DOC_COLUMNS} FROM docs WHERE id = ?1");
    Ok(conn.query_row(&sql, params![id], row_to_doc).optional()?)
}

pub fn list_docs(conn: &Connection) -> Result<Vec<LocalDoc>, LocalDbError> {
    let sql = format!("SELECT {DOC_COLUMNS} FROM docs ORDER BY kb_id, parent_id, sort_order, id");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], row_to_doc)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

pub fn list_dirty_docs(conn: &Connection) -> Result<Vec<LocalDoc>, LocalDbError> {
    let sql = format!(
        "SELECT {DOC_COLUMNS} FROM docs WHERE dirty = 1 ORDER BY local_edit_seq, updated_at"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], row_to_doc)?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

/// 插入或更新文档行；标题或正文变化时重建 docs_fts（与 TS `putDoc` 一致）
pub fn put_doc(conn: &Connection, doc: &LocalDoc) -> Result<(), LocalDbError> {
    let prev: Option<(i64, String, String)> = conn
        .query_row(
            "SELECT rowid, title, content FROM docs WHERE id = ?1",
            params![doc.id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    let attachments = serde_json::to_string(&doc.attachment_ids)?;
    let rowid = match prev {
        Some((rowid, prev_title, prev_content)) => {
            conn.execute(
                "UPDATE docs SET kb_id = ?1, parent_id = ?2, title = ?3, content = ?4, icon = ?5,
                   attachments_json = ?6, sort_order = ?7, pinned = ?8, created_at = ?9,
                   client_created_at = ?10, updated_at = ?11, deleted_at = ?12, conflict_of = ?13,
                   server_rev = ?14, dirty = ?15, local_edit_seq = ?16, never_synced = ?17, rev = ?18
                 WHERE id = ?19",
                params![
                    doc.kb_id,
                    doc.parent_id,
                    doc.title,
                    doc.content,
                    doc.icon,
                    attachments,
                    doc.sort_order,
                    if doc.pinned { 1 } else { 0 },
                    doc.created_at,
                    doc.client_created_at,
                    doc.updated_at,
                    doc.deleted_at,
                    doc.conflict_of,
                    doc.server_rev,
                    if doc.dirty { 1 } else { 0 },
                    doc.local_edit_seq,
                    if doc.never_synced { 1 } else { 0 },
                    doc.server_rev,
                    doc.id,
                ],
            )?;
            if prev_title != doc.title || prev_content != doc.content {
                reindex_doc(conn, rowid, doc)?;
            }
            rowid
        }
        None => {
            conn.execute(
                "INSERT INTO docs
                   (id, kb_id, parent_id, title, content, icon, attachments_json, sort_order, pinned,
                    created_at, client_created_at, updated_at, deleted_at, conflict_of, server_rev,
                    dirty, local_edit_seq, never_synced, rev, last_device_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, '')",
                params![
                    doc.id,
                    doc.kb_id,
                    doc.parent_id,
                    doc.title,
                    doc.content,
                    doc.icon,
                    attachments,
                    doc.sort_order,
                    if doc.pinned { 1 } else { 0 },
                    doc.created_at,
                    doc.client_created_at,
                    doc.updated_at,
                    doc.deleted_at,
                    doc.conflict_of,
                    doc.server_rev,
                    if doc.dirty { 1 } else { 0 },
                    doc.local_edit_seq,
                    if doc.never_synced { 1 } else { 0 },
                    doc.server_rev,
                ],
            )?;
            let rowid: i64 =
                conn.query_row("SELECT rowid FROM docs WHERE id = ?1", params![doc.id], |r| r.get(0))?;
            reindex_doc(conn, rowid, doc)?;
            rowid
        }
    };
    let _ = rowid;
    Ok(())
}

pub fn delete_doc(conn: &Connection, id: &str) -> Result<(), LocalDbError> {
    let rowid: Option<i64> = conn
        .query_row("SELECT rowid FROM docs WHERE id = ?1", params![id], |r| r.get(0))
        .optional()?;
    if let Some(rid) = rowid {
        remove_doc_index(conn, rid)?;
    }
    conn.execute("DELETE FROM docs WHERE id = ?1", params![id])?;
    conn.execute("DELETE FROM doc_history WHERE doc_id = ?1", params![id])?;
    Ok(())
}

/// 文档索引正文：与 TS `docs-index.ts` 相同的 Markdown 清洗 + bigram 分词
pub fn doc_plain_text(content: &str) -> String {
    // 1) 围栏代码行（以 ``` 开头的整行）替换为空格
    let fenced: String = content
        .split('\n')
        .map(|line| if line.starts_with("```") { " " } else { line })
        .collect::<Vec<_>>()
        .join("\n");
    // 2) Markdown 链接 / 图片 [text](url) → text
    let linked = strip_links(&fenced);
    // 3) 尖括号 HTML 标签（1–120 字符且不跨行）→ 空格
    let no_tags = strip_angle_tags(&linked);
    // 4) 行首引用 / 标题 / 列表标记
    let no_markers: String = no_tags
        .split('\n')
        .map(strip_block_marker)
        .collect::<Vec<_>>()
        .join("\n");
    // 5) 其余 Markdown 符号 → 空格
    no_markers
        .chars()
        .map(|c| if matches!(c, '*' | '_' | '~' | '`' | '#' | '>' | '|') { ' ' } else { c })
        .collect()
}

fn strip_links(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len());
    let mut i = 0usize;
    while i < bytes.len() {
        let is_image = bytes[i] == b'!' && i + 1 < bytes.len() && bytes[i + 1] == b'[';
        let is_link = bytes[i] == b'[';
        if is_image || is_link {
            let open = if is_image { i + 1 } else { i };
            if let Some(close) = bytes[open + 1..].iter().position(|&b| b == b']').map(|p| open + 1 + p) {
                let after = close + 1;
                if after < bytes.len() && bytes[after] == b'(' {
                    if let Some(end) = bytes[after + 1..].iter().position(|&b| b == b')').map(|p| after + 1 + p) {
                        out.push_str(&input[open + 1..close]);
                        i = end + 1;
                        continue;
                    }
                }
            }
        }
        // 按完整 UTF-8 字符前进
        let ch = input[i..].chars().next().unwrap_or('\0');
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

fn strip_angle_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.char_indices().peekable();
    while let Some((i, ch)) = chars.next() {
        if ch == '<' {
            // 向后最多 120 个字符找 '>'，遇换行或超长则不是标签
            let rest = &input[i + 1..];
            let mut found: Option<usize> = None;
            let mut count = 0usize;
            for (j, c) in rest.char_indices() {
                if c == '\n' {
                    break;
                }
                if c == '>' {
                    if count >= 1 {
                        found = Some(i + 1 + j);
                    }
                    break;
                }
                count += 1;
                if count > 120 {
                    break;
                }
            }
            if let Some(end) = found {
                out.push(' ');
                // 跳过直到 end + 1 字节
                while let Some(&(idx, _)) = chars.peek() {
                    chars.next();
                    if idx == end {
                        break;
                    }
                }
                continue;
            }
        }
        out.push(ch);
    }
    out
}

fn strip_block_marker(line: &str) -> String {
    let bytes = line.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() && (bytes[i] == b' ' || bytes[i] == b'\t') {
        i += 1;
    }
    let marker_start = i;
    while i < bytes.len() && matches!(bytes[i], b'>' | b'#' | b'*' | b'+' | b'-') {
        i += 1;
    }
    if i > marker_start {
        if let Some(rest) = line.get(i..) {
            if rest.chars().next().is_some_and(|c| c.is_whitespace()) {
                // 对应 TS `/^[ \t]*[>#*+-]+\s+/gm`：连同标记后的全部空白一起去掉
                return rest.trim_start().to_string();
            }
        }
    }
    line.to_string()
}

fn reindex_doc(conn: &Connection, rowid: i64, doc: &LocalDoc) -> Result<(), LocalDbError> {
    conn.execute("DELETE FROM docs_fts WHERE rowid = ?1", params![rowid])?;
    let plain = doc_plain_text(&doc.content);
    let text = build_search_text(&format!("{}\n{}", doc.title, plain));
    conn.execute(
        "INSERT INTO docs_fts(rowid, search_text) VALUES (?1, ?2)",
        params![rowid, text],
    )?;
    Ok(())
}

fn remove_doc_index(conn: &Connection, rowid: i64) -> Result<(), LocalDbError> {
    conn.execute("DELETE FROM docs_fts WHERE rowid = ?1", params![rowid])?;
    Ok(())
}

pub fn reset_docs_data(conn: &Connection) -> Result<(), LocalDbError> {
    for table in ["docs_fts", "docs", "knowledge_bases", "doc_history"] {
        conn.execute(&format!("DELETE FROM {table}"), [])?;
    }
    conn.execute(
        "DELETE FROM pending_mutations WHERE entity_type IN ('kb', 'doc')",
        [],
    )?;
    conn.execute(
        "DELETE FROM local_meta WHERE key NOT IN ('sync_meta', 'schema_version')",
        [],
    )?;
    Ok(())
}

impl LocalDb {
    pub fn get_kb(&self, id: &str) -> Result<Option<LocalKb>, LocalDbError> {
        get_kb(&self.conn, id)
    }

    pub fn list_kbs(&self) -> Result<Vec<LocalKb>, LocalDbError> {
        list_kbs(&self.conn)
    }

    pub fn list_dirty_kbs(&self) -> Result<Vec<LocalKb>, LocalDbError> {
        list_dirty_kbs(&self.conn)
    }

    pub fn put_kb(&mut self, kb: &LocalKb) -> Result<(), LocalDbError> {
        self.transaction(|db| upsert_kb(&db.conn, kb))
    }

    pub fn delete_kb(&mut self, id: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| delete_kb(&db.conn, id))
    }

    pub fn get_doc(&self, id: &str) -> Result<Option<LocalDoc>, LocalDbError> {
        get_doc(&self.conn, id)
    }

    pub fn list_docs(&self) -> Result<Vec<LocalDoc>, LocalDbError> {
        list_docs(&self.conn)
    }

    pub fn list_dirty_docs(&self) -> Result<Vec<LocalDoc>, LocalDbError> {
        list_dirty_docs(&self.conn)
    }

    pub fn put_doc(&mut self, doc: &LocalDoc) -> Result<(), LocalDbError> {
        self.transaction(|db| put_doc(&db.conn, doc))
    }

    pub fn delete_doc(&mut self, id: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| delete_doc(&db.conn, id))
    }

    pub fn get_doc_pending(&self, entity_id: &str) -> Result<Option<DocPendingMutation>, LocalDbError> {
        state::get_doc_pending(&self.conn, entity_id)
    }

    pub fn list_doc_pending(&self) -> Result<Vec<DocPendingMutation>, LocalDbError> {
        state::list_doc_pending(&self.conn)
    }

    pub fn put_doc_pending(&mut self, p: &DocPendingMutation) -> Result<(), LocalDbError> {
        self.transaction(|db| state::put_doc_pending(&db.conn, p))
    }

    pub fn delete_doc_pending(&mut self, entity_id: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| state::delete_doc_pending(&db.conn, entity_id))
    }

    pub fn get_local_meta(&self, key: &str) -> Result<Option<String>, LocalDbError> {
        state::get_local_meta(&self.conn, key)
    }

    pub fn list_local_meta(&self) -> Result<std::collections::HashMap<String, String>, LocalDbError> {
        state::list_local_meta(&self.conn)
    }

    pub fn put_local_meta(&mut self, key: &str, value: &str) -> Result<(), LocalDbError> {
        self.transaction(|db| state::put_local_meta(&db.conn, key, value))
    }

    pub fn record_doc_history(
        &mut self,
        doc_id: &str,
        title: &str,
        content: &str,
        saved_at: i64,
        force_new: bool,
    ) -> Result<(), LocalDbError> {
        self.transaction(|db| doc_history::add_doc_history(&db.conn, doc_id, title, content, saved_at, force_new))
    }

    pub fn list_doc_history(&self, doc_id: &str, limit: i64) -> Result<Vec<DocHistoryEntry>, LocalDbError> {
        doc_history::list_doc_history(&self.conn, doc_id, limit)
    }

    pub fn rename_doc_history(&mut self, id: i64, name: Option<&str>) -> Result<(), LocalDbError> {
        self.transaction(|db| doc_history::rename_doc_history(&db.conn, id, name))
    }

    pub fn delete_doc_history(&mut self, id: i64) -> Result<(), LocalDbError> {
        self.transaction(|db| doc_history::delete_doc_history(&db.conn, id))
    }

    pub fn reset_docs_data(&mut self) -> Result<(), LocalDbError> {
        self.transaction(|db| reset_docs_data(&db.conn))
    }

}
