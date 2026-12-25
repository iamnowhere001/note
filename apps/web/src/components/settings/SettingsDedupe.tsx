/** 设置 · 笔记去重：扫描重复导入的普通笔记，预览后每组保留一张、其余移入回收站并支持撤销 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import {
  DEDUPE_COPY,
  dedupeActionLabel,
  dedupeConfirmText,
  dedupeCountValue,
  dedupeDoneLabel,
  dedupeGroupBadge,
  dedupeGroupChip,
  dedupeGroupMeta,
  dedupePartialLabel,
  dedupePendingChip,
  dedupePreviewMore,
  dedupeScanMeta,
  dedupeUndoDoneLabel,
  dedupeUndoPartialLabel,
} from '../../design/dedupeCopy.ts';
import type { DedupeUndo, DuplicateScanResult } from '../../domain/notes/dedupe.ts';
import { formatCardTime } from '../../domain/notes/view.ts';
import { useInlineConfirm } from '../../hooks/useInlineConfirm.ts';
import type { DataSummary, SettingsCallbacks } from '../../types.ts';
import { SettingsGroup, SettingsInlineConfirm, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  cb: SettingsCallbacks;
  /** 笔记增删后变化：触发重新扫描（清理与撤销后也会主动刷新） */
  summary: DataSummary;
}

interface Feedback {
  tone: 'note' | 'error';
  text: string;
  undo?: DedupeUndo | null;
}

function excerpt(text: string, max = 96): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  const chars = Array.from(normalized);
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : normalized;
}

export function SettingsDedupe({ cb, summary }: Props) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  const mountedRef = useRef(true);
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const confirming = confirmId === 'dedupe';
  const [scan, setScan] = useState<DuplicateScanResult | null>(null);
  const [scanning, setScanning] = useState(true);
  const [scanFailed, setScanFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [working, setWorking] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 进入去重页、笔记数变化或清理/撤销后重新扫描；让「正在检查」先绘制出来再执行同步扫描
  useEffect(() => {
    let cancelled = false;
    setScanning(true);
    setScanFailed(false);
    setScan(null);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const next = cbRef.current.scanDuplicates();
        if (mountedRef.current) setScan(next);
      } catch {
        if (mountedRef.current) setScanFailed(true);
      } finally {
        if (mountedRef.current) setScanning(false);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [summary.notes, summary.trashed, tick]);

  const rescan = useCallback(() => setTick((n) => n + 1), []);

  const openConfirm = () => {
    if (working || scanning || !scan || scan.duplicateCount === 0) return;
    setFeedback(null);
    request('dedupe');
  };

  const cancelConfirm = () => {
    if (working) return;
    cancel('dedupe');
  };

  const confirmCleanup = () => {
    if (working || undoing) return;
    setWorking(true);
    setFeedback(null);
    window.setTimeout(() => {
      try {
        const res = cbRef.current.dedupeNotes();
        if (mountedRef.current) {
          close();
          if (res.ok) {
            if (res.removed > 0) {
              setFeedback({ tone: 'note', text: dedupeDoneLabel(res.removed, res.groups), undo: res.undo });
            }
          } else {
            setFeedback({
              tone: 'error',
              text: res.removed > 0 ? dedupePartialLabel(res.removed) : DEDUPE_COPY.dedupeFailed,
              undo: res.undo,
            });
          }
        }
      } catch {
        if (mountedRef.current) {
          close();
          setFeedback({ tone: 'error', text: DEDUPE_COPY.dedupeFailed });
        }
      } finally {
        if (mountedRef.current) {
          setWorking(false);
          setTick((n) => n + 1);
        }
      }
    }, 0);
  };

  const undoCleanup = (undo: DedupeUndo) => {
    if (undoing || working) return;
    setUndoing(true);
    window.setTimeout(() => {
      try {
        const res = cbRef.current.undoDedupe(undo);
        if (mountedRef.current) {
          if (res.ok) {
            setFeedback({
              tone: 'note',
              text: res.restored > 0 ? dedupeUndoDoneLabel(res.restored) : DEDUPE_COPY.dedupeUndoMetaDone,
            });
          } else if (res.restored > 0) {
            setFeedback({ tone: 'error', text: dedupeUndoPartialLabel(res.restored) });
          } else {
            setFeedback({ tone: 'error', text: DEDUPE_COPY.dedupeUndoFailed });
          }
        }
      } catch {
        if (mountedRef.current) setFeedback({ tone: 'error', text: DEDUPE_COPY.dedupeUndoFailed });
      } finally {
        if (mountedRef.current) {
          setUndoing(false);
          setTick((n) => n + 1);
        }
      }
    }, 0);
  };

  const found = scan !== null && scan.groupCount > 0;
  const duplicateCount = scan?.duplicateCount ?? 0;
  const hiddenGroups = scan ? Math.max(0, scan.groupCount - scan.groups.length) : 0;

  return (
    <SettingsGroup label={DEDUPE_COPY.dedupeScanGroup} footnote={DEDUPE_COPY.dedupeRuleFootnote}>
      <div className="settings-dedupe-summary" aria-live="polite">
        {scanFailed ? (
          <>
            <div className="settings-storage-title">{DEDUPE_COPY.dedupeScanFailed}</div>
            <div>
              <button type="button" className="settings-link" onClick={rescan}>
                {DEDUPE_COPY.dedupeRetry}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="settings-storage-head">
              <div className="min-w-0">
                <div className="settings-storage-title">
                  {scanning || !scan
                    ? DEDUPE_COPY.dedupeScanning
                    : found
                      ? DEDUPE_COPY.dedupeSummaryFound
                      : DEDUPE_COPY.dedupeSummaryNone}
                </div>
                <div className="settings-storage-used tabular">
                  {scanning || !scan ? '…' : dedupeCountValue(duplicateCount)}
                </div>
                <div className="settings-storage-sub tabular">
                  {scanning || !scan ? DEDUPE_COPY.dedupeScanHint : dedupeScanMeta(scan.scannedCount, scan.groupCount)}
                </div>
              </div>
            </div>
            {!scanning && scan && found && (
              <>
                <div className="settings-storage-chips">
                  <span className="settings-pack-chip tabular">{dedupeGroupChip(scan.groupCount)}</span>
                  <span className="settings-pack-chip tabular">{dedupePendingChip(duplicateCount)}</span>
                </div>
                <p className="settings-footnote settings-storage-tip">{DEDUPE_COPY.dedupeActionDesc}</p>
              </>
            )}
            {!scanning && scan && !found && (
              <p className="settings-footnote settings-storage-tip">{DEDUPE_COPY.dedupeSummaryEmptyHint}</p>
            )}
          </>
        )}
      </div>

      {!scanning && found && scan && (
        <div className="settings-dedupe-preview" role="region" aria-label={DEDUPE_COPY.dedupePreviewLabel}>
          <div className="settings-dedupe-preview-head">
            <h3 className="settings-dedupe-preview-title">{DEDUPE_COPY.dedupePreviewTitle}</h3>
            <p className="settings-dedupe-preview-meta">{DEDUPE_COPY.dedupePreviewOrder}</p>
          </div>
          <ul className="settings-dedupe-list">
            {scan.groups.map((group) => (
              <li key={group.keeperId} className="settings-dedupe-item">
                <div className="settings-dedupe-item-head">
                  <time
                    className="settings-dedupe-time tabular"
                    dateTime={new Date(group.createdAt).toISOString()}
                  >
                    {formatCardTime(group.createdAt)}
                  </time>
                  <span className="settings-dedupe-count tabular">{dedupeGroupBadge(group.count)}</span>
                </div>
                <p className="settings-dedupe-text">{excerpt(group.content)}</p>
                <p className="settings-dedupe-meta">
                  {dedupeGroupMeta(group.count - 1, group.attachmentCount, group.pinned)}
                </p>
              </li>
            ))}
          </ul>
          {hiddenGroups > 0 && <p className="settings-dedupe-preview-meta">{dedupePreviewMore(hiddenGroups)}</p>}
        </div>
      )}

      <SettingsRow
        stack={confirming}
        title={DEDUPE_COPY.dedupeActionTitle}
        desc={DEDUPE_COPY.dedupeActionDesc}
      >
        {confirming && scan ? (
          <SettingsInlineConfirm
            danger
            text={dedupeConfirmText(scan.duplicateCount, scan.groupCount)}
            confirmLabel={DEDUPE_COPY.dedupeConfirmButton}
            busyLabel={DEDUPE_COPY.dedupeWorking}
            busy={working}
            onConfirm={confirmCleanup}
            onCancel={cancelConfirm}
          />
        ) : (
          <button
            ref={bindTrigger('dedupe')}
            type="button"
            className={`btn btn-sm ${found ? 'btn-primary' : 'btn-line'}`}
            disabled={scanning || working || undoing || duplicateCount === 0}
            onClick={openConfirm}
          >
            {dedupeActionLabel(duplicateCount)}
          </button>
        )}
      </SettingsRow>

      {feedback && (
        <div className="settings-form-foot settings-dedupe-foot">
          <p
            className={feedback.tone === 'error' ? 'settings-form-error' : 'settings-form-note'}
            role={feedback.tone === 'error' ? 'alert' : 'status'}
          >
            {feedback.text}
          </p>
          {feedback.undo && (
            <button
              type="button"
              className="settings-link"
              disabled={working || undoing}
              onClick={() => undoCleanup(feedback.undo!)}
            >
              {undoing ? DEDUPE_COPY.dedupeUndoing : COPY.undo}
            </button>
          )}
        </div>
      )}
    </SettingsGroup>
  );
}
