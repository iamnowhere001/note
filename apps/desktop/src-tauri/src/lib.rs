//! Tauri 桌面壳：Rust 单写者 actor 持有 rusqlite，前端只通过命令读写。
//! 本地模式默认 origin = "local"；数据库按 hash(origin) 分库，不混数据、不删数据。

use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Sender};
use std::thread;

use note_local_db::{
    hash_origin, DocHistoryEntry, ExecResponse, LocalDb, NoteHistoryEntry, SearchHit, SnapshotData,
    StoreOp,
};
use tauri::Manager;
use tauri_plugin_global_shortcut::ShortcutState;

mod deploy;
mod menu;
mod quick;
mod update;
mod window_state;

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
struct DbActor {
    tx: Sender<Job>,
}

impl DbActor {
    fn spawn() -> Self {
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
                            None => ExecResponse {
                                ok: false,
                                storage_full: false,
                                message: "本地库尚未初始化".to_string(),
                                cleared: None,
                            },
                        };
                        let _ = reply.send(res);
                    }
                    Job::ExecBatch { ops, reply } => {
                        let res = match db.as_mut() {
                            Some(local) => local.apply_ops(&ops),
                            None => ops
                                .iter()
                                .map(|_| ExecResponse {
                                    ok: false,
                                    storage_full: false,
                                    message: "本地库尚未初始化".to_string(),
                                    cleared: None,
                                })
                                .collect(),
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
                            Some(local) => local
                                .list_doc_history(&doc_id, 30)
                                .map_err(|e| e.to_string()),
                            None => Err("本地库尚未初始化".to_string()),
                        };
                        let _ = reply.send(res);
                    }
                }
            }
        });
        Self { tx }
    }

    fn init(&self, data_dir: PathBuf, origin: String) -> Result<SnapshotData, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(Job::Init { data_dir, origin, reply: reply_tx })
            .map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }

    fn exec(&self, op: StoreOp) -> ExecResponse {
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

    fn exec_batch(&self, ops: Vec<StoreOp>) -> Vec<ExecResponse> {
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

    fn search(&self, query: String) -> Result<Vec<SearchHit>, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(Job::Search { query, reply: reply_tx })
            .map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }

    fn history(&self, note_id: String) -> Result<Vec<NoteHistoryEntry>, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(Job::History { note_id, reply: reply_tx })
            .map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }

    fn doc_history(&self, doc_id: String) -> Result<Vec<DocHistoryEntry>, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        self.tx
            .send(Job::DocHistory { doc_id, reply: reply_tx })
            .map_err(|e| e.to_string())?;
        reply_rx.recv().map_err(|e| e.to_string())?
    }
}

/// 数据库位置：<app_data_dir>/db/<hash(origin)>/note.db；local 模式固定目录 local。
fn open_for_origin(data_dir: &Path, origin: &str) -> Result<LocalDb, String> {
    let path = data_dir.join("db").join(hash_origin(origin)).join("note.db");
    LocalDb::open(&path).map_err(|e| e.to_string())
}

struct AppState {
    actor: DbActor,
}

#[tauri::command]
async fn db_init(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    origin: String,
) -> Result<SnapshotData, String> {
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let actor = state.actor.clone();
    tauri::async_runtime::spawn_blocking(move || actor.init(data_dir, origin))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn db_exec(state: tauri::State<'_, AppState>, op: StoreOp) -> Result<ExecResponse, String> {
    let actor = state.actor.clone();
    tauri::async_runtime::spawn_blocking(move || actor.exec(op))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn db_exec_batch(
    state: tauri::State<'_, AppState>,
    ops: Vec<StoreOp>,
) -> Result<Vec<ExecResponse>, String> {
    let actor = state.actor.clone();
    tauri::async_runtime::spawn_blocking(move || actor.exec_batch(ops))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn db_search(state: tauri::State<'_, AppState>, query: String) -> Result<Vec<SearchHit>, String> {
    let actor = state.actor.clone();
    tauri::async_runtime::spawn_blocking(move || actor.search(query))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn db_history(state: tauri::State<'_, AppState>, note_id: String) -> Result<Vec<NoteHistoryEntry>, String> {
    let actor = state.actor.clone();
    tauri::async_runtime::spawn_blocking(move || actor.history(note_id))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn db_doc_history(
    state: tauri::State<'_, AppState>,
    doc_id: String,
) -> Result<Vec<DocHistoryEntry>, String> {
    let actor = state.actor.clone();
    tauri::async_runtime::spawn_blocking(move || actor.doc_history(doc_id))
        .await
        .map_err(|e| e.to_string())?
}

/// 备份/导出目录：优先系统 Downloads（macOS/Windows 都由 Tauri 解析，兼容 OneDrive 等重定向），
/// 缺失时回退用户主目录；不再依赖 macOS/Linux 的 `HOME` 环境变量（Windows 用 USERPROFILE / 已知文件夹）。
fn resolve_backup_dir(download_dir: Option<PathBuf>, home_dir: Option<PathBuf>) -> Result<PathBuf, String> {
    if let Some(dir) = download_dir {
        if dir.is_dir() {
            return Ok(dir);
        }
    }
    if let Some(home) = home_dir {
        if home.is_dir() {
            return Ok(home);
        }
    }
    Err("找不到用户主目录".to_string())
}

/// 去掉路径分隔符等目录成分，只保留安全文件名；重名时追加 -1/-2 后缀避免覆盖旧备份。
fn backup_target_path(dir: &Path, filename: &str) -> PathBuf {
    let base = Path::new(filename)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty())
        .unwrap_or("note-backup.zip");
    let mut target = dir.join(base);
    if !target.exists() {
        return target;
    }
    let stem = Path::new(base)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("note-backup");
    let ext = Path::new(base)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("zip");
    let mut n = 1;
    loop {
        target = dir.join(format!("{stem}-{n}.{ext}"));
        if !target.exists() {
            return target;
        }
        n += 1;
    }
}

/// 导出备份：写入系统 Downloads（不存在则用户主目录），重名自动加 -1/-2 后缀。
#[tauri::command]
fn save_backup(app: tauri::AppHandle, filename: String, bytes: Vec<u8>) -> Result<String, String> {
    let dir = resolve_backup_dir(app.path().download_dir().ok(), app.path().home_dir().ok())?;
    let target = backup_target_path(&dir, &filename);
    std::fs::write(&target, bytes).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // ADR-0059：单实例必须先注册；启用 deep-link feature 后，第二实例的参数会先交给深链插件，
        // 回调只负责把已有主窗口唤到最前（Windows 重复启动 / note:// 唤醒都走这里）。
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            quick::show_main(app);
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let state = app.state::<quick::CaptureShortcutState>();
                    if state.is_current(shortcut) {
                        quick::toggle_capture(app);
                    }
                })
                .build(),
        )
        .menu(menu::build)
        .on_menu_event(|app, event| match event.id().as_ref() {
            menu::MENU_MAIN => quick::show_main(app),
            menu::MENU_CAPTURE => quick::toggle_capture(app),
            _ => {}
        })
        .manage(AppState { actor: DbActor::spawn() })
        .manage(quick::CaptureState::default())
        .manage(quick::CaptureShortcutState::default())
        .manage(update::UpdateState::default())
        .invoke_handler(tauri::generate_handler![
            db_init,
            db_exec,
            db_exec_batch,
            db_search,
            db_history,
            db_doc_history,
            save_backup,
            quick::capture_submit,
            quick::take_capture_items,
            quick::take_capture_texts,
            quick::take_capture_prefill,
            quick::take_pending_note,
            quick::set_capture_tags,
            quick::get_capture_tags,
            quick::hide_capture,
            quick::resize_capture,
            quick::show_main_window,
            quick::system::reveal_in_finder,
            quick::system::show_notification,
            quick::set_capture_shortcut,
            quick::system::read_clipboard_text,
            quick::tray::set_review_status,
            quick::system::dictation_control,
            update::update_check,
            update::update_download,
            update::update_cancel,
            update::update_restart,
            deploy::cf_deploy,
        ])
        .setup(|app| {
            let handle = app.handle();
            let state_path = handle
                .path()
                .app_data_dir()
                .map(|dir| dir.join("window-state.json"))
                .map_err(|e| e.to_string())?;
            handle.manage(window_state::WindowState::new(state_path));
            quick::build_tray(handle)?;
            quick::register_capture_shortcut(handle, quick::DEFAULT_CAPTURE_SHORTCUT)?;
            quick::register_deep_link(handle);
            window_state::restore(handle);
            // 首次启动也落一份初始几何，之后退出/隐藏时 flush 才有值可写
            window_state::record(handle);
            Ok(())
        })
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
                api.prevent_close();
                let _ = window.hide();
                window_state::flush(window.app_handle());
            }
            tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_)
                if window.label() == "main" =>
            {
                window_state::record(window.app_handle());
            }
            tauri::WindowEvent::Focused(false) if window.label() == "capture" => {
                let _ = window.hide();
                quick::note_autohide(window.app_handle());
            }
            _ => {}
        });

    let app = builder
        .build(tauri::generate_context!())
        .expect("启动 Note 失败");
    app.run(|app_handle, event| match event {
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Reopen { .. } => quick::show_main(app_handle),
        tauri::RunEvent::Exit => window_state::flush(app_handle),
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unique_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("note-backup-test-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    // 备份目录：优先存在的 Downloads，其次用户主目录；两者都不存在才报错
    #[test]
    fn backup_dir_prefers_downloads_then_home() {
        let root = unique_dir("dirs");
        let downloads = root.join("Downloads");
        let home = root.join("home");
        std::fs::create_dir_all(&downloads).unwrap();
        std::fs::create_dir_all(&home).unwrap();
        assert_eq!(
            resolve_backup_dir(Some(downloads.clone()), Some(home.clone())).unwrap(),
            downloads
        );
        assert_eq!(
            resolve_backup_dir(Some(root.join("missing")), Some(home.clone())).unwrap(),
            home
        );
        assert_eq!(resolve_backup_dir(None, Some(home)).unwrap(), root.join("home"));
        assert!(resolve_backup_dir(Some(root.join("a")), Some(root.join("b"))).is_err());
        let _ = std::fs::remove_dir_all(&root);
    }

    // 导出重名不覆盖：第二次自动加 -1，第三次加 -2；目录成分被剥掉只留文件名
    #[test]
    fn backup_target_path_avoids_overwrite() {
        let dir = unique_dir("targets");
        let first = backup_target_path(&dir, "../../note-2026.zip");
        assert_eq!(first.file_name().unwrap(), "note-2026.zip");
        std::fs::write(&first, b"a").unwrap();
        let second = backup_target_path(&dir, "note-2026.zip");
        assert_eq!(second.file_name().unwrap(), "note-2026-1.zip");
        std::fs::write(&second, b"b").unwrap();
        let third = backup_target_path(&dir, "note-2026.zip");
        assert_eq!(third.file_name().unwrap(), "note-2026-2.zip");
        let fallback = backup_target_path(&dir, "");
        assert_eq!(fallback.file_name().unwrap(), "note-backup.zip");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
