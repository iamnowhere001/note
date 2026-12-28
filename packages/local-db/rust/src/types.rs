//! 与 `@note/sync` / `@note/local-db` TS 类型一一对应的 serde 结构（camelCase）。

use std::collections::HashMap;
use std::fmt;

use rusqlite::ErrorCode;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LocalNote {
    pub id: String,
    pub content: String,
    pub created_at: i64,
    pub client_created_at: i64,
    pub updated_at: i64,
    pub pinned: bool,
    pub deleted_at: Option<i64>,
    pub conflict_of: Option<String>,
    pub attachment_ids: Vec<String>,
    pub server_rev: i64,
    pub dirty: bool,
    pub local_edit_seq: i64,
    pub never_synced: bool,
    #[serde(default)]
    pub unlock_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PendingPayload {
    pub content: String,
    pub created_at: i64,
    pub pinned: bool,
    pub deleted_at: Option<i64>,
    pub conflict_of: Option<String>,
    pub attachment_ids: Vec<String>,
    #[serde(default)]
    pub unlock_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NoteHistoryEntry {
    pub id: i64,
    pub content: String,
    pub saved_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PendingMutation {
    pub mutation_id: String,
    pub note_id: String,
    pub base_rev: i64,
    pub edit_seq: i64,
    /// put（缺省）= 普通写入；delete = 回收站彻底删除（ADR-0029）
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    pub payload: PendingPayload,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SettingPending {
    pub mutation_id: String,
    pub base_rev: i64,
    pub edit_seq: i64,
}

fn default_object() -> Value {
    serde_json::json!({})
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LocalSetting {
    #[serde(default = "default_object")]
    pub value: Value,
    pub server_rev: i64,
    pub dirty: bool,
    pub local_edit_seq: i64,
    pub pending: Option<SettingPending>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct SyncMeta {
    pub cursor: i64,
    pub push_limit: i64,
    pub pull_limit: i64,
    pub push_streak: i64,
    pub pull_streak: i64,
    pub last_sync_at: Option<i64>,
    pub last_maintenance_at: Option<i64>,
}

impl Default for SyncMeta {
    fn default() -> Self {
        Self {
            cursor: 0,
            push_limit: 3,
            pull_limit: 50,
            push_streak: 0,
            pull_streak: 0,
            last_sync_at: None,
            last_maintenance_at: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LocalKb {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default)]
    pub pinned: bool,
    pub created_at: i64,
    pub updated_at: i64,
    #[serde(default)]
    pub deleted_at: Option<i64>,
    #[serde(default)]
    pub server_rev: i64,
    #[serde(default)]
    pub dirty: bool,
    #[serde(default)]
    pub local_edit_seq: i64,
    #[serde(default)]
    pub never_synced: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LocalDoc {
    pub id: String,
    pub kb_id: String,
    #[serde(default)]
    pub parent_id: Option<String>,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default)]
    pub pinned: bool,
    pub created_at: i64,
    #[serde(default)]
    pub client_created_at: i64,
    pub updated_at: i64,
    #[serde(default)]
    pub deleted_at: Option<i64>,
    #[serde(default)]
    pub conflict_of: Option<String>,
    #[serde(default)]
    pub attachment_ids: Vec<String>,
    #[serde(default)]
    pub server_rev: i64,
    #[serde(default)]
    pub dirty: bool,
    #[serde(default)]
    pub local_edit_seq: i64,
    #[serde(default)]
    pub never_synced: bool,
}

/// 文档域待发 mutation（payload 原样保留 KbPutPayload / DocPutPayload 的 JSON 字段）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DocPendingMutation {
    pub mutation_id: String,
    pub entity_type: String,
    pub entity_id: String,
    pub base_rev: i64,
    pub edit_seq: i64,
    pub kind: String,
    pub payload: Value,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DocHistoryEntry {
    pub id: i64,
    pub doc_id: String,
    pub title: String,
    pub content: String,
    pub saved_at: i64,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotData {
    pub notes: HashMap<String, LocalNote>,
    pub pending: HashMap<String, PendingMutation>,
    pub setting: Option<LocalSetting>,
    pub meta: SyncMeta,
    #[serde(default)]
    pub kbs: HashMap<String, LocalKb>,
    #[serde(default)]
    pub docs: HashMap<String, LocalDoc>,
    #[serde(default)]
    pub doc_pending: HashMap<String, DocPendingMutation>,
    #[serde(default)]
    pub local_meta: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum StoreOp {
    PutNote { note: LocalNote },
    DeleteNote { id: String },
    PutPending { pending: PendingMutation },
    DeletePending { note_id: String },
    PutSetting { setting: LocalSetting },
    PutMeta { meta: SyncMeta },
    ClearAll,
    ClearImageCache,
    ImportSnapshot { snapshot: SnapshotData },
    PutHistory { note_id: String, content: String, saved_at: i64 },
    PutKb { kb: LocalKb },
    DeleteKb { id: String },
    PutDoc { doc: LocalDoc },
    DeleteDoc { id: String },
    PutDocPending { pending: DocPendingMutation },
    DeleteDocPending { entity_id: String },
    PutLocalMeta { key: String, value: String },
    PutDocHistory {
        doc_id: String,
        title: String,
        content: String,
        saved_at: i64,
        #[serde(default)]
        force_new: bool,
    },
    RenameDocHistory { id: i64, name: Option<String> },
    DeleteDocHistory { id: i64 },
    ResetDocsData,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub note: LocalNote,
    pub score: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecResponse {
    pub ok: bool,
    pub storage_full: bool,
    pub message: String,
    pub cleared: Option<i64>,
}

impl ExecResponse {
    pub fn ok(cleared: Option<i64>) -> Self {
        Self { ok: true, storage_full: false, message: String::new(), cleared }
    }

    pub fn err(err: &LocalDbError) -> Self {
        Self {
            ok: false,
            storage_full: matches!(err, LocalDbError::StorageFull),
            message: err.to_string(),
            cleared: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TagCount {
    pub key: String,
    pub name: String,
    pub count: i64,
}

#[derive(Debug)]
pub enum LocalDbError {
    StorageFull,
    Sqlite(rusqlite::Error),
    Json(serde_json::Error),
    Other(String),
}

impl fmt::Display for LocalDbError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            LocalDbError::StorageFull => write!(f, "本地存储空间不足"),
            LocalDbError::Sqlite(e) => write!(f, "{e}"),
            LocalDbError::Json(e) => write!(f, "{e}"),
            LocalDbError::Other(s) => write!(f, "{s}"),
        }
    }
}

impl std::error::Error for LocalDbError {}

pub fn is_storage_full_sqlite(err: &rusqlite::Error) -> bool {
    match err {
        rusqlite::Error::SqliteFailure(e, msg) => {
            e.code == ErrorCode::DiskFull
                || msg
                    .as_deref()
                    .map(|m| m.contains("database or disk is full") || m.contains("SQLITE_FULL"))
                    .unwrap_or(false)
        }
        other => {
            let text = other.to_string().to_lowercase();
            text.contains("quota") || text.contains("sqlite_full")
        }
    }
}

impl From<rusqlite::Error> for LocalDbError {
    fn from(err: rusqlite::Error) -> Self {
        if is_storage_full_sqlite(&err) {
            LocalDbError::StorageFull
        } else {
            LocalDbError::Sqlite(err)
        }
    }
}

impl From<serde_json::Error> for LocalDbError {
    fn from(err: serde_json::Error) -> Self {
        LocalDbError::Json(err)
    }
}
