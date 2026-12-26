//! 平台系统集成：剪贴板读取、访达显示、系统通知与 macOS 系统听写（仅 macOS；其他平台明确失败由前端回退）。

use std::path::Path;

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

    // 语音便签：只解析系统听写的三种结果，未知输出一律按不可用处理
    #[test]
    fn dictation_outcome_is_explicit() {
        assert_eq!(parse_dictation_outcome("started\n"), "started");
        assert_eq!(parse_dictation_outcome("stopped"), "stopped");
        assert_eq!(parse_dictation_outcome("notfound"), "notfound");
        assert_eq!(parse_dictation_outcome(""), "notfound");
    }
}