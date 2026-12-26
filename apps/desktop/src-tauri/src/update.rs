//! 应用内更新（桌面端，Tauri updater）：检查 → 下载并校验签名 → 安装更新（macOS 替换 .app / Windows 静默运行 NSIS 更新包）→ 重启生效。
//! 前端只通过命令交互；更新包真实性由 minisign 公钥校验（`tauri.conf.json > plugins.updater.pubkey`）。
//! 更新源是 GitHub Releases 的 `latest.json`（字段 `version` / `notes` / `pub_date` /
//! `platforms.darwin-<arch>.{signature,url}`）。
//!
//! 会话状态（`UpdateState`）只存在于本次运行内：
//! - `pending`：最近一次检查发现的新版本，下载时直接复用，不再二次请求清单（避免版本漂移与「假就绪」）；
//! - `cancel`：正在进行的下载任务取消通道（同一时刻只允许一个下载/安装任务）。
//!
//! 事件 `note://update-progress` 载荷 `{ downloaded, total, stage }`：
//! `stage = "downloading"` 为下载进度，`stage = "installing"` 表示已下载并校验完成、开始替换应用。

use serde::Serialize;
use std::future::Future;
use std::io::ErrorKind as IoErrorKind;
use std::pin::pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

/// 进度事件名：前端用 `tauriListen` 订阅 `{ downloaded, total, stage }`（字节；total 未知时为 null）。
const PROGRESS_EVENT: &str = "note://update-progress";
/// 总大小未知时每累计这么多字节发一次进度事件，避免逐块刷屏。
const UNKNOWN_TOTAL_EMIT_STEP: u64 = 256 * 1024;
/// 检查清单的总超时：网络不通时不让界面一直转圈。
const CHECK_TIMEOUT: Duration = Duration::from_secs(15);
/// 建立连接的超时：网络不可达时尽快失败。
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
/// 单次读取停顿超时：下载途中连接静默卡住时转为可重试的失败，而不是无限等待。
const READ_TIMEOUT: Duration = Duration::from_secs(30);
const STAGE_DOWNLOADING: &str = "downloading";
const STAGE_INSTALLING: &str = "installing";

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub version: String,
    pub notes: Option<String>,
    /// 发布时间（Unix 秒，来自清单 `pub_date`；缺失为 null）
    pub published_at: Option<i64>,
}

#[derive(Clone, Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct UpdateProgress<'a> {
    downloaded: u64,
    total: Option<u64>,
    stage: &'a str,
}

/// 失败分类：前端按 code 展示对应的中文说明，不透出底层英文错误。
#[derive(Clone, Copy, Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UpdateErrorCode {
    Network,
    Unsupported,
    Signature,
    Permission,
    Disk,
    Busy,
    Install,
    Unknown,
}

#[derive(Clone, Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateFailure {
    pub code: UpdateErrorCode,
    /// 原始错误文本，仅用于排查（界面按 code 展示文案，不直接显示）
    pub detail: String,
}

impl UpdateFailure {
    fn of(code: UpdateErrorCode, detail: impl Into<String>) -> Self {
        Self { code, detail: detail.into() }
    }

    fn from_error(err: &UpdaterError) -> Self {
        Self { code: classify_error(err), detail: err.to_string() }
    }
}

/// 把 updater 的底层错误归为可展示的几类（纯函数，便于单测）。
fn classify_error(err: &UpdaterError) -> UpdateErrorCode {
    match err {
        UpdaterError::Reqwest(_) | UpdaterError::Network(_) | UpdaterError::ReleaseNotFound => {
            UpdateErrorCode::Network
        }
        UpdaterError::TargetNotFound(_)
        | UpdaterError::TargetsNotFound(_)
        | UpdaterError::UnsupportedArch
        | UpdaterError::UnsupportedOs => UpdateErrorCode::Unsupported,
        UpdaterError::Minisign(_)
        | UpdaterError::Base64(_)
        | UpdaterError::SignatureUtf8(_)
        | UpdaterError::SignedVersionMismatch { .. }
        | UpdaterError::MissingSignedVersion => UpdateErrorCode::Signature,
        UpdaterError::Io(io) => match io.kind() {
            IoErrorKind::PermissionDenied => UpdateErrorCode::Permission,
            IoErrorKind::StorageFull => UpdateErrorCode::Disk,
            _ => UpdateErrorCode::Install,
        },
        UpdaterError::TempDirNotOnSameMountPoint | UpdaterError::TempDirNotFound => {
            UpdateErrorCode::Disk
        }
        UpdaterError::PreviousAppNotRestored(_)
        | UpdaterError::BinaryNotFoundInArchive
        | UpdaterError::InvalidUpdaterFormat => UpdateErrorCode::Install,
        _ => UpdateErrorCode::Unknown,
    }
}

/// 下载/安装的结果：前端据此区分「已安装可重启」「清单已更新无需安装」「用户取消」。
#[derive(Clone, Serialize, Debug, PartialEq, Eq)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum DownloadOutcome {
    Installed { version: String },
    UpToDate,
    Cancelled,
}

#[derive(Default)]
struct Session {
    pending: Option<Update>,
    cancel: Option<tauri::async_runtime::Sender<()>>,
}

/// 应用内更新的会话状态：已发现的新版本缓存 + 下载互斥/取消句柄。
#[derive(Default)]
pub struct UpdateState {
    session: Mutex<Session>,
}

impl UpdateState {
    fn lock(&self) -> std::sync::MutexGuard<'_, Session> {
        self.session.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// 记录最近一次检查结果；下载进行中不覆盖已开始任务的版本缓存。
    fn store_pending(&self, update: Option<Update>) {
        let mut session = self.lock();
        if session.cancel.is_none() {
            session.pending = update;
        }
    }

    /// 占用下载槽位并返回取消信号接收端；已有任务在跑时返回 Busy。
    fn begin_download(&self) -> Result<tauri::async_runtime::Receiver<()>, UpdateFailure> {
        let mut session = self.lock();
        if session.cancel.is_some() {
            return Err(UpdateFailure::of(UpdateErrorCode::Busy, "update already in progress"));
        }
        let (tx, rx) = tauri::async_runtime::channel::<()>(1);
        session.cancel = Some(tx);
        Ok(rx)
    }

    fn end_download(&self) {
        self.lock().cancel = None;
    }

    /// 请求取消当前下载；没有进行中的任务时返回 false。
    fn request_cancel(&self) -> bool {
        let session = self.lock();
        match &session.cancel {
            Some(tx) => {
                let _ = tx.try_send(());
                true
            }
            None => false,
        }
    }
}

/// 带超时的 updater：`configure_client` 随 `Update` 一起带到下载阶段（连接/单次读取超时），
/// 检查阶段额外加总超时（`Update` 不继承 builder 的总超时，下载大包不会被 15s 截断）。
fn build_updater(app: &AppHandle) -> Result<tauri_plugin_updater::Updater, UpdateFailure> {
    app.updater_builder()
        .configure_client(|client| client.connect_timeout(CONNECT_TIMEOUT).read_timeout(READ_TIMEOUT))
        .timeout(CHECK_TIMEOUT)
        .build()
        .map_err(|err| UpdateFailure::from_error(&err))
}

/// 检查更新：有新版本返回信息并缓存，没有返回 null；网络/配置错误返回分类失败。
#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<UpdateInfo>, UpdateFailure> {
    let updater = build_updater(&app)?;
    let found = updater.check().await.map_err(|err| UpdateFailure::from_error(&err))?;
    let info = found.as_ref().map(|update| UpdateInfo {
        current_version: update.current_version.clone(),
        version: update.version.clone(),
        notes: update.body.clone(),
        published_at: update.date.map(|date| date.unix_timestamp()),
    });
    app.state::<UpdateState>().store_pending(found);
    Ok(info)
}

/// 下载并安装更新（macOS 原地替换 .app 包，重启后运行新版本）。
/// 进度经 `note://update-progress` 推送；复用 `update_check` 发现的版本，不再重新请求清单。
#[tauri::command]
pub async fn update_download(app: AppHandle) -> Result<DownloadOutcome, UpdateFailure> {
    let state = app.state::<UpdateState>();
    let cancel_rx = state.begin_download()?;
    let result = run_download(&app, &state, cancel_rx).await;
    state.end_download();
    // 取消保留缓存（可立即重试）；安装完成/远端已无新版本/失败都清掉缓存：
    // 失败后的重试会重新检查清单，拿到最新地址与签名，不会反复撞已失效的下载链接。
    if !matches!(result, Ok(DownloadOutcome::Cancelled)) {
        state.store_pending(None);
    }
    result
}

async fn run_download(
    app: &AppHandle,
    state: &UpdateState,
    cancel_rx: tauri::async_runtime::Receiver<()>,
) -> Result<DownloadOutcome, UpdateFailure> {
    let cached = state.lock().pending.clone();
    let update = match cached {
        Some(update) => update,
        None => {
            // 直接调用（未先检查）时补一次检查；远端已无新版本则明确返回 UpToDate，避免前端误报就绪
            let updater = build_updater(app)?;
            let found = updater.check().await.map_err(|err| UpdateFailure::from_error(&err))?;
            match found {
                Some(update) => update,
                None => return Ok(DownloadOutcome::UpToDate),
            }
        }
    };

    let emit_handle = app.clone();
    let downloaded = Arc::new(AtomicU64::new(0));
    let total_seen = Arc::new(AtomicU64::new(0));
    let counter = Arc::clone(&downloaded);
    let total_counter = Arc::clone(&total_seen);
    let mut last_percent: i64 = -1;
    let mut last_emit: u64 = 0;
    let on_chunk = move |chunk_len: usize, total: Option<u64>| {
        let now = counter.fetch_add(chunk_len as u64, Ordering::Relaxed) + chunk_len as u64;
        if let Some(value) = total {
            if value > 0 {
                total_counter.store(value, Ordering::Relaxed);
            }
        }
        if should_emit_progress(now, total, &mut last_percent, &mut last_emit) {
            let _ = emit_handle.emit(
                PROGRESS_EVENT,
                UpdateProgress { downloaded: now, total, stage: STAGE_DOWNLOADING },
            );
        }
    };

    let download = update.download(on_chunk, || {});
    let bytes = match race_cancel(download, cancel_rx).await {
        Some(Ok(bytes)) => bytes,
        Some(Err(err)) => return Err(UpdateFailure::from_error(&err)),
        None => return Ok(DownloadOutcome::Cancelled),
    };

    // 下载与签名校验已完成：通知前端进入「安装中」，再同步替换 .app（必要时会弹系统授权框）
    let seen_total = total_seen.load(Ordering::Relaxed);
    let _ = app.emit(
        PROGRESS_EVENT,
        UpdateProgress {
            downloaded: downloaded.load(Ordering::Relaxed),
            total: (seen_total > 0).then_some(seen_total),
            stage: STAGE_INSTALLING,
        },
    );
    let version = update.version.clone();
    update.install(bytes).map_err(|err| UpdateFailure::from_error(&err))?;
    Ok(DownloadOutcome::Installed { version })
}

/// 取消正在进行的下载（安装阶段不可取消）。返回当前是否有可取消的任务。
#[tauri::command]
pub fn update_cancel(state: tauri::State<'_, UpdateState>) -> bool {
    state.request_cancel()
}

/// 重启应用以运行已安装的新版本。同步命令跑在主线程，`app.restart()` 会跳过 `RunEvent::Exit`，
/// 所以先把窗口几何落盘，避免最后一次移动/缩放丢失。
#[tauri::command]
pub fn update_restart(app: AppHandle) {
    crate::window_state::flush(&app);
    app.restart();
}

/// 进度事件节流：总大小已知时每变化 1% 发一次；未知时首个分块立即发，之后每 256KB 发一次。
fn should_emit_progress(
    downloaded: u64,
    total: Option<u64>,
    last_percent: &mut i64,
    last_emit: &mut u64,
) -> bool {
    match total {
        Some(total) if total > 0 => {
            let percent = ((downloaded as u128 * 100) / total as u128).min(100) as i64;
            if percent != *last_percent {
                *last_percent = percent;
                *last_emit = downloaded;
                true
            } else {
                false
            }
        }
        _ => {
            if *last_emit == 0 || downloaded.saturating_sub(*last_emit) >= UNKNOWN_TOTAL_EMIT_STEP {
                *last_emit = downloaded;
                true
            } else {
                false
            }
        }
    }
}

/// 让下载 future 与取消信号赛跑：取消信号先到返回 `None`（下载 future 被丢弃，不安装任何东西）；
/// 否则返回下载结果。取消通道关闭（发送端被丢弃）不算取消，继续等待下载完成。
async fn race_cancel<F: Future>(
    future: F,
    mut cancel: tauri::async_runtime::Receiver<()>,
) -> Option<F::Output> {
    let mut future = pin!(future);
    let mut cancel = pin!(cancel.recv());
    let mut cancel_closed = false;
    std::future::poll_fn(|cx| {
        if !cancel_closed {
            match cancel.as_mut().poll(cx) {
                Poll::Ready(Some(())) => return Poll::Ready(None),
                Poll::Ready(None) => cancel_closed = true,
                Poll::Pending => {}
            }
        }
        if let Poll::Ready(output) = future.as_mut().poll(cx) {
            return Poll::Ready(Some(output));
        }
        Poll::Pending
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classify_maps_network_and_release_errors() {
        assert_eq!(classify_error(&UpdaterError::Network("timeout".into())), UpdateErrorCode::Network);
        assert_eq!(classify_error(&UpdaterError::ReleaseNotFound), UpdateErrorCode::Network);
    }

    #[test]
    fn classify_maps_platform_and_signature_errors() {
        assert_eq!(
            classify_error(&UpdaterError::TargetNotFound("darwin-aarch64".into())),
            UpdateErrorCode::Unsupported
        );
        assert_eq!(
            classify_error(&UpdaterError::TargetsNotFound(vec!["darwin-x86_64".into()])),
            UpdateErrorCode::Unsupported
        );
        assert_eq!(classify_error(&UpdaterError::MissingSignedVersion), UpdateErrorCode::Signature);
        assert_eq!(
            classify_error(&UpdaterError::SignedVersionMismatch {
                signed: "0.1.0".into(),
                announced: "0.2.0".into(),
            }),
            UpdateErrorCode::Signature
        );
    }

    #[test]
    fn classify_maps_io_errors_to_permission_disk_or_install() {
        let denied = std::io::Error::new(IoErrorKind::PermissionDenied, "denied");
        let full = std::io::Error::new(IoErrorKind::StorageFull, "full");
        let other = std::io::Error::other("broken");
        assert_eq!(classify_error(&UpdaterError::Io(denied)), UpdateErrorCode::Permission);
        assert_eq!(classify_error(&UpdaterError::Io(full)), UpdateErrorCode::Disk);
        assert_eq!(classify_error(&UpdaterError::Io(other)), UpdateErrorCode::Install);
        assert_eq!(classify_error(&UpdaterError::TempDirNotOnSameMountPoint), UpdateErrorCode::Disk);
        assert_eq!(classify_error(&UpdaterError::InsecureTransportProtocol), UpdateErrorCode::Unknown);
    }

    #[test]
    fn progress_throttle_emits_once_per_percent_when_total_known() {
        let mut last_percent = -1;
        let mut last_emit = 0;
        assert!(should_emit_progress(10, Some(1000), &mut last_percent, &mut last_emit));
        assert!(!should_emit_progress(15, Some(1000), &mut last_percent, &mut last_emit));
        assert!(should_emit_progress(20, Some(1000), &mut last_percent, &mut last_emit));
        assert!(!should_emit_progress(29, Some(1000), &mut last_percent, &mut last_emit));
        assert!(should_emit_progress(30, Some(1000), &mut last_percent, &mut last_emit));
    }

    #[test]
    fn progress_throttle_emits_first_chunk_and_every_step_when_total_unknown() {
        let mut last_percent = -1;
        let mut last_emit = 0;
        assert!(should_emit_progress(1024, None, &mut last_percent, &mut last_emit));
        assert!(!should_emit_progress(UNKNOWN_TOTAL_EMIT_STEP, None, &mut last_percent, &mut last_emit));
        assert!(should_emit_progress(1024 + UNKNOWN_TOTAL_EMIT_STEP, None, &mut last_percent, &mut last_emit));
        assert!(!should_emit_progress(
            1024 + UNKNOWN_TOTAL_EMIT_STEP + 10,
            None,
            &mut last_percent,
            &mut last_emit
        ));
    }

    #[test]
    fn download_slot_is_exclusive_and_releases_after_end() {
        let state = UpdateState::default();
        let _rx = state.begin_download().expect("首个下载任务应拿到槽位");
        let busy = state.begin_download().expect_err("第二个下载任务应被拒绝");
        assert_eq!(busy.code, UpdateErrorCode::Busy);
        assert!(state.request_cancel());
        state.end_download();
        assert!(state.begin_download().is_ok(), "结束后可再次下载");
        assert!(!UpdateState::default().request_cancel(), "没有任务时取消返回 false");
    }

    #[test]
    fn race_cancel_yields_none_when_cancel_sent_first() {
        let (tx, rx) = tauri::async_runtime::block_on(async { tauri::async_runtime::channel::<()>(1) });
        tx.try_send(()).expect("通道容量 1 应能写入取消信号");
        let result = tauri::async_runtime::block_on(race_cancel(std::future::pending::<u8>(), rx));
        assert!(result.is_none(), "收到取消信号时返回 None");
    }

    #[test]
    fn race_cancel_returns_future_output_when_not_cancelled() {
        let (tx, rx) = tauri::async_runtime::block_on(async { tauri::async_runtime::channel::<()>(1) });
        let out = tauri::async_runtime::block_on(race_cancel(std::future::ready(7u8), rx));
        assert_eq!(out, Some(7));
        let (closed_tx, closed_rx) = tauri::async_runtime::block_on(async { tauri::async_runtime::channel::<()>(1) });
        drop(closed_tx);
        let closed_out = tauri::async_runtime::block_on(race_cancel(std::future::ready(9u8), closed_rx));
        assert_eq!(closed_out, Some(9), "取消通道关闭不算取消");
        drop(tx);
    }

    #[test]
    fn outcome_and_failure_serialize_with_camel_case_tags() {
        let installed = serde_json::to_value(DownloadOutcome::Installed { version: "0.2.0".into() }).unwrap();
        assert_eq!(installed["status"], "installed");
        assert_eq!(installed["version"], "0.2.0");
        assert_eq!(serde_json::to_value(DownloadOutcome::UpToDate).unwrap()["status"], "upToDate");
        assert_eq!(serde_json::to_value(DownloadOutcome::Cancelled).unwrap()["status"], "cancelled");
        let failure = UpdateFailure::of(UpdateErrorCode::Signature, "bad signature");
        let json = serde_json::to_value(failure).unwrap();
        assert_eq!(json["code"], "signature");
        assert_eq!(json["detail"], "bad signature");
    }
}