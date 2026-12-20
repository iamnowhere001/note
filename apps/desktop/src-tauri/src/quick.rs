//! 桌面快捷记录（ADR-0010）：菜单栏托盘、无边框小窗、跨窗口队列与 note:// 深链、系统通知。
//! 小窗本身不持有本地库：提交文本进入 Rust 队列，由主窗口的 `useCaptureInbox` 排空并写入本地库。

use std::path::Path;
use std::str::FromStr;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

const CAPTURE_LABEL: &str = "capture";
const TRAY_ID: &str = "note-tray";
const TRAY_REVIEW_STATUS_ID: &str = "review-status";
/// 无回顾小标记 / 已回顾（菜单栏标题只显示安静的 ✓，不换图标、不加红点）
const REVIEW_TITLE_DONE: &str = "✓";
const MAIN_LABEL: &str = "main";
const CAPTURE_MARGIN: f64 = 16.0;
/// 快捷记录小窗宽度与高度范围（逻辑像素）；前端按内容溢出请求高度，Rust 侧夹紧并保持右上角锚点
pub const CAPTURE_WIDTH: f64 = 420.0;
pub const CAPTURE_MIN_HEIGHT: f64 = 260.0;
pub const CAPTURE_MAX_HEIGHT: f64 = 460.0;

/// 纯函数：快捷记录小窗高度夹紧到 [260, 460]；非法值（NaN）回落到最小高度。
pub fn clamp_capture_height(height: f64) -> f64 {
    if !height.is_finite() {
        return CAPTURE_MIN_HEIGHT;
    }
    height.clamp(CAPTURE_MIN_HEIGHT, CAPTURE_MAX_HEIGHT)
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TagItem {
    pub key: String,
    pub name: String,
    pub count: u32,
}

/// 队列里的一条快捷记录：纯文本或文本 + 已落盘附件 id（图片由小窗按需处理）
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CaptureItem {
    pub text: String,
    #[serde(default)]
    pub attachment_ids: Vec<String>,
}

pub const DEFAULT_CAPTURE_SHORTCUT: &str = "CommandOrControl+Shift+Space";

/// 当前生效的全局快捷键（供事件分发比较与自定义切换时注销旧键）
pub struct CaptureShortcutState {
    current: Mutex<Option<Shortcut>>,
}

impl Default for CaptureShortcutState {
    fn default() -> Self {
        Self { current: Mutex::new(None) }
    }
}

impl CaptureShortcutState {
    pub fn is_current(&self, shortcut: &Shortcut) -> bool {
        self.current.lock().ok().and_then(|c| c.clone()).as_ref() == Some(shortcut)
    }
}

pub fn parse_capture_shortcut(accelerator: &str) -> Result<Shortcut, String> {
    let shortcut = Shortcut::from_str(accelerator).map_err(|_| "快捷键格式不受支持".to_string())?;
    if shortcut.mods.is_empty() {
        return Err("快捷键需要包含修饰键".to_string());
    }
    Ok(shortcut)
}

/// 注册初始全局快捷键（setup 阶段调用）
pub fn register_capture_shortcut(app: &AppHandle, accelerator: &str) -> Result<(), String> {
    let shortcut = parse_capture_shortcut(accelerator)?;
    app.global_shortcut()
        .register(shortcut.clone())
        .map_err(|e| e.to_string())?;
    let state = app.state::<CaptureShortcutState>();
    state
        .current
        .lock()
        .map_err(|_| "快捷键状态不可用".to_string())?
        .replace(shortcut);
    Ok(())
}

/// 自定义全局快捷键：解析并即时重注册；新键失败时恢复旧键。
#[tauri::command]
pub fn set_capture_shortcut(
    app: AppHandle,
    state: State<'_, CaptureShortcutState>,
    accelerator: String,
) -> Result<(), String> {
    let next = parse_capture_shortcut(&accelerator)?;
    let prev = state
        .current
        .lock()
        .map_err(|_| "快捷键状态不可用".to_string())?
        .clone();
    if prev.as_ref() == Some(&next) {
        return Ok(());
    }
    let gs = app.global_shortcut();
    if let Some(old) = &prev {
        let _ = gs.unregister(old.clone());
    }
    match gs.register(next.clone()) {
        Ok(()) => {
            if let Ok(mut current) = state.current.lock() {
                *current = Some(next);
            }
            Ok(())
        }
        Err(err) => {
            if let Some(old) = prev {
                let _ = gs.register(old);
            }
            Err(format!("无法注册快捷键：{err}"))
        }
    }
}

#[derive(Default)]
pub struct CaptureState {
    /// 待主窗口写入的快捷记录（主窗口未就绪时也不丢）
    queue: Mutex<Vec<CaptureItem>>,
    /// 深链预填文本（冷启动时先存状态，小窗挂载后取走）
    prefill: Mutex<Option<String>>,
    /// 深链待定位卡片 ID（主窗口挂载后或收到唤醒事件时取走）
    pending_note: Mutex<Option<String>>,
    /// 主窗口同步过来的标签候选（供小窗 `#` 补全）
    tags: Mutex<Vec<TagItem>>,
    /// 失焦自动隐藏的时刻：避免点击托盘导致「失焦隐藏 → 托盘点击又立即显示」的抖动
    last_autohide: Mutex<Option<Instant>>,
}

/// 纯函数：托盘菜单里的「今日是否已回顾」状态文字（禁用菜单项，只读展示）
pub fn review_status_text(reviewed: bool) -> &'static str {
    if reviewed {
        "今日已回顾"
    } else {
        "今日尚未回顾"
    }
}

/// 纯函数：菜单栏标题小标记——已回顾显示 ✓，未回顾为空（安静，不制造提醒压力）
pub fn review_status_title(reviewed: bool) -> Option<&'static str> {
    if reviewed {
        Some(REVIEW_TITLE_DONE)
    } else {
        None
    }
}

/// 纯函数：托盘悬停提示
pub fn review_status_tooltip(reviewed: bool) -> String {
    format!("note · {}", review_status_text(reviewed))
}

/// 托盘菜单：顶部是只读的「今日是否已回顾」状态项，其余与 M4-04 相同
fn build_tray_menu<R: tauri::Runtime, M: Manager<R>>(manager: &M, reviewed: bool) -> tauri::Result<Menu<R>> {
    let review_status = MenuItem::with_id(manager, TRAY_REVIEW_STATUS_ID, review_status_text(reviewed), false, None::<&str>)?;
    let open_main = MenuItem::with_id(manager, "open-main", "打开主窗口", true, None::<&str>)?;
    let open_capture = MenuItem::with_id(manager, "open-capture", "快捷记录", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(manager)?;
    let quit = MenuItem::with_id(manager, "quit", "退出 Note", true, None::<&str>)?;
    Menu::with_items(manager, &[&review_status, &separator, &open_main, &open_capture, &quit])
}

pub fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = build_tray_menu(app, false)?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .tooltip(review_status_tooltip(false))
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
    // 菜单栏用单色模板图标（22pt @2x，随浅/深色菜单栏自动反色），不再复用彩色应用图标
    match Image::from_bytes(include_bytes!("../icons/tray-template.png")) {
        Ok(icon) => builder = builder.icon_templated(icon),
        Err(_) => {
            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }
        }
    }
    builder.build(app)?;
    Ok(())
}

/// 菜单栏「今日是否已回顾」状态（M7-05）：主窗口按本地记录调用；只更新禁用菜单项文字、悬停提示与 macOS 菜单栏标题
#[tauri::command]
pub fn set_review_status(app: AppHandle, reviewed: bool) -> Result<(), String> {
    let tray = app.tray_by_id(TRAY_ID).ok_or_else(|| "托盘尚未就绪".to_string())?;
    let menu = build_tray_menu(&app, reviewed).map_err(|e| e.to_string())?;
    tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    tray.set_tooltip(Some(review_status_tooltip(reviewed))).map_err(|e| e.to_string())?;
    tray.set_title(review_status_title(reviewed)).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn show_main(app: &AppHandle) {
    // 先收起悬浮小窗，避免应用被激活时系统把「上次活跃窗口」——小窗——重新带到最前抢走焦点
    if let Some(capture) = app.get_webview_window(CAPTURE_LABEL) {
        let _ = capture.hide();
    }
    // ⌘H 隐藏应用后，show() 才会取消应用级隐藏，否则窗口 show 了也仍在后台
    let _ = app.show();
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

#[tauri::command]
pub fn capture_submit(app: AppHandle, text: String, attachment_ids: Option<Vec<String>>) {
    let trimmed = text.trim().to_string();
    let ids = attachment_ids.unwrap_or_default();
    if trimmed.is_empty() && ids.is_empty() {
        return;
    }
    {
        let state = app.state::<CaptureState>();
        if let Ok(mut queue) = state.queue.lock() {
            queue.push(CaptureItem { text: trimmed, attachment_ids: ids });
        };
    }
    let _ = app.emit_to(MAIN_LABEL, "capture-submit", ());
}

#[tauri::command]
pub fn take_capture_items(state: State<'_, CaptureState>) -> Vec<CaptureItem> {
    state
        .queue
        .lock()
        .map(|mut q| std::mem::take(&mut *q))
        .unwrap_or_default()
}

/// 旧壳兼容：只取文本（会连同附件记录一起排空）
#[tauri::command]
pub fn take_capture_texts(state: State<'_, CaptureState>) -> Vec<String> {
    state
        .queue
        .lock()
        .map(|mut q| std::mem::take(&mut *q).into_iter().map(|item| item.text).collect())
        .unwrap_or_default()
}

/// 读取剪贴板纯文本（macOS 用系统自带 pbpaste，不引入新依赖）；空或失败返回 None。
#[cfg(target_os = "macos")]
#[tauri::command]
pub fn read_clipboard_text() -> Option<String> {
    let out = std::process::Command::new("pbpaste").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return None;
    }
    Some(trimmed.chars().take(5000).collect())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub fn read_clipboard_text() -> Option<String> {
    None
}

#[tauri::command]
pub fn take_capture_prefill(state: tauri::State<'_, CaptureState>) -> Option<String> {
    state.prefill.lock().ok().and_then(|mut p| p.take())
}

/// 取走深链待定位的卡片 ID（取即清空，避免刷新后重复跳转）。
#[tauri::command]
pub fn take_pending_note(state: tauri::State<'_, CaptureState>) -> Option<String> {
    state.pending_note.lock().ok().and_then(|mut p| p.take())
}

/// 快捷记录小窗按内容自适应高度（逻辑像素）：夹紧到 [260, 460] 并保持左上角不漂移。
#[tauri::command]
pub fn resize_capture(app: AppHandle, height: f64) {
    let Some(window) = app.get_webview_window(CAPTURE_LABEL) else { return };
    let clamped = clamp_capture_height(height);
    let anchor = window.outer_position().ok();
    let _ = window.set_size(LogicalSize::new(CAPTURE_WIDTH, clamped));
    if let Some(pos) = anchor {
        // macOS 改尺寸时保持左下角原点，显式写回原左上角，避免窗口向上漂移
        let _ = window.set_position(pos);
    }
}

/// 在访达中显示导出的文件（仅 macOS；只接受存在的绝对路径）。
#[cfg(target_os = "macos")]
#[tauri::command]
pub fn reveal_in_finder(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.is_absolute() || !target.exists() {
        return Err("文件不存在".to_string());
    }
    let status = std::process::Command::new("open")
        .arg("-R")
        .arg(target)
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("无法在访达中显示".to_string())
    }
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub fn reveal_in_finder(_path: String) -> Result<(), String> {
    Err("当前平台不支持在访达中显示".to_string())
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

/// 语音便签（M7-06 / ADR-0014）：调用 macOS 系统听写（本机识别）。只从菜单栏里点「开始听写/停止听写」，
/// 不录音、不接触音频；未授权或菜单项不存在时返回错误，由前端提示用户按系统听写快捷键手动开始。
#[cfg(target_os = "macos")]
const DICTATION_SCRIPT: &str = r#"on run argv
  set mode to item 1 of argv
  tell application "System Events"
    set frontProc to first application process whose frontmost is true
    tell frontProc
      repeat with mbi in menu bar items of menu bar 1
        try
          repeat with mi in menu items of menu 1 of mbi
            set nm to name of mi
            if nm is missing value then
              set nm to ""
            end if
            if mode is "start" then
              if nm starts with "开始听写" or nm starts with "Start Dictation" then
                click mi
                return "started"
              end if
            else
              if nm starts with "停止听写" or nm starts with "Stop Dictation" then
                click mi
                return "stopped"
              end if
            end if
          end repeat
        end try
      end repeat
    end tell
  end tell
  return "notfound"
end run"#;

/// 纯函数：解析 osascript 的标准输出为听写结果（started / stopped / notfound）
pub fn parse_dictation_outcome(stdout: &str) -> &'static str {
    match stdout.trim() {
        "started" => "started",
        "stopped" => "stopped",
        _ => "notfound",
    }
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub fn dictation_control(mode: String) -> Result<String, String> {
    if mode != "start" && mode != "stop" {
        return Err("未知的听写操作".to_string());
    }
    let output = std::process::Command::new("osascript")
        .arg("-e")
        .arg(DICTATION_SCRIPT)
        .arg(&mode)
        .output()
        .map_err(|_| "无法调用系统听写".to_string())?;
    if !output.status.success() {
        return Err("系统听写未授权或不可用".to_string());
    }
    Ok(parse_dictation_outcome(&String::from_utf8_lossy(&output.stdout)).to_string())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub fn dictation_control(_mode: String) -> Result<String, String> {
    Err("当前平台不支持系统听写".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    // 快捷小窗高度夹紧在 [260, 460]，NaN 回落到最小高度
    #[test]
    fn clamp_capture_height_bounds() {
        assert_eq!(clamp_capture_height(100.0), 260.0);
        assert_eq!(clamp_capture_height(330.0), 330.0);
        assert_eq!(clamp_capture_height(900.0), 460.0);
        assert_eq!(clamp_capture_height(f64::NAN), 260.0);
    }

    // 语音便签：只解析系统听写的三种结果，未知输出一律按不可用处理
    #[test]
    fn dictation_outcome_is_explicit() {
        assert_eq!(parse_dictation_outcome("started\n"), "started");
        assert_eq!(parse_dictation_outcome("stopped"), "stopped");
        assert_eq!(parse_dictation_outcome("notfound"), "notfound");
        assert_eq!(parse_dictation_outcome(""), "notfound");
    }

    // 菜单栏回顾状态：只有安静的小标记（✓ / 空）与状态文字，不是红点、不带数字
    #[test]
    fn review_status_is_quiet_mark() {
        assert_eq!(review_status_text(true), "今日已回顾");
        assert_eq!(review_status_text(false), "今日尚未回顾");
        assert_eq!(review_status_title(true), Some("✓"));
        assert_eq!(review_status_title(false), None);
        assert_eq!(review_status_tooltip(true), "note · 今日已回顾");
        assert_eq!(review_status_tooltip(false), "note · 今日尚未回顾");
    }
}
