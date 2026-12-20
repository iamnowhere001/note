//! 应用内更新（macOS，Tauri updater）：检查 → 下载并原地替换 .app → 重启生效。
//! 前端只通过命令交互；更新包真实性由 minisign 公钥校验（`tauri.conf.json > plugins.updater.pubkey`）。
//! 更新源是 GitHub Releases 的 `latest.json`（字段 `version` / `platforms.darwin-aarch64.{signature,url}`）。

use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;

/// 进度事件名：前端用 `tauriListen` 订阅 `{ downloaded, total }`（字节；total 未知时为 null）。
const PROGRESS_EVENT: &str = "note://update-progress";
/// 总大小未知时每累计这么多字节发一次进度事件，避免逐块刷屏。
const UNKNOWN_TOTAL_EMIT_STEP: u64 = 256 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub version: String,
    pub notes: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgress {
    downloaded: u64,
    total: Option<u64>,
}

/// 检查更新：有新版本返回信息，没有返回 null；网络/配置错误返回错误消息（前端转为「暂时无法检查更新」）。
#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let found = updater.check().await.map_err(|e| e.to_string())?;
    Ok(found.map(|update| UpdateInfo {
        current_version: update.current_version,
        version: update.version,
        notes: update.body,
    }))
}

/// 下载并安装更新（macOS 原地替换 .app 包，重启后运行新版本）；下载进度通过 `note://update-progress` 事件推送。
#[tauri::command]
pub async fn update_download(app: AppHandle) -> Result<(), String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(());
    };
    let handle = app.clone();
    let downloaded = Arc::new(AtomicU64::new(0));
    let counter = Arc::clone(&downloaded);
    let mut last_percent: i64 = -1;
    let mut last_emit: u64 = 0;
    update
        .download_and_install(
            move |chunk_len, total| {
                let now = counter.fetch_add(chunk_len as u64, Ordering::Relaxed) + chunk_len as u64;
                let should_emit = match total {
                    Some(total) if total > 0 => {
                        let percent = ((now as u128 * 100) / total as u128).min(100) as i64;
                        if percent != last_percent {
                            last_percent = percent;
                            true
                        } else {
                            false
                        }
                    }
                    _ => now.saturating_sub(last_emit) >= UNKNOWN_TOTAL_EMIT_STEP,
                };
                if should_emit {
                    last_emit = now;
                    let _ = handle.emit(PROGRESS_EVENT, UpdateProgress { downloaded: now, total });
                }
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    let _ = app.emit(
        PROGRESS_EVENT,
        UpdateProgress { downloaded: downloaded.load(Ordering::Relaxed), total: None },
    );
    Ok(())
}

/// 重启应用以运行已安装的新版本。
#[tauri::command]
pub fn update_restart(app: AppHandle) {
    app.restart();
}