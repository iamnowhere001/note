//! 本地库 actor：单线程持有 rusqlite `LocalDb`，按 `hash_origin(origin)` 分库。
//! 与桌面壳同一套契约（`db_init` 可重复调用：换 origin 即关闭旧库、重开目标库）。

use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Sender};
use std::thread;

use note_local_db::{
    hash_origin, DocHistoryEntry, ExecResponse, LocalDb, NoteHistoryEntry, SearchHit, SnapshotData, StoreOp,
};

enum Job {
    Init {
        data_dir: PathBuf,
        origin: String,
        reply: Sender<Result<SnapshotData, String>>,
    },
    Exec {
        // StoreOp 体积较大（clippy::large_enum_variant）：装箱后通道消息更小
        op: Box<StoreOp>,
        reply: Sender<ExecResponse>,
    },
    ExecBatch {
        ops: Vec<StoreOp>,
        reply: Sender<Vec<ExecResponse>>,
    },
    Search {
        query: String,
        reply: Sender<Result<Vec<SearchHit>, String>>,
    },
    History {
        note_id: String,
        reply: Sender<Result<Vec<NoteHistoryEntry>, String>>,
    },
    DocHistory {
        doc_id: String,
        reply: Sender<Result<Vec<DocHistoryEntry>, String>>,
    },
}

#[derive(Clone)]
pub struct DbActor {
    tx: Sender<Job>,
}

fn not_ready_response() -> ExecResponse {
    ExecResponse {
        ok: false,
        storage_full: false,
        message: "本地库尚未初始化".to_string(),
        cleared: None,
    }
}

impl DbActor {
    pub fn spawn() -> Self {
        let (tx, rx) = mpsc::channel::<Job>();
        thread::spawn(move || {
            let mut db: Option<LocalDb> = None;
            while let Ok(job) = rx.recv() {
                match job {
                    Job::Init { data_dir, origin, reply } => {
                        let result = open_for_origin(&data_dir, &origin).and_then(|new_db| {
                            let snap = new_db.snapshot().map_err(|e| e.to_string())?;
                            db = Some(new_db);
                            Ok(snap)
                        });
                        let _ = reply.send(result);
                    }
                    Job::Exec { op, reply } => {
                        let res = match db.as_mut() {
                            Some(local) => match local.apply_op(&op) {
                                Ok(cleared) => ExecResponse::ok(cleared),
                                Err(err) => ExecResponse::err(&err),
                            },
                            None => not_ready_response(),
                        };
                        let _ = reply.send(res);
                    }
                    Job::ExecBatch { ops, reply } => {
                        let res = match db.as_mut() {
                            Some(local) => local.apply_ops(&ops),
                            None => ops.iter().map(|_| not_ready_response()).collect(),
                        };
                        let _ = reply.send(res);
                    }
                    Job::Search { query, reply } => {
                        let res = match db.as_ref() {
                            Some(local) => local.search_notes(&query).map_err(|e| e.to_string()),
                            None => Err("本地库尚未初始化".to_string()),
                        };
                        let _ = reply.send(res);
                    }
                    Job::History { note_id, reply } => {
                        let res = match db.as_ref() {
                            Some(local) => local.list_history(&note_id).map_err(|e| e.to_string()),
                            None => Err("本地库尚未初始化".to_string()),
                        };
                        let _ = reply.send(res);
                    }
                    Job::DocHistory { doc_id, reply } => {
                        let res = match db.as_ref() {
                            Some(local) => local.list_doc_history(&doc_id, 30).map_err(|e| e.to_string()),
                            None => Err("本地库尚未初始化".to_string()),
                        };
                        let _ = reply.send(res);
                    }
                }
            }
        });
        Self { tx }
    }

    pub fn init(&self, data_dir: PathBuf, origin: String) -> Result<SnapshotData, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(Job::Init { data_dir, origin, reply: reply_tx })
            .map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }

    pub fn exec(&self, op: StoreOp) -> ExecResponse {
        let (reply_tx, reply_rx) = mpsc::channel();
        if self.tx.send(Job::Exec { op: Box::new(op), reply: reply_tx }).is_err() {
            return ExecResponse {
                ok: false,
                storage_full: false,
                message: "本地库线程不可用".to_string(),
                cleared: None,
            };
        }
        reply_rx.recv().unwrap_or_else(|_| ExecResponse {
            ok: false,
            storage_full: false,
            message: "本地库线程无响应".to_string(),
            cleared: None,
        })
    }

    pub fn exec_batch(&self, ops: Vec<StoreOp>) -> Vec<ExecResponse> {
        let (reply_tx, reply_rx) = mpsc::channel();
        let count = ops.len();
        if self.tx.send(Job::ExecBatch { ops, reply: reply_tx }).is_err() {
            return (0..count)
                .map(|_| ExecResponse {
                    ok: false,
                    storage_full: false,
                    message: "本地库线程不可用".to_string(),
                    cleared: None,
                })
                .collect();
        }
        reply_rx.recv().unwrap_or_else(|_| {
            (0..count)
                .map(|_| ExecResponse {
                    ok: false,
                    storage_full: false,
                    message: "本地库线程无响应".to_string(),
                    cleared: None,
                })
                .collect()
        })
    }

    pub fn search(&self, query: String) -> Result<Vec<SearchHit>, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx.send(Job::Search { query, reply: reply_tx }).map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }

    pub fn history(&self, note_id: String) -> Result<Vec<NoteHistoryEntry>, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx.send(Job::History { note_id, reply: reply_tx }).map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }

    pub fn doc_history(&self, doc_id: String) -> Result<Vec<DocHistoryEntry>, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx.send(Job::DocHistory { doc_id, reply: reply_tx }).map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }
}

/// 数据库位置：<app_data_dir>/db/<hash(origin)>/note.db；local 模式固定目录 local。
pub fn open_for_origin(data_dir: &Path, origin: &str) -> Result<LocalDb, String> {
    let path = data_dir.join("db").join(hash_origin(origin)).join("note.db");
    LocalDb::open(&path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unique_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("note-mobile-db-test-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    // 分库规则与桌面端一致：local 固定目录 local，远端 origin 按 hash 分目录，且各自可打开
    #[test]
    fn open_for_origin_separates_local_and_remote_databases() {
        let root = unique_dir("origin");
        let local = open_for_origin(&root, "local").unwrap();
        let remote = open_for_origin(&root, "https://note.example.workers.dev").unwrap();
        assert!(root.join("db").join("local").join("note.db").is_file());
        assert!(root
            .join("db")
            .join(hash_origin("https://note.example.workers.dev"))
            .join("note.db")
            .is_file());
        drop(local);
        drop(remote);
        let _ = std::fs::remove_dir_all(&root);
    }

    // actor 初始化后可搜索；切换 origin 后再搜同一关键词互不串库
    #[test]
    fn actor_switches_origin_without_mixing_data() {
        let root = unique_dir("actor");
        let actor = DbActor::spawn();
        let snap_local = actor.init(root.clone(), "local".to_string()).unwrap();
        assert_eq!(snap_local.notes.len(), 0);
        let snap_remote = actor.init(root.clone(), "https://note.example.workers.dev".to_string()).unwrap();
        assert_eq!(snap_remote.notes.len(), 0);
        assert!(actor.search("不存在的词".to_string()).unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&root);
    }
}
