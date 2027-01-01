//! 移动壳系统命令：导出备份落 MediaStore `Downloads/note`（Android 10+ 免存储权限，Kotlin 插件写）、
//! 分享 intent 暂存（C3 接 Kotlin `ACTION_SEND`）、系统栏（C2 接 insets）。

use std::path::Path;
#[cfg(any(test, not(target_os = "android")))]
use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;

/// 待处理分享文本：Kotlin 在 onCreate / onNewIntent 写入（C3 接线），前端启动后取走。
#[derive(Default)]
pub struct ShareState(pub Mutex<Option<String>>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub platform: &'static str,
}

/// 去掉路径分隔符、控制字符等，只保留安全文件名（Android MediaStore 与桌面落盘共用）。
pub fn safe_backup_file_name(filename: &str) -> String {
    let base = Path::new(filename)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty())
        .unwrap_or("note-backup.zip");
    let cleaned: String = base.chars().filter(|c| *c >= ' ' && *c != '/' && *c != '\\').collect();
    if cleaned.is_empty() {
        "note-backup.zip".to_string()
    } else {
        cleaned
    }
}

/// 去掉路径分隔符等目录成分，只保留安全文件名；重名时追加 -1/-2 后缀避免覆盖旧备份。
#[cfg(any(test, not(target_os = "android")))]
pub fn backup_target_path(dir: &Path, filename: &str) -> PathBuf {
    let base = safe_backup_file_name(filename);
    let mut target = dir.join(&base);
    if !target.exists() {
        return target;
    }
    let stem = Path::new(&base)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("note-backup");
    let ext = Path::new(&base).extension().and_then(|s| s.to_str()).unwrap_or("zip");
    let mut n = 1;
    loop {
        target = dir.join(format!("{stem}-{n}.{ext}"));
        if !target.exists() {
            return target;
        }
        n += 1;
    }
}

/// 备份目录：优先系统 Downloads，其次用户主目录，最后应用数据目录下的 exports（移动端兜底）。
#[cfg(any(test, not(target_os = "android")))]
pub fn resolve_backup_dir(
    download_dir: Option<PathBuf>,
    home_dir: Option<PathBuf>,
    app_data_dir: Option<PathBuf>,
) -> Result<PathBuf, String> {
    for dir in [download_dir, home_dir].into_iter().flatten() {
        if dir.is_dir() {
            return Ok(dir);
        }
    }
    if let Some(dir) = app_data_dir {
        let exports = dir.join("exports");
        std::fs::create_dir_all(&exports).map_err(|e| e.to_string())?;
        return Ok(exports);
    }
    Err("找不到可写的导出目录".to_string())
}

/// 导出备份落盘：重名自动加 -1/-2 后缀，返回展示用路径。
#[cfg(any(test, not(target_os = "android")))]
pub fn write_backup(target: &Path, bytes: &[u8]) -> Result<String, String> {
    std::fs::write(target, bytes).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[cfg(any(test, target_os = "android"))]
const BASE64_TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/// 标准 Base64（带 = 填充）：给 Android 插件传字节时用字符串，避免 JSON 整数数组把体积放大到约 3 倍。
#[cfg(any(test, target_os = "android"))]
pub fn base64_encode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(BASE64_TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(BASE64_TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(BASE64_TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(BASE64_TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

/// Android 侧移动存储插件的句柄（`MainActivity.kt` 的 `NoteStoragePlugin` 写 MediaStore）。
#[cfg(target_os = "android")]
pub struct StoragePlugin<R: tauri::Runtime>(pub tauri::plugin::PluginHandle<R>);

#[cfg(target_os = "android")]
impl<R: tauri::Runtime> Clone for StoragePlugin<R> {
    fn clone(&self) -> Self {
        Self(self.0.clone())
    }
}

/// Android 导出兜底与主路径：调 Kotlin 插件写 `MediaStore.Downloads/note`，返回展示用相对路径。
#[cfg(target_os = "android")]
pub fn save_backup_via_mediastore<R: tauri::Runtime>(
    storage: &StoragePlugin<R>,
    filename: &str,
    bytes: &[u8],
) -> Result<String, String> {
    #[derive(Serialize)]
    struct Payload<'a> {
        filename: &'a str,
        base64: String,
    }
    #[derive(serde::Deserialize)]
    struct Saved {
        path: String,
    }
    let payload = Payload {
        filename: &safe_backup_file_name(filename),
        base64: base64_encode(bytes),
    };
    storage
        .0
        .run_mobile_plugin::<Saved>("saveBackup", payload)
        .map(|saved| saved.path)
        .map_err(|e| e.to_string())
}

/// 调 Android 移动插件（系统栏亮暗 / 触感）：命令面与 MediaStore 共用同一个 Kotlin 插件。
#[cfg(target_os = "android")]
pub fn call_system_plugin<R: tauri::Runtime>(
    storage: &StoragePlugin<R>,
    command: &str,
    payload: serde_json::Value,
) -> Result<(), String> {
    storage
        .0
        .run_mobile_plugin::<serde_json::Value>(command, payload)
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// 分享 intent 暂存：写入（Kotlin 侧以后调用同一契约，C0 先提供命令面）。
pub fn store_share_text(share: &ShareState, text: Option<String>) -> Result<(), String> {
    let mut guard = share.0.lock().map_err(|e| e.to_string())?;
    *guard = text;
    Ok(())
}

/// 前端启动后取走待处理分享文本（取一次即清空）。
pub fn take_share_text(share: &ShareState) -> Result<Option<String>, String> {
    let mut guard = share.0.lock().map_err(|e| e.to_string())?;
    Ok(guard.take())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unique_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("note-mobile-backup-test-{}-{tag}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    // 导出重名不覆盖：第二次自动加 -1，第三次加 -2；目录成分被剥掉只留文件名
    #[test]
    fn backup_target_path_avoids_overwrite() {
        let dir = unique_dir("names");
        let first = backup_target_path(&dir, "../note-backup.zip");
        assert_eq!(first, dir.join("note-backup.zip"));
        std::fs::write(&first, b"a").unwrap();
        let second = backup_target_path(&dir, "note-backup.zip");
        assert_eq!(second, dir.join("note-backup-1.zip"));
        std::fs::write(&second, b"b").unwrap();
        assert_eq!(backup_target_path(&dir, "note-backup.zip"), dir.join("note-backup-2.zip"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    // 备份目录：存在 Downloads 用 Downloads；否则主目录；否则应用数据目录下 exports（自动创建）
    #[test]
    fn backup_dir_prefers_downloads_then_home_then_app_data() {
        let root = unique_dir("dirs");
        let downloads = root.join("Downloads");
        let home = root.join("home");
        let app_data = root.join("app-data");
        std::fs::create_dir_all(&downloads).unwrap();
        std::fs::create_dir_all(&home).unwrap();
        assert_eq!(
            resolve_backup_dir(Some(downloads.clone()), Some(home.clone()), Some(app_data.clone())).unwrap(),
            downloads
        );
        assert_eq!(
            resolve_backup_dir(Some(root.join("missing")), Some(home.clone()), Some(app_data.clone())).unwrap(),
            home
        );
        let exports = resolve_backup_dir(Some(root.join("missing")), None, Some(app_data)).unwrap();
        assert_eq!(exports, root.join("app-data").join("exports"));
        assert!(exports.is_dir());
        assert!(resolve_backup_dir(None, None, None).is_err());
        let _ = std::fs::remove_dir_all(&root);
    }

    // 导出文件名净化：只留文件名、去控制字符，空名回退默认名
    #[test]
    fn safe_file_name_strips_paths_and_controls() {
        assert_eq!(safe_backup_file_name("../../etc/passwd"), "passwd");
        assert_eq!(safe_backup_file_name("note-backup.zip"), "note-backup.zip");
        assert_eq!(safe_backup_file_name("a\u{0001}b.zip"), "ab.zip");
        assert_eq!(safe_backup_file_name("..."), "...");
        assert_eq!(safe_backup_file_name(""), "note-backup.zip");
    }

    // Base64 标准向量与填充：空串、1/2/3 字节与二进制 0xFF
    #[test]
    fn base64_matches_standard_vectors() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"foobar"), "Zm9vYmFy");
        assert_eq!(base64_encode(&[0xff, 0xfe, 0x00, 0x01]), "//4AAQ==");
        assert_eq!(base64_encode("笔记".as_bytes()), "56yU6K6w");
    }

    // 分享文本取一次即清空；重复写入覆盖旧值
    #[test]
    fn share_text_is_taken_once() {
        let share = ShareState::default();
        assert_eq!(take_share_text(&share).unwrap(), None);
        store_share_text(&share, Some("第一条".to_string())).unwrap();
        assert_eq!(take_share_text(&share).unwrap().as_deref(), Some("第一条"));
        assert_eq!(take_share_text(&share).unwrap(), None);
        store_share_text(&share, Some("旧".to_string())).unwrap();
        store_share_text(&share, Some("新".to_string())).unwrap();
        assert_eq!(take_share_text(&share).unwrap().as_deref(), Some("新"));
    }
}
