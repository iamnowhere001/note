/**
 * 更新提示浮层的两种面板：进行中状态（可下载/下载中/安装中/可重启/失败重试）
 * 与升级后一次性的「已更新到 vX」确认面板。样式来自 updateIndicatorStyles.ts。
 */
import {
  COPY,
  updateAvailableTitle,
  updateDownloadingTitle,
  updateErrorDesc,
  updateInstalledFromDesc,
  updateInstalledTitle,
  updateInstallingTitle,
  updateProgressAria,
  updateReadyTitle,
} from '../../design/copy.ts';
import { parseReleaseNotes } from '../../domain/about/releaseNotes.ts';
import type { DesktopUpdateState, InstalledNotice } from '../../domain/about/update.ts';
import {
  cancelDesktopUpdate,
  dismissDesktopUpdate,
  downloadDesktopUpdate,
  restartDesktopUpdate,
} from '../../hooks/useDesktopUpdate.ts';
import { IconClose } from '../icons/Icon.tsx';
import {
  popActionsStyle,
  popBtnStyle,
  popCloseStyle,
  popDescStyle,
  popHeadStyle,
  popHintStyle,
  popLabelStyle,
  popNotesStyle,
  popTitleStyle,
  trackFillStyle,
  trackStyle,
} from './updateIndicatorStyles.ts';

function PopHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div style={popHeadStyle}>
      <div style={popTitleStyle}>{title}</div>
      <button type="button" className="icon-btn" style={popCloseStyle} aria-label={COPY.close} onClick={onClose}>
        <IconClose size={14} />
      </button>
    </div>
  );
}

function NotesList({ notes }: { notes: string[] }) {
  return (
    <>
      <div style={popLabelStyle}>{COPY.updateNotesTitle}</div>
      <ul style={popNotesStyle}>
        {notes.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </>
  );
}

interface StatePanelProps {
  update: DesktopUpdateState;
  version: string;
  percent: number | null;
  progressText: string;
  hasProgress: boolean;
  onClose: () => void;
}

export function UpdateStatePanel({ update, version, percent, progressText, hasProgress, onClose }: StatePanelProps) {
  const { phase } = update;
  const available = phase === 'available';
  const downloading = phase === 'downloading';
  const installing = phase === 'installing';
  const ready = phase === 'ready';
  const failed = phase === 'error' && update.error?.stage === 'download';
  const errorCode = update.error?.code ?? 'unknown';
  const notes = available ? parseReleaseNotes(update.notes) : [];

  const title = available
    ? updateAvailableTitle(version)
    : downloading
      ? updateDownloadingTitle(version)
      : installing
        ? updateInstallingTitle(version)
        : ready
          ? updateReadyTitle(version)
          : COPY.updateFailedTitle;
  const desc = available
    ? COPY.updateAvailableDesc
    : downloading
      ? update.cancelling
        ? COPY.updateCancelling
        : hasProgress
          ? progressText
          : COPY.updateProgressUnknown
      : installing
        ? COPY.updateInstallingDesc
        : ready
          ? COPY.updateReadyDesc
          : updateErrorDesc('download', errorCode);

  return (
    <>
      <PopHead title={title} onClose={onClose} />
      <p style={popDescStyle}>{desc}</p>
      {available && notes.length > 0 && <NotesList notes={notes} />}
      {downloading && (
        <>
          <div
            role="progressbar"
            aria-label={title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? undefined}
            aria-valuetext={updateProgressAria(percent, update.downloaded, update.total)}
            style={trackStyle}
          >
            <span style={trackFillStyle(percent)} />
          </div>
          {!update.cancelling && <p style={popHintStyle}>{COPY.updateBackgroundHint}</p>}
        </>
      )}
      {installing && (
        <div aria-hidden="true" style={trackStyle}>
          <span style={trackFillStyle(null)} />
        </div>
      )}
      {(available || downloading || ready || failed) && (
        <div style={popActionsStyle}>
          {available && (
            <>
              <button type="button" className="btn btn-line btn-sm" style={popBtnStyle} onClick={dismissDesktopUpdate}>
                {COPY.updateLater}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={popBtnStyle}
                onClick={() => void downloadDesktopUpdate()}
              >
                {COPY.updateDownload}
              </button>
            </>
          )}
          {downloading && (
            <button
              type="button"
              className="btn btn-line btn-sm"
              style={popBtnStyle}
              disabled={update.cancelling}
              onClick={cancelDesktopUpdate}
            >
              {update.cancelling ? COPY.updateCancelling : COPY.updateCancel}
            </button>
          )}
          {ready && (
            <>
              <button type="button" className="btn btn-line btn-sm" style={popBtnStyle} onClick={dismissDesktopUpdate}>
                {COPY.updateNextLaunch}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={popBtnStyle}
                onClick={restartDesktopUpdate}
              >
                {COPY.updateRestart}
              </button>
            </>
          )}
          {failed && (
            <>
              <button type="button" className="btn btn-line btn-sm" style={popBtnStyle} onClick={dismissDesktopUpdate}>
                {COPY.updateLater}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={popBtnStyle}
                onClick={() => void downloadDesktopUpdate()}
              >
                {COPY.updateRetry}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}

export function InstalledPanel({ notice, onDismiss }: { notice: InstalledNotice; onDismiss: () => void }) {
  const notes = parseReleaseNotes(notice.notes);
  const title = updateInstalledTitle(notice.version);
  const desc = notice.from ? updateInstalledFromDesc(notice.from, notice.version) : COPY.updateInstalledDesc;
  return (
    <>
      <PopHead title={title} onClose={onDismiss} />
      <p style={popDescStyle}>{desc}</p>
      {notes.length > 0 && <NotesList notes={notes} />}
      <div style={popActionsStyle}>
        <button type="button" className="btn btn-primary btn-sm" style={popBtnStyle} onClick={onDismiss}>
          {COPY.updateInstalledDismiss}
        </button>
      </div>
    </>
  );
}