//! Tauri 2 Android 移动壳（ADR-0067）：独立 crate，复用 `apps/web/dist` 与 `note-local-db`。
//! 默认本地模式 origin = "local"；与桌面壳同一套 `db_*` 命令契约，不触碰 `apps/desktop`。

use std::sync::Mutex;

use note_local_db::{DocHistoryEntry, ExecResponse, NoteHistoryEntry, SearchHit, SnapshotData, StoreOp};
use tauri::Manager;

mod db;
mod mobile;

use db::DbActor;
#[cfg(target_os = "android")]
use mobile::StoragePlugin;
use mobile::{AppInfo, ShareState};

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
async fn db_exec_batch(state: tauri::State<'_, AppState>, ops: Vec<StoreOp>) -> Result<Vec<ExecResponse>, String> {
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

/// 导出备份：Android 走 Kotlin 插件落 `MediaStore.Downloads/note`（返回 `Download/note/<file>`）；
/// 其他平台（单元测试 / 桌面壳复用）落 Downloads → 主目录 → 应用数据 exports。
#[tauri::command]
async fn save_backup(app: tauri::AppHandle, filename: String, bytes: Vec<u8>) -> Result<String, String> {
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || {
            mobile::save_backup_via_mediastore(&storage, &filename, &bytes)
        })
        .await
        .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let dir = mobile::resolve_backup_dir(
            app.path().download_dir().ok(),
            app.path().home_dir().ok(),
            app.path().app_data_dir().ok(),
        )?;
        let target = mobile::backup_target_path(&dir, &filename);
        mobile::write_backup(&target, &bytes)
    }
}

#[tauri::command]
fn app_info(app: tauri::AppHandle) -> AppInfo {
    AppInfo { version: app.package_info().version.to_string(), platform: "android" }
}

/// 前端启动 / 回到前台后取走待处理分享文本（取一次即清空）：Android 走 Kotlin 暂存，其余平台走内存 ShareState。
#[tauri::command]
async fn take_share_intent(
    app: tauri::AppHandle,
    share: tauri::State<'_, ShareState>,
) -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    {
        let _ = &share;
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || mobile::take_share_via_plugin(&storage))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(mobile::truncate_share_text(mobile::take_share_text(&share)?))
    }
}

/// 取走原生启动路由（快捷方式 / 通知点按）：compose / review / random；取一次即清空。
#[tauri::command]
async fn take_launch_route(app: tauri::AppHandle) -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || mobile::take_route_via_plugin(&storage))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(None)
    }
}

/// 写一条暂存（C3 由 Kotlin / 原生桥在收到 `ACTION_SEND` 时调用；Android 真机走 Kotlin 暂存，这里保留命令面）。
#[tauri::command]
fn set_share_intent(share: tauri::State<'_, ShareState>, text: Option<String>) -> Result<(), String> {
    mobile::store_share_text(&share, text)
}

/// 打开外链：只放行 https://，Android 经 Kotlin Intent 拉起系统浏览器；其他平台安静返回。
#[tauri::command]
async fn open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !mobile::is_allowed_external_url(&url) {
        return Err("只允许打开 https 链接".to_string());
    }
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || mobile::open_url_via_plugin(&storage, &url))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(())
    }
}

/// 通知权限状态（Android 13+ 运行时权限：granted / denied / default；非 Android 为 unsupported）。
#[tauri::command]
async fn notification_permission_state(app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || mobile::notification_permission_via_plugin(&storage, false))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok("unsupported".to_string())
    }
}

/// 请求通知权限（Android 13+ 弹系统授权框；返回请求前状态，页面回到前台后再查一次）。
#[tauri::command]
async fn request_notification_permission(app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || mobile::notification_permission_via_plugin(&storage, true))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok("unsupported".to_string())
    }
}

/// 每日回顾本地通知：把开关 / 时刻 / 标题正文 / 渠道名交给原生排闹钟（关闭时撤销并清掉通知）。
#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn schedule_review_reminder(
    app: tauri::AppHandle,
    enabled: bool,
    hour: i64,
    minute: i64,
    title: String,
    body: String,
    channel_name: String,
) -> Result<(), String> {
    let (hour, minute) = mobile::validate_reminder_time(hour, minute)?;
    #[cfg(target_os = "android")]
    {
        let _ = &app;
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        let payload = serde_json::json!({
            "enabled": enabled,
            "hour": hour,
            "minute": minute,
            "title": title,
            "body": body,
            "channelName": channel_name,
        });
        tauri::async_runtime::spawn_blocking(move || mobile::schedule_reminder_via_plugin(&storage, payload))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, enabled, hour, minute, title, body, channel_name);
        Ok(())
    }
}

/// 系统栏亮暗切换（M185-04）：Android 经 Kotlin 插件调 `WindowInsetsControllerCompat`；其他平台安静返回。
#[tauri::command]
async fn set_system_bars(app: tauri::AppHandle, theme: String) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || {
            mobile::call_system_plugin(&storage, "setSystemBars", serde_json::json!({ "theme": theme }))
        })
        .await
        .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, theme);
        Ok(())
    }
}

/// 触感反馈（M185-04）：Android 经 Kotlin 插件 `performHapticFeedback`；其他平台安静返回。
#[tauri::command]
async fn haptic(app: tauri::AppHandle, kind: String) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        let storage = app.state::<StoragePlugin<tauri::Wry>>().inner().clone();
        tauri::async_runtime::spawn_blocking(move || {
            mobile::call_system_plugin(&storage, "haptic", serde_json::json!({ "kind": kind }))
        })
        .await
        .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, kind);
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .manage(AppState { actor: DbActor::spawn() })
        .manage(ShareState(Mutex::new(None)));
    // Android 专属移动插件（MediaStore 导出 / 系统能力）：Kotlin `NoteStoragePlugin` 在 com.note.mobile
    #[cfg(target_os = "android")]
    let builder = builder.plugin(
        tauri::plugin::Builder::<tauri::Wry, ()>::new("note-storage")
            .setup(|app, api| {
                let handle = api.register_android_plugin("com.note.mobile", "NoteStoragePlugin")?;
                app.manage(StoragePlugin(handle));
                Ok(())
            })
            .build(),
    );
    builder
        .invoke_handler(tauri::generate_handler![
            db_init,
            db_exec,
            db_exec_batch,
            db_search,
            db_history,
            db_doc_history,
            save_backup,
            app_info,
            take_share_intent,
            take_launch_route,
            set_share_intent,
            open_url,
            notification_permission_state,
            request_notification_permission,
            schedule_review_reminder,
            set_system_bars,
            haptic,
        ])
        .run(tauri::generate_context!())
        .expect("启动 Note Android 失败");
}
