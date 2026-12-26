//! 原生菜单栏（中文）：macOS 为 Note / 编辑 / 显示 / 窗口；Windows 为 文件 / 编辑 / 视图 / 窗口。
//! 编辑菜单必须保留，否则 WKWebView / WebView2 输入框里的撤销、剪切、复制、粘贴、全选快捷键不会生效；
//! 自定义项通过 `MENU_MAIN` / `MENU_CAPTURE` 交给 `lib.rs` 的 `on_menu_event` 处理。
//! Windows 不渲染 macOS 专属预定义项（关于 / 服务 / 隐藏 / 全部显示），窗口菜单用「最大化」而不是「缩放」。

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Runtime};

pub const MENU_MAIN: &str = "menu-main";
pub const MENU_CAPTURE: &str = "menu-capture";

#[cfg(target_os = "macos")]
pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    use tauri::menu::AboutMetadata;

    let pkg = app.package_info();
    let about = AboutMetadata {
        name: Some(pkg.name.clone()),
        version: Some(pkg.version.to_string()),
        short_version: Some(pkg.version.to_string()),
        ..Default::default()
    };

    let app_menu = Submenu::with_items(
        app,
        "Note",
        true,
        &[
            &PredefinedMenuItem::about(app, Some("关于 Note"), Some(about))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::services(app, Some("服务"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, Some("隐藏 Note"))?,
            &PredefinedMenuItem::hide_others(app, Some("隐藏其他"))?,
            &PredefinedMenuItem::show_all(app, Some("全部显示"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some("退出 Note"))?,
        ],
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "编辑",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("撤销"))?,
            &PredefinedMenuItem::redo(app, Some("重做"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, Some("剪切"))?,
            &PredefinedMenuItem::copy(app, Some("复制"))?,
            &PredefinedMenuItem::paste(app, Some("粘贴"))?,
            &PredefinedMenuItem::select_all(app, Some("全选"))?,
        ],
    )?;

    // 不设快捷键：⌘⇧Space 由全局快捷键接管，避免应用聚焦时菜单加速键与全局键双触发
    let open_main = MenuItem::with_id(app, MENU_MAIN, "打开主窗口", true, None::<&str>)?;
    let open_capture = MenuItem::with_id(app, MENU_CAPTURE, "快捷记录", true, None::<&str>)?;
    let view_menu = Submenu::with_items(
        app,
        "显示",
        true,
        &[
            &open_main,
            &open_capture,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::fullscreen(app, Some("进入全屏"))?,
        ],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "窗口",
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some("最小化"))?,
            &PredefinedMenuItem::maximize(app, Some("缩放"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, Some("关闭窗口"))?,
        ],
    )?;

    Menu::with_items(app, &[&app_menu, &edit_menu, &view_menu, &window_menu])
}

#[cfg(not(target_os = "macos"))]
pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    // 文件：主窗口 / 快捷记录 / 退出；不设关于（Windows 预定义关于项不可用，关于与版本在设置页查看）
    let open_main = MenuItem::with_id(app, MENU_MAIN, "打开主窗口", true, None::<&str>)?;
    let open_capture = MenuItem::with_id(app, MENU_CAPTURE, "快捷记录", true, None::<&str>)?;
    let file_menu = Submenu::with_items(
        app,
        "文件",
        true,
        &[
            &open_main,
            &open_capture,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some("退出 Note"))?,
        ],
    )?;

    let edit_menu = Submenu::with_items(
        app,
        "编辑",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("撤销"))?,
            &PredefinedMenuItem::redo(app, Some("重做"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, Some("剪切"))?,
            &PredefinedMenuItem::copy(app, Some("复制"))?,
            &PredefinedMenuItem::paste(app, Some("粘贴"))?,
            &PredefinedMenuItem::select_all(app, Some("全选"))?,
        ],
    )?;

    let view_menu = Submenu::with_items(
        app,
        "视图",
        true,
        &[&PredefinedMenuItem::fullscreen(app, Some("全屏"))?],
    )?;

    let window_menu = Submenu::with_items(
        app,
        "窗口",
        true,
        &[
            &PredefinedMenuItem::minimize(app, Some("最小化"))?,
            &PredefinedMenuItem::maximize(app, Some("最大化"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, Some("关闭窗口"))?,
        ],
    )?;

    Menu::with_items(app, &[&file_menu, &edit_menu, &view_menu, &window_menu])
}