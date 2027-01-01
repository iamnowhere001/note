//! 移动壳系统命令骨架：导出落盘（C0 走 Tauri 解析的下载/主目录，C1 改 MediaStore）、
//! 分享 intent 暂存（C3 接 Kotlin `ACTION_SEND`）、系统栏（C2 接 insets）。

use std::path::{Path, PathBuf};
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

/// 去掉路径分隔符等目录成分，只保留安全文件名；重名时追加 -1/-2 后缀避免覆盖旧备份。
pub fn backup_target_path(dir: &Path, filename: &str) -> PathBuf {
    let base = Path::new(filename)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty())
        .unwrap_or("note-backup.zip");
    let mut target = dir.join(base);
    if !target.exists() {
        return target;
    }
    let stem = Path::new(base)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("note-backup");
    let ext = Path::new(base).extension().and_then(|s| s.to_str()).unwrap_or("zip");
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
pub fn write_backup(target: &Path, bytes: &[u8]) -> Result<String, String> {
    std::fs::write(target, bytes).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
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
