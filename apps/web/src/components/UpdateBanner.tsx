/** 桌面端应用内更新横幅：发现新版本 → 下载中（进度）→ 已就绪（重启即更新）；失败可重试，可「稍后」收起。 */
import type { CSSProperties } from 'react';
import { COPY, updateAvailableTitle, updateDownloadingTitle, updateReadyTitle } from '../design/copy.ts';
import { updateProgressPercent } from '../domain/about/update.ts';
import {
  dismissDesktopUpdate,
  downloadDesktopUpdate,
  restartDesktopUpdate,
  useDesktopUpdate,
} from '../hooks/useDesktopUpdate.ts';

const trackStyle: CSSProperties = {
  height: 4,
  marginTop: 8,
  borderRadius: 999,
  background: 'var(--line-soft)',
  overflow: 'hidden',
};

export function UpdateBanner() {
  const update = useDesktopUpdate();
  const version = update.version;
  if (!version || update.dismissed) return null;
  const downloading = update.phase === 'downloading';
  const ready = update.phase === 'ready';
  const failed = update.phase === 'error' && update.error === 'download';
  const available = update.phase === 'available';
  if (!available && !downloading && !ready && !failed) return null;

  const percent = updateProgressPercent(update.downloaded, update.total);
  const title = available
    ? updateAvailableTitle(version)
    : downloading
      ? updateDownloadingTitle(version, percent)
      : ready
        ? updateReadyTitle(version)
        : COPY.updateFailedTitle;
  const desc = available
    ? COPY.updateAvailableDesc
    : downloading
      ? COPY.updateDownloadingDesc
      : ready
        ? COPY.updateReadyDesc
        : COPY.updateFailedDesc;

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 md:px-8">
      <div
        role={failed ? 'alert' : 'status'}
        aria-live="polite"
        style={{
          marginTop: 12,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '10px 12px',
          padding: '10px 16px',
          border: `1px solid ${failed ? 'color-mix(in srgb, var(--danger) 50%, transparent)' : 'var(--line-hair)'}`,
          borderRadius: 12,
          background: 'var(--surface)',
          color: 'var(--ink)',
          boxShadow: 'var(--shadow-xs)',
          fontSize: 13,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, lineHeight: 1.5 }}>{title}</div>
          <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--ink-muted)' }}>{desc}</div>
          {downloading && (
            <div
              role="progressbar"
              aria-label={title}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent ?? undefined}
              style={trackStyle}
            >
              <span
                style={{
                  display: 'block',
                  height: '100%',
                  borderRadius: 999,
                  background: 'var(--accent)',
                  width: `${percent ?? 100}%`,
                  opacity: percent === null ? 0.35 : 1,
                }}
              />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: 8 }}>
          {(available || failed) && (
            <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => void downloadDesktopUpdate()}>
              {failed ? COPY.updateRetry : COPY.updateDownload}
            </button>
          )}
          {ready && (
            <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={restartDesktopUpdate}>
              {COPY.updateRestart}
            </button>
          )}
          {!downloading && (
            <button type="button" className="btn btn-line btn-sm shrink-0" onClick={dismissDesktopUpdate}>
              {COPY.updateLater}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}