//! 平台系统集成：剪贴板读取、资源管理器/访达显示、系统通知与 macOS 系统听写。
//! Windows 上没有原生等价物的能力（系统通知、听写）明确失败或由前端按平台回退，不暴露坏入口。

#[cfg(any(target_os = "macos", windows))]
use std::path::Path;

/// 纯函数：归一化剪贴板文本——去首尾空白、空串返回 None、最多保留 5000 字符。
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
pub fn normalize_clipboard_text(text: &str) -> Option<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return None;
    }
    Some(trimmed.chars().take(5000).collect())
}

/// 读取剪贴板纯文本：macOS 用自带 pbpaste，Windows 用自带 Windows PowerShell `Get-Clipboard`（不引入新依赖）；
/// 空或失败返回 None，不阻塞调用方的小窗显示（失败时安静跳过预填）。
#[cfg(target_os = "macos")]
#[tauri::command]
pub fn read_clipboard_text() -> Option<String> {
    let out = std::process::Command::new("pbpaste").output().ok()?;
    if !out.status.success() {
        return None;
    }
    normalize_clipboard_text(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(windows)]
#[tauri::command]
pub fn read_clipboard_text() -> Option<String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let script = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-Clipboard -Raw";
    let out = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    normalize_clipboard_text(&String::from_utf8_lossy(&out.stdout))
}

#[cfg(not(any(target_os = "macos", windows)))]
#[tauri::command]
pub fn read_clipboard_text() -> Option<String> {
    None
}

/// 在系统文件管理器中显示导出的文件（只接受存在的绝对路径）。
/// macOS 用 `open -R` 在访达中选中；Windows 用 `explorer /select,` 在资源管理器中选中（explorer 成功时退出码也可能非 0，
/// 因此只检查能否启动进程）。命令名沿用 `reveal_in_finder` 以保持前端调用兼容，界面文案按平台切换。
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

#[cfg(windows)]
#[tauri::command]
pub fn reveal_in_finder(path: String) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let target = Path::new(&path);
    if !target.is_absolute() || !target.exists() {
        return Err("文件不存在".to_string());
    }
    let mut cmd = std::process::Command::new("explorer.exe");
    // 用 raw_arg 保留 `/select,"<路径>"` 的引号，路径含空格/中文才能被资源管理器正确解析。
    cmd.raw_arg(format!("/select,\"{}\"", target.display()));
    cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(not(any(target_os = "macos", windows)))]
#[tauri::command]
pub fn reveal_in_finder(_path: String) -> Result<(), String> {
    Err("当前平台不支持在文件管理器中显示".to_string())
}

/// 系统通知：macOS 用自带 osascript（参数走 argv，不拼接脚本）；Windows 前端直接走应用内轻提示，不调用本命令。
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
/// Windows 端不提供入口（前端 `dictationAvailable()` 在非 macOS 返回 false），这里只保留明确失败桩。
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
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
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

    // 剪贴板归一化：空白视为无内容，去首尾空白，最多保留 5000 字符（中英文都按字符计）
    #[test]
    fn clipboard_text_is_normalized_and_bounded() {
        assert_eq!(normalize_clipboard_text("  \n\t "), None);
        assert_eq!(normalize_clipboard_text("  hello  \n"), Some("hello".to_string()));
        let long = "记".repeat(5005);
        let normalized = normalize_clipboard_text(&long).unwrap();
        assert_eq!(normalized.chars().count(), 5000);
        assert!(normalized.chars().all(|c| c == '记'));
    }
}