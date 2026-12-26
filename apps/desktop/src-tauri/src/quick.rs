//! 桌面快捷记录（ADR-0010）：菜单栏托盘、无边框小窗、跨窗口队列与 note:// 深链、系统通知。
//! 小窗本身不持有本地库：提交文本进入 Rust 队列，由主窗口的 `useCaptureInbox` 排空并写入本地库。
//! 子模块：`tray`（菜单栏与回顾状态）、`deeplink`（note:// 深链）、`system`（剪贴板/通知/听写/访达）。

pub mod deeplink;
pub mod system;
pub mod tray;

pub use deeplink::register_deep_link;
pub use tray::build_tray;

use std::str::FromStr;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

const CAPTURE_LABEL: &str = "capture";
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
        self.current.lock().ok().and_then(|c| *c).as_ref() == Some(shortcut)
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
        .register(shortcut)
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
    let prev = *state.current.lock().map_err(|_| "快捷键状态不可用".to_string())?;
    if prev.as_ref() == Some(&next) {
        return Ok(());
    }
    let gs = app.global_shortcut();
    if let Some(old) = &prev {
        let _ = gs.unregister(*old);
    }
    match gs.register(next) {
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

pub fn show_main(app: &AppHandle) {
    // 先收起悬浮小窗，避免应用被激活时系统把「上次活跃窗口」——小窗——重新带到最前抢走焦点
    if let Some(capture) = app.get_webview_window(CAPTURE_LABEL) {
        let _ = capture.hide();
    }
    // ⌘H 隐藏应用后，show() 才会取消应用级隐藏，否则窗口 show 了也仍在后台（仅 macOS 有应用级隐藏）
    #[cfg(target_os = "macos")]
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
}