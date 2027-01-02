//! 系统托盘与「今日是否已回顾」状态（M7-05 / ADR-0010）：托盘菜单、状态文字与安静小标记。
//! macOS 用单色模板图标 + 菜单栏标题小标记 + 左键呼出快捷记录；Windows 用彩色应用图标 + 左键打开主窗口（右键菜单）。
//! 菜单只保留与左键互补的那一项入口（M200-01），原生菜单栏不再重复「打开主窗口 / 快捷记录」。

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

use super::{show_main, toggle_capture};

const TRAY_ID: &str = "note-tray";
const TRAY_REVIEW_STATUS_ID: &str = "review-status";
/// 无回顾小标记 / 已回顾（菜单栏标题只显示安静的 ✓，不换图标、不加红点）
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
const REVIEW_TITLE_DONE: &str = "✓";

/// 纯函数：托盘菜单里的「今日是否已回顾」状态文字（禁用菜单项，只读展示）
pub fn review_status_text(reviewed: bool) -> &'static str {
    if reviewed {
        "今日已回顾"
    } else {
        "今日尚未回顾"
    }
}

/// 纯函数：菜单栏标题小标记——已回顾显示 ✓，未回顾为空（安静，不制造提醒压力）
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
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

/// 纯函数：托盘菜单除状态与退出外的互补入口——macOS 左键已呼出快捷记录，菜单补「打开主窗口」；
/// 其他平台左键打开主窗口，菜单补「快捷记录」。
pub fn tray_secondary_item(macos: bool) -> (&'static str, &'static str) {
    if macos {
        ("open-main", "打开主窗口")
    } else {
        ("open-capture", "快捷记录")
    }
}

/// 托盘菜单：顶部是只读的「今日是否已回顾」状态项，其后是互补入口与退出
fn build_tray_menu<R: tauri::Runtime, M: Manager<R>>(manager: &M, reviewed: bool) -> tauri::Result<Menu<R>> {
    let review_status = MenuItem::with_id(manager, TRAY_REVIEW_STATUS_ID, review_status_text(reviewed), false, None::<&str>)?;
    let (secondary_id, secondary_label) = tray_secondary_item(cfg!(target_os = "macos"));
    let secondary = MenuItem::with_id(manager, secondary_id, secondary_label, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(manager)?;
    let quit = MenuItem::with_id(manager, "quit", "退出 Note", true, None::<&str>)?;
    Menu::with_items(manager, &[&review_status, &separator, &secondary, &quit])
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
                #[cfg(target_os = "macos")]
                toggle_capture(tray.app_handle());
                // Windows 任务栏习惯：左键打开主窗口，右键/菜单键出托盘菜单；快捷记录走托盘菜单或全局快捷键
                #[cfg(not(target_os = "macos"))]
                show_main(tray.app_handle());
            }
        });
    // macOS 菜单栏用单色模板图标（22pt @2x，随浅/深色菜单栏自动反色）；Windows 用彩色应用图标，深色任务栏才看得清
    #[cfg(target_os = "macos")]
    {
        match Image::from_bytes(include_bytes!("../../icons/tray-template.png")) {
            Ok(icon) => builder = builder.icon_templated(icon),
            Err(_) => {
                if let Some(icon) = app.default_window_icon() {
                    builder = builder.icon(icon.clone());
                }
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        match Image::from_bytes(include_bytes!("../../icons/32x32.png")) {
            Ok(icon) => builder = builder.icon(icon),
            Err(_) => {
                if let Some(icon) = app.default_window_icon() {
                    builder = builder.icon(icon.clone());
                }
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
    // 菜单栏标题只在 macOS 生效；Windows 托盘不支持 set_title，调用会报错，状态仍通过菜单项与悬停提示呈现
    #[cfg(target_os = "macos")]
    tray.set_title(review_status_title(reviewed)).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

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

    // 托盘菜单只保留与左键互补的一项入口（M200-01）
    #[test]
    fn tray_menu_keeps_only_complementary_entry() {
        assert_eq!(tray_secondary_item(true), ("open-main", "打开主窗口"));
        assert_eq!(tray_secondary_item(false), ("open-capture", "快捷记录"));
    }
}
