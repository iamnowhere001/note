//! 桌面快捷记录（ADR-0010）：菜单栏托盘、无边框小窗、跨窗口队列与 note:// 深链、系统通知。
//! 小窗本身不持有本地库：提交文本进入 Rust 队列，由主窗口的 `useCaptureInbox` 排空并写入本地库。

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};
use tauri_plugin_deep_link::DeepLinkExt;

const CAPTURE_LABEL: &str = "capture";
const MAIN_LABEL: &str = "main";
const CAPTURE_MARGIN: f64 = 16.0;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TagItem {
    pub key: String,
    pub name: String,
    pub count: u32,
}

#[derive(Default)]
pub struct CaptureState {
    /// 待主窗口写入的快捷记录文本（主窗口未就绪时也不丢）
    queue: Mutex<Vec<String>>,
    /// 深链预填文本（冷启动时先存状态，小窗挂载后取走）
    prefill: Mutex<Option<String>>,
    /// 主窗口同步过来的标签候选（供小窗 `#` 补全）
    tags: Mutex<Vec<TagItem>>,
    /// 失焦自动隐藏的时刻：避免点击托盘导致「失焦隐藏 → 托盘点击又立即显示」的抖动
    last_autohide: Mutex<Option<Instant>>,
}

pub fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_main = MenuItem::with_id(app, "open-main", "打开主窗口", true, None::<&str>)?;
    let open_capture = MenuItem::with_id(app, "open-capture", "快捷记录", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open_main, &open_capture, &separator, &quit])?;

    let mut builder = TrayIconBuilder::with_id("note-tray")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open-main" => show_main(app),
            "open-capture" => toggle_capture(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_capture(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_LABEL) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn note_autohide(app: &AppHandle) {
    let state = app.state::<CaptureState>();
    if let Ok(mut last) = state.last_autohide.lock() {
        *last = Some(Instant::now());
    };
}

pub fn toggle_capture(app: &AppHandle) {
    {
        let state = app.state::<CaptureState>();
        if let Ok(last) = state.last_autohide.lock() {
            if let Some(at) = *last {
                if at.elapsed() < Duration::from_millis(250) {
                    return;
                }
            }
        };
    }
    let Some(window) = app.get_webview_window(CAPTURE_LABEL) else {
        return;
    };
    if window.is_visible().unwrap_or(false) {
        let _ = window.hide();
    } else {
        show_capture(app, &window);
    }
}

fn show_capture(app: &AppHandle, window: &WebviewWindow) {
    position_capture(app, window);
    let _ = window.show();
    let _ = window.set_focus();
    let _ = app.emit_to(CAPTURE_LABEL, "capture-focus", ());
}

/// 定位到鼠标所在屏幕右上角（失败时回退主屏）。
fn position_capture(app: &AppHandle, window: &WebviewWindow) {
    let Ok(cursor) = app.cursor_position() else {
        return;
    };
    let monitor = app
        .monitor_from_point(cursor.x, cursor.y)
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return;
    };
    let scale = monitor.scale_factor();
    let size = window
        .outer_size()
        .unwrap_or_else(|_| PhysicalSize::new(420, 260));
    let margin = (CAPTURE_MARGIN * scale) as i32;
    let x = monitor.position().x + monitor.size().width as i32 - size.width as i32 - margin;
    let y = monitor.position().y + margin;
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

/// 处理 `note://capture?text=...`：显示小窗、存预填文本并通知已打开的小窗。
pub fn handle_deep_link(app: &AppHandle, url: &tauri::Url) {
    if url.scheme() != "note" {
        return;
    }
    let host = url.host_str().unwrap_or("");
    let path = url.path().trim_matches('/');
    let is_capture = host == "capture" || path == "capture";
    if !is_capture {
        show_main(app);
        return;
    }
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

#[tauri::command]
pub fn capture_submit(app: AppHandle, text: String) {
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        return;
    }
    {
        let state = app.state::<CaptureState>();
        if let Ok(mut queue) = state.queue.lock() {
            queue.push(trimmed);
        };
    }
    let _ = app.emit_to(MAIN_LABEL, "capture-submit", ());
}

#[tauri::command]
pub fn take_capture_texts(state: tauri::State<'_, CaptureState>) -> Vec<String> {
    state
        .queue
        .lock()
        .map(|mut q| std::mem::take(&mut *q))
        .unwrap_or_default()
}

#[tauri::command]
pub fn take_capture_prefill(state: tauri::State<'_, CaptureState>) -> Option<String> {
    state.prefill.lock().ok().and_then(|mut p| p.take())
}

#[tauri::command]
pub fn set_capture_tags(state: tauri::State<'_, CaptureState>, tags: Vec<TagItem>) {
    if let Ok(mut cached) = state.tags.lock() {
        *cached = tags;
    }
}

#[tauri::command]
pub fn get_capture_tags(state: tauri::State<'_, CaptureState>) -> Vec<TagItem> {
    state.tags.lock().map(|t| t.clone()).unwrap_or_default()
}

#[tauri::command]
pub fn hide_capture(app: AppHandle) {
    if let Some(window) = app.get_webview_window(CAPTURE_LABEL) {
        let _ = window.hide();
    }
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) {
    show_main(&app);
}

/// 系统通知：macOS 用自带 osascript（参数走 argv，不拼接脚本）；其他平台明确失败由前端回退。
#[cfg(target_os = "macos")]
#[tauri::command]
pub fn show_notification(title: String, body: String) -> Result<(), String> {
    let script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run";
    let status = std::process::Command::new("osascript")
        .arg("-e")
        .arg(script)
        .arg(&title)
        .arg(&body)
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("系统通知发送失败".to_string())
    }
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub fn show_notification(_title: String, _body: String) -> Result<(), String> {
    Err("当前平台不支持系统通知".to_string())
}
