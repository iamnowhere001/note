/**
 * 桌面端应用内更新横幅：
 * 发现新版本（可看更新内容摘要）→ 下载中（进度/大小/速度/剩余/取消/后台下载）→ 安装中 → 已就绪（立即重启/下次启动生效）；
 * 失败按原因给出中文说明与重试；重启后一次性确认「已更新到 vX」并可展开更新内容。
 * 更新是罕见事件，仅桌面端渲染，样式用内联值避免进入首屏 CSS 预算。
 */
import { useState, type CSSProperties } from 'react';
import {
  COPY,
  updateAvailableTitle,
  updateDownloadingTitle,
  updateErrorDesc,
  updateInstalledFromDesc,
  updateInstalledTitle,
  updateInstallingTitle,
  updateProgressAria,
  updateProgressSummary,
  updateReadyTitle,
} from '../design/copy.ts';
import { parseReleaseNotes } from '../domain/about/releaseNotes.ts';
import {
  updateEtaSeconds,
  updateProgressPercent,
  type DesktopUpdateState,
  type InstalledNotice,
} from '../domain/about/update.ts';
import {
  cancelDesktopUpdate,
  dismissDesktopUpdate,
  dismissInstalledNotice,
  downloadDesktopUpdate,
  restartDesktopUpdate,
  useDesktopUpdate,
} from '../hooks/useDesktopUpdate.ts';

const wrapClass = 'mx-auto w-full max-w-[760px] px-4 md:px-8';

const cardBase: CSSProperties = {
  marginTop: 12,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '10px 12px',
  padding: '10px 16px',
  borderRadius: 12,
  background: 'var(--surface)',
  color: 'var(--ink)',
  boxShadow: 'var(--shadow-xs)',
  fontSize: 13,
};

const srOnly: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

const trackStyle: CSSProperties = {
  height: 4,
  marginTop: 8,
  borderRadius: 999,
  background: 'var(--line-soft)',
  overflow: 'hidden',
};

const notesListStyle: CSSProperties = {
  margin: '6px 0 0',
  paddingLeft: 18,
  listStyleType: 'disc',
  fontSize: 12,
  lineHeight: 1.65,
  color: 'var(--ink-muted)',
};

function barStyle(percent: number | null, indeterminate = false): CSSProperties {
  return {
    display: 'block',
    height: '100%',
    borderRadius: 999,
    background: 'var(--accent)',
    width: `${percent ?? 100}%`,
    opacity: percent === null || indeterminate ? 0.35 : 1,
    transition: 'width 160ms var(--ease)',
  };
}

export function UpdateBanner() {
  const update = useDesktopUpdate();
  const { phase, version } = update;
  const actionable =
    phase === 'available' ||
    phase === 'downloading' ||
    phase === 'installing' ||
    phase === 'ready' ||
    (phase === 'error' && update.error?.stage === 'download');
  if (actionable && version && !update.dismissed) {
    return <UpdateStateCard update={update} version={version} />;
  }
  if (update.installed) return <InstalledNoticeCard notice={update.installed} />;
  return null;
}

function UpdateStateCard({ update, version }: { update: DesktopUpdateState; version: string }) {
  const { phase } = update;
  const available = phase === 'available';
  const downloading = phase === 'downloading';
  const installing = phase === 'installing';
  const ready = phase === 'ready';
  const failed = phase === 'error' && update.error?.stage === 'download';
  const errorCode = update.error?.code ?? 'unknown';
  const percent = updateProgressPercent(update.downloaded, update.total);
  const etaSeconds = updateEtaSeconds(update.downloaded, update.total, update.speedBps);
  const progressText = updateProgressSummary(percent, update.downloaded, update.total, update.speedBps, etaSeconds);
  const hasProgress = update.downloaded > 0 || update.total !== null;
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
  // 读屏只播报阶段变化（标题），不随百分比反复打断；进度细节由 progressbar 的 aria-valuetext 提供
  const liveText = failed ? `${title}：${desc}` : title;

  return (
    <div className={wrapClass}>
      <div
        style={{
          ...cardBase,
          border: `1px solid ${failed ? 'color-mix(in srgb, var(--danger) 50%, transparent)' : 'var(--line-hair)'}`,
        }}
        aria-label={COPY.updateRegionLabel}
      >
        <span role="status" aria-live="polite" style={srOnly}>
          {liveText}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, lineHeight: 1.5 }}>{title}</div>
          <div
            style={{
              fontSize: 12,
              lineHeight: 1.6,
              color: 'var(--ink-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: failed ? 'normal' : 'nowrap',
            }}
            title={failed ? desc : undefined}
          >
            {desc}
          </div>
          {available && notes.length > 0 && (
            <div
              style={{
                fontSize: 12,
                lineHeight: 1.6,
                color: 'var(--ink-muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={notes.join('\n')}
            >
              {COPY.updateNotesPrefix}
              {notes[0]}
            </div>
          )}
          {downloading && (
            <div
              role="progressbar"
              aria-label={title}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent ?? undefined}
              aria-valuetext={updateProgressAria(percent, update.downloaded, update.total)}
              style={trackStyle}
            >
              <span style={barStyle(percent)} />
            </div>
          )}
          {installing && (
            <div aria-hidden="true" style={trackStyle}>
              <span style={barStyle(100, true)} />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: 8 }}>
          {available && (
            <>
              <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => void downloadDesktopUpdate()}>
                {COPY.updateDownload}
              </button>
              <button type="button" className="btn btn-line btn-sm shrink-0" onClick={dismissDesktopUpdate}>
                {COPY.updateLater}
              </button>
            </>
          )}
          {downloading && (
            <>
              <button
                type="button"
                className="btn btn-line btn-sm shrink-0"
                disabled={update.cancelling}
                onClick={cancelDesktopUpdate}
              >
                {update.cancelling ? COPY.updateCancelling : COPY.updateCancel}
              </button>
              <button type="button" className="btn btn-line btn-sm shrink-0" onClick={dismissDesktopUpdate}>
                {COPY.updateBackground}
              </button>
            </>
          )}
          {ready && (
            <>
              <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={restartDesktopUpdate}>
                {COPY.updateRestart}
              </button>
              <button type="button" className="btn btn-line btn-sm shrink-0" onClick={dismissDesktopUpdate}>
                {COPY.updateNextLaunch}
              </button>
            </>
          )}
          {failed && (
            <>
              <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => void downloadDesktopUpdate()}>
                {COPY.updateRetry}
              </button>
              <button type="button" className="btn btn-line btn-sm shrink-0" onClick={dismissDesktopUpdate}>
                {COPY.updateLater}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function InstalledNoticeCard({ notice }: { notice: InstalledNotice }) {
  const [expanded, setExpanded] = useState(false);
  const notes = parseReleaseNotes(notice.notes);
  const title = updateInstalledTitle(notice.version);
  const desc = notice.from ? updateInstalledFromDesc(notice.from, notice.version) : COPY.updateInstalledDesc;
  return (
    <div className={wrapClass}>
      <div style={{ ...cardBase, border: '1px solid var(--line-hair)' }} aria-label={COPY.updateRegionLabel}>
        <span role="status" aria-live="polite" style={srOnly}>
          {title}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, lineHeight: 1.5 }}>{title}</div>
          <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--ink-muted)' }}>{desc}</div>
          {expanded && notes.length > 0 && (
            <ul style={notesListStyle}>
              {notes.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          )}
        </div>
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: 8 }}>
          {notes.length > 0 && (
            <button
              type="button"
              className="btn btn-line btn-sm shrink-0"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? COPY.updateNotesHide : COPY.updateNotesShow}
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={dismissInstalledNotice}>
            {COPY.updateInstalledDismiss}
          </button>
        </div>
      </div>
    </div>
  );
}