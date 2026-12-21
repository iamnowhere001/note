//! 主窗口位置与尺寸记忆：拖动/缩放后防抖写入 `app_data_dir/window-state.json`，下次启动恢复到可见显示器内。
//! 最大化 / 全屏 / 最小化时的几何不覆盖记录；多屏拔掉后按剩余显示器夹紧。

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

const MAIN_LABEL: &str = "main";
const STATE_FILE: &str = "window-state.json";
const SAVE_DEBOUNCE_MS: u64 = 500;
/// 默认窗口最小尺寸（与 tauri.conf.json 的 minWidth/minHeight 保持一致）
const MIN_W: u32 = 720;
const MIN_H: u32 = 520;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MonitorRect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

pub struct WindowState {
    path: PathBuf,
    latest: Mutex<Option<Rect>>,
    scheduled: AtomicBool,
}

impl WindowState {
    pub fn new(path: PathBuf) -> Self {
        Self { path, latest: Mutex::new(None), scheduled: AtomicBool::new(false) }
    }
}

fn file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|dir| dir.join(STATE_FILE))
}

/// 启动时调用：读取上次保存的窗口矩形，夹紧到当前可见显示器后应用；无记录或读取失败时保持配置默认值。
pub fn restore(app: &AppHandle) {
    let Some(path) = file_path(app) else { return };
    let Some(saved) = read_rect(&path) else { return };
    let Some(window) = app.get_webview_window(MAIN_LABEL) else { return };
    let monitors = visible_monitors(app, &window);
    let Some(fitted) = fit_to_monitors(saved, &monitors) else { return };
    let _ = window.set_size(PhysicalSize::new(fitted.width, fitted.height));
    let _ = window.set_position(PhysicalPosition::new(fitted.x, fitted.y));
}

/// 显示器工作区（物理像素）。setup 阶段 `available_monitors` 可能为空，退回当前窗口所在屏与主屏。
fn visible_monitors(app: &AppHandle, window: &WebviewWindow) -> Vec<MonitorRect> {
    let mut out: Vec<MonitorRect> = Vec::new();
    if let Ok(list) = window.available_monitors() {
        for m in list.iter() {
            push_unique(&mut out, monitor_rect(m));
        }
    }
    if out.is_empty() {
        if let Ok(Some(m)) = window.current_monitor() {
            push_unique(&mut out, monitor_rect(&m));
        }
        if let Ok(Some(m)) = app.primary_monitor() {
            push_unique(&mut out, monitor_rect(&m));
        }
    }
    out
}

fn monitor_rect(m: &tauri::Monitor) -> MonitorRect {
    let area = m.work_area();
    MonitorRect { x: area.position.x, y: area.position.y, width: area.size.width, height: area.size.height }
}

fn push_unique(out: &mut Vec<MonitorRect>, rect: MonitorRect) {
    if rect.width > 0 && rect.height > 0 && !out.contains(&rect) {
        out.push(rect);
    }
}

/// 读取主窗口当前几何；全屏/最大化/已销毁时返回 None（不覆盖记录）。
fn capture_rect(app: &AppHandle) -> Option<Rect> {
    let window = app.get_webview_window(MAIN_LABEL)?;
    if window.is_fullscreen().unwrap_or(false) || window.is_maximized().unwrap_or(false) {
        return None;
    }
    let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) else { return None };
    Some(Rect { x: pos.x, y: pos.y, width: size.width, height: size.height })
}

/// 窗口移动或缩放后调用：主线程只做一次原子标记，几何读取与落盘都挪到防抖线程（拖动/缩放时不卡主线程）。
pub fn record(app: &AppHandle) {
    let state = app.state::<WindowState>();
    if state.scheduled.swap(true, Ordering::SeqCst) {
        return;
    }
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(SAVE_DEBOUNCE_MS));
        let state = handle.state::<WindowState>();
        state.scheduled.store(false, Ordering::SeqCst);
        if let Some(rect) = capture_rect(&handle) {
            if let Ok(mut latest) = state.latest.lock() {
                *latest = Some(rect);
            }
            write_rect(&state.path, &rect);
        }
    });
}

/// 立即写入最新矩形（隐藏窗口 / 退出前调用，避免丢掉最后一次调整）。
pub fn flush(app: &AppHandle) {
    let state = app.state::<WindowState>();
    state.scheduled.store(false, Ordering::SeqCst);
    let mut snapshot = state.latest.lock().ok().and_then(|guard| *guard);
    if let Some(rect) = capture_rect(app) {
        snapshot = Some(rect);
        if let Ok(mut latest) = state.latest.lock() {
            *latest = Some(rect);
        }
    }
    if let Some(rect) = snapshot {
        if let Ok(mut latest) = state.latest.lock() {
            *latest = Some(rect);
        }
        write_rect(&state.path, &rect);
    }
}

fn read_rect(path: &PathBuf) -> Option<Rect> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str::<Rect>(&text).ok()
}

fn write_rect(path: &PathBuf, rect: &Rect) {
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Ok(text) = serde_json::to_string(rect) {
        let _ = fs::write(path, text);
    }
}

fn overlap(a: Rect, b: MonitorRect) -> u64 {
    let left = a.x.max(b.x) as i64;
    let top = a.y.max(b.y) as i64;
    let right = (a.x as i64 + a.width as i64).min(b.x as i64 + b.width as i64);
    let bottom = (a.y as i64 + a.height as i64).min(b.y as i64 + b.height as i64);
    if right <= left || bottom <= top {
        return 0;
    }
    ((right - left) as u64) * ((bottom - top) as u64)
}

/// 纯函数：把窗口矩形夹紧到显示器工作区；超大窗口收缩到工作区尺寸，过小窗口抬到最小尺寸。
pub fn clamp_to_monitor(rect: Rect, monitor: MonitorRect) -> Rect {
    let width = rect.width.clamp(MIN_W.min(monitor.width), monitor.width);
    let height = rect.height.clamp(MIN_H.min(monitor.height), monitor.height);
    let max_x = monitor.x + (monitor.width - width) as i32;
    let max_y = monitor.y + (monitor.height - height) as i32;
    Rect {
        x: rect.x.clamp(monitor.x, max_x.max(monitor.x)),
        y: rect.y.clamp(monitor.y, max_y.max(monitor.y)),
        width,
        height,
    }
}

/// 纯函数：优先保留与任意显示器重叠最多的一块并夹紧进去；完全不重叠（显示器已断开）时落到第一块显示器左上角。
pub fn fit_to_monitors(rect: Rect, monitors: &[MonitorRect]) -> Option<Rect> {
    // 手写 fold 保证并列（尤其全部重叠为 0）时取第一块；max_by_key 并列会取最后一块
    let mut best: Option<(u64, MonitorRect)> = None;
    for m in monitors {
        let area = overlap(rect, *m);
        if best.is_none_or(|(best_area, _)| area > best_area) {
            best = Some((area, *m));
        }
    }
    let (best_overlap, monitor) = best?;
    if best_overlap == 0 {
        return Some(clamp_to_monitor(Rect { x: monitor.x, y: monitor.y, ..rect }, monitor));
    }
    Some(clamp_to_monitor(rect, monitor))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn monitor(x: i32, y: i32, width: u32, height: u32) -> MonitorRect {
        MonitorRect { x, y, width, height }
    }

    #[test]
    fn 完整可见的窗口保持原位() {
        let m = monitor(0, 0, 1920, 1080);
        let rect = Rect { x: 100, y: 80, width: 1200, height: 800 };
        assert_eq!(fit_to_monitors(rect, &[m]), Some(rect));
    }

    #[test]
    fn 越出右下角的窗口被拉回工作区() {
        let m = monitor(0, 25, 1440, 875);
        let rect = Rect { x: 1000, y: 500, width: 900, height: 700 };
        assert_eq!(
            fit_to_monitors(rect, &[m]),
            Some(Rect { x: 540, y: 200, width: 900, height: 700 })
        );
    }

    #[test]
    fn 断开的副屏位置落到主屏且不越界() {
        let main = monitor(0, 0, 1440, 900);
        let rect = Rect { x: 2200, y: 120, width: 1100, height: 760 };
        let fitted = fit_to_monitors(rect, &[main]).unwrap();
        assert_eq!(fitted, Rect { x: 0, y: 0, width: 1100, height: 760 });
    }

    #[test]
    fn 多显示器且全部不重叠时落到第一块显示器() {
        let main = monitor(0, 0, 1440, 900);
        let side = monitor(1440, 0, 1920, 1080);
        let rect = Rect { x: 5000, y: 120, width: 1100, height: 760 };
        let fitted = fit_to_monitors(rect, &[main, side]).unwrap();
        assert_eq!(fitted, Rect { x: 0, y: 0, width: 1100, height: 760 });
    }

    #[test]
    fn 在副屏上时选择重叠最多的显示器() {
        let main = monitor(0, 0, 1440, 900);
        let side = monitor(1440, 0, 1920, 1080);
        let rect = Rect { x: 1500, y: 100, width: 1200, height: 800 };
        assert_eq!(fit_to_monitors(rect, &[main, side]), Some(rect));
    }

    #[test]
    fn 超大窗口收缩到工作区且过小窗口抬到最小尺寸() {
        let m = monitor(0, 25, 1280, 775);
        let huge = Rect { x: -200, y: -100, width: 4000, height: 3000 };
        assert_eq!(
            clamp_to_monitor(huge, m),
            Rect { x: 0, y: 25, width: 1280, height: 775 }
        );
        let tiny = Rect { x: 50, y: 60, width: 300, height: 200 };
        assert_eq!(
            clamp_to_monitor(tiny, m),
            Rect { x: 50, y: 60, width: MIN_W, height: MIN_H }
        );
    }

    #[test]
    fn 显示器列表为空时返回空() {
        assert_eq!(fit_to_monitors(Rect { x: 0, y: 0, width: 800, height: 600 }, &[]), None);
    }
}