//! `note://` 深链：`note://capture?text=...` 打开快捷记录小窗并预填，`note://note/<id>` 唤醒主窗口定位卡片。

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_deep_link::DeepLinkExt;

use super::{show_capture, show_main, CaptureState, CAPTURE_LABEL, MAIN_LABEL};

/// 处理 `note://` 深链：
/// - `note://capture?text=...`：显示小窗、存预填文本并通知已打开的小窗；
/// - `note://note/<id>`：显示主窗口并唤醒前端取走待定位卡片 ID；
/// - 其他：仅显示主窗口。
pub fn handle_deep_link(app: &AppHandle, url: &tauri::Url) {
    if url.scheme() != "note" {
        return;
    }
    let host = url.host_str().unwrap_or("");
    let path = url.path().trim_matches('/');
    let note_id = if host == "note" { path.to_string() } else { String::new() };
    if host == "capture" || path == "capture" {
        let text = url
            .query_pairs()
            .find(|(k, _)| k == "text")
            .map(|(_, v)| v.to_string())
            .unwrap_or_default();
        {
            let state = app.state::<CaptureState>();
            if let Ok(mut prefill) = state.prefill.lock() {
                *prefill = Some(text.clone());
            };
        }
        if let Some(window) = app.get_webview_window(CAPTURE_LABEL) {
            show_capture(app, &window);
            let _ = app.emit_to(CAPTURE_LABEL, "capture-prefill", text);
        }
        return;
    }
    if !note_id.is_empty() {
        let state = app.state::<CaptureState>();
        if let Ok(mut pending) = state.pending_note.lock() {
            *pending = Some(note_id);
        };
        show_main(app);
        // 仅作唤醒信号：主窗口拿到后调用 `take_pending_note` 取走并清空，冷启动时挂载后同样取一次
        let _ = app.emit_to(MAIN_LABEL, "deep-link-note", ());
        return;
    }
    show_main(app);
}

pub fn register_deep_link(app: &AppHandle) {
    // 开发态（未打包）没有 Info.plist 里的 scheme 声明，运行时向系统注册 note://
    #[cfg(debug_assertions)]
    {
        let _ = app.deep_link().register_all();
    }
    let handle = app.clone();
    app.deep_link().on_open_url(move |event| {
        for url in event.urls() {
            handle_deep_link(&handle, &url);
        }
    });
}