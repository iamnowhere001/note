/**
 * 桌面端应用内更新入口：顶栏右侧的紧凑按钮，点击展开浮层。
 * 有新版本 → 下载中（按钮底边与文案同步显示进度）→ 正在安装 → 重启更新；
 * 失败在按钮上提示「更新失败」，浮层给出原因与重试；关闭浮层不打断下载。
 * 重启后一次性确认「已更新到 vX」，可在浮层展开查看更新内容并关闭。
 * 更新是罕见事件，仅桌面端渲染；样式见 styles/desktop.css 的 .update-* 区块。
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  COPY,
  updateAvailableTitle,
  updateDownloadingBadge,
  updateDownloadingTitle,
  updateErrorDesc,
  updateInstalledFromDesc,
  updateInstalledTitle,
  updateInstallingTitle,
  updateProgressAria,
  updateProgressSummary,
  updateReadyTitle,
} from '../../design/copy.ts';
import { parseReleaseNotes } from '../../domain/about/releaseNotes.ts';
import {
  updateEtaSeconds,
  updateProgressPercent,
  type DesktopUpdateState,
  type InstalledNotice,
} from '../../domain/about/update.ts';
import {
  cancelDesktopUpdate,
  dismissDesktopUpdate,
  dismissInstalledNotice,
  downloadDesktopUpdate,
  restartDesktopUpdate,
  useDesktopUpdate,
} from '../../hooks/useDesktopUpdate.ts';
import { IconClose } from '../icons/Icon.tsx';

const POP_WIDTH = 336;
const POP_GAP = 8;
const VIEWPORT_MARGIN = 8;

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

// 样式用内联值，避免进入首屏 CSS 预算
const pillStyle: CSSProperties = {
  position: 'relative',
  flex: 'none',
  gap: 6,
  minHeight: 30,
  height: 30,
  padding: '0 11px',
  overflow: 'hidden',
  borderRadius: 999,
  fontSize: 12,
  letterSpacing: '0.02em',
  whiteSpace: 'nowrap',
};

const dotStyle: CSSProperties = {
  flex: 'none',
  width: 5,
  height: 5,
  borderRadius: 999,
  background: 'var(--accent)',
};

const popStyle: CSSProperties = {
  position: 'fixed',
  zIndex: 45,
  padding: '14px 16px',
  overflowY: 'auto',
  border: '1px solid var(--line-hair)',
  borderRadius: 14,
  background: 'var(--surface)',
  color: 'var(--ink)',
  boxShadow: 'var(--shadow-overlay)',
  fontSize: 13,
  lineHeight: 1.6,
  outline: 'none',
};

const popHeadStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 8,
};

const popTitleStyle: CSSProperties = { fontSize: 13.5, fontWeight: 600, lineHeight: 1.5 };

const popCloseStyle: CSSProperties = {
  flex: 'none',
  width: 26,
  height: 26,
  minWidth: 26,
  minHeight: 26,
  margin: '-3px -5px -3px 0',
  borderRadius: 8,
};

const popDescStyle: CSSProperties = {
  margin: '4px 0 0',
  fontSize: 12,
  lineHeight: 1.65,
  color: 'var(--ink-muted)',
};

const popHintStyle: CSSProperties = {
  margin: '8px 0 0',
  fontSize: 11.5,
  lineHeight: 1.6,
  color: 'var(--ink-muted)',
};

const popLabelStyle: CSSProperties = {
  marginTop: 10,
  fontSize: 11.5,
  letterSpacing: '0.04em',
  color: 'var(--ink-muted)',
};

const popNotesStyle: CSSProperties = {
  margin: '6px 0 0',
  padding: '8px 10px 8px 24px',
  maxHeight: 132,
  overflowY: 'auto',
  borderRadius: 10,
  background: 'var(--surface-2)',
  listStyleType: 'disc',
  fontSize: 12,
  lineHeight: 1.65,
  color: 'var(--ink-muted-strong)',
};

const popActionsStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 8,
  marginTop: 12,
};

const popBtnStyle: CSSProperties = { minHeight: 32, padding: '0 12px', borderRadius: 9, fontSize: 12.5 };

const trackStyle: CSSProperties = {
  height: 4,
  marginTop: 10,
  overflow: 'hidden',
  borderRadius: 999,
  background: 'var(--line-soft)',
};

function trackFillStyle(percent: number | null): CSSProperties {
  return {
    display: 'block',
    height: '100%',
    borderRadius: 999,
    background: 'var(--accent)',
    width: percent === null ? '35%' : `${percent}%`,
    opacity: percent === null ? 0.35 : 1,
    transition: 'width 160ms var(--ease)',
  };
}

interface PopPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

/** 是否有待处理或进行中的更新（可收起：稍后 / 下次启动生效） */
function isActionable(update: DesktopUpdateState): boolean {
  const { phase, version } = update;
  if (!version || update.dismissed) return false;
  return (
    phase === 'available' ||
    phase === 'downloading' ||
    phase === 'installing' ||
    phase === 'ready' ||
    (phase === 'error' && update.error?.stage === 'download')
  );
}

export function UpdateIndicator() {
  const update = useDesktopUpdate();
  const { phase, version, installed } = update;
  const actionable = isActionable(update);
  const visible = actionable || installed !== null;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopPosition | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (visible) return;
    setOpen(false);
    setPos(null);
  }, [visible]);

  useLayoutEffect(() => {
    if (!open || !visible) return;
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(POP_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2);
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.right - width, window.innerWidth - width - VIEWPORT_MARGIN));
    const top = rect.bottom + POP_GAP;
    setPos({ left, top, width, maxHeight: Math.max(180, window.innerHeight - top - VIEWPORT_MARGIN) });
  }, [open, visible]);

  useEffect(() => {
    if (!open || !pos) return;
    const inside = (target: EventTarget | null) => {
      const node = target as Node | null;
      return !!node && (panelRef.current?.contains(node) || btnRef.current?.contains(node));
    };
    const onPointer = (e: PointerEvent) => {
      if (!inside(e.target)) close(false);
    };
    const onFocusIn = (e: FocusEvent) => {
      if (!inside(e.target)) close(false);
    };
    const onDismiss = () => close(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss);
    };
  }, [open, pos, close]);

  // 阶段变化时把焦点拉回面板（如点「下载更新」后原按钮消失），百分比刷新不抢焦点
  const focusKey = `${phase}:${update.error?.stage ?? ''}:${update.error?.code ?? ''}`;
  useEffect(() => {
    if (!open || !pos) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open, pos, focusKey]);

  const failed = phase === 'error' && update.error?.stage === 'download';
  const errorCode = update.error?.code ?? 'unknown';
  const percent = updateProgressPercent(update.downloaded, update.total);
  const etaSeconds = updateEtaSeconds(update.downloaded, update.total, update.speedBps);
  const progressText = updateProgressSummary(percent, update.downloaded, update.total, update.speedBps, etaSeconds);
  const hasProgress = update.downloaded > 0 || update.total !== null;

  let label = '';
  let tone = '';
  let dot = false;
  let liveText = '';
  if (actionable && version) {
    if (phase === 'available') {
      label = COPY.updateIndicatorAvailable;
      dot = true;
      liveText = updateAvailableTitle(version);
    } else if (phase === 'downloading') {
      label = updateDownloadingBadge(percent);
      liveText = updateDownloadingTitle(version);
    } else if (phase === 'installing') {
      label = COPY.updateIndicatorInstalling;
      liveText = updateInstallingTitle(version);
    } else if (phase === 'ready') {
      label = COPY.updateIndicatorReady;
      liveText = updateReadyTitle(version);
    } else if (failed) {
      label = COPY.updateIndicatorFailed;
      tone = 'failed';
      dot = true;
      liveText = `${COPY.updateFailedTitle}：${updateErrorDesc('download', errorCode)}`;
    }
  } else if (installed) {
    label = updateInstalledTitle(installed.version);
    dot = true;
    liveText = label;
  }

  if (!visible) return null;
  const downloading = actionable && phase === 'downloading';
  const installing = actionable && phase === 'installing';
  const indeterminate = installing || percent === null;
  const ready = actionable && phase === 'ready';
  const showPanel = open && pos !== null;

  const onPanelKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close(true);
  };

  return (
    <>
      <span role="status" aria-live="polite" style={srOnly}>
        {liveText}
      </span>
      <button
        ref={btnRef}
        type="button"
        className={`btn ${ready ? 'btn-primary' : 'btn-line'} btn-sm`}
        style={{ ...pillStyle, ...(tone === 'failed' ? { color: 'var(--danger)' } : undefined) }}
        aria-label={`${COPY.updateRegionLabel}：${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={showPanel ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {dot && (
          <span
            style={{ ...dotStyle, ...(tone === 'failed' ? { background: 'var(--danger)' } : undefined) }}
            aria-hidden="true"
          />
        )}
        <span>{label}</span>
        {(downloading || installing) && (
          <span
            style={{
              position: 'absolute',
              left: 0,
              bottom: 0,
              height: 2,
              background: 'var(--accent)',
              width: indeterminate ? '35%' : `${percent ?? 0}%`,
              opacity: indeterminate ? 0.35 : 1,
              transition: 'width 160ms var(--ease)',
            }}
            aria-hidden="true"
          />
        )}
      </button>
      {showPanel &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={COPY.updateRegionLabel}
            tabIndex={-1}
            className="pop-in"
            style={{ ...popStyle, left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight }}
            onKeyDown={onPanelKeyDown}
          >
            {actionable && version ? (
              <UpdateStatePanel
                update={update}
                version={version}
                percent={percent}
                progressText={progressText}
                hasProgress={hasProgress}
                onClose={() => close(false)}
              />
            ) : installed ? (
              <InstalledPanel
                notice={installed}
                onDismiss={() => {
                  close(false);
                  dismissInstalledNotice();
                }}
              />
            ) : null}
          </div>,
          document.body,
        )}
    </>
  );
}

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

function UpdateStatePanel({ update, version, percent, progressText, hasProgress, onClose }: StatePanelProps) {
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

function InstalledPanel({ notice, onDismiss }: { notice: InstalledNotice; onDismiss: () => void }) {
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
