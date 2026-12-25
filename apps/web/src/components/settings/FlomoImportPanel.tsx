import { useEffect, useRef, useState } from 'react';
import {
  COPY,
  flomoConfirmLabel,
  flomoImagesIgnored,
  flomoImagesReady,
  flomoPreviewSummary,
  flomoSkippedSummary,
} from '../../design/copy.ts';
import {
  TRANSFER_COPY,
  flomoCardImagesLabel,
  flomoExpandMore,
  flomoProgressLabel,
  flomoResultLine,
  flomoSelectedLabel,
  formatTransferTime,
  transferExcerpt,
} from '../../design/transferCopy.ts';
import type { FlomoImportPreview } from '../../domain/transfer/flomo.ts';
import { IconSync } from '../icons/Icon.tsx';
import { SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  onPreview: (data: Uint8Array) => Promise<FlomoImportPreview>;
  onCommit: (preview: FlomoImportPreview, onProgress?: (done: number, total: number) => void) => Promise<number>;
}

const PREVIEW_LIMIT = 5;

/** 设置页 flomo 导入：本地解析 → 可勾选/展开的预览报告 → 确认后写入本地库（导入中显示进度） */
export function FlomoImportPanel({ onPreview, onCommit }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<'parse' | 'commit' | null>(null);
  const [preview, setPreview] = useState<FlomoImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const previewOpen = preview !== null;

  // 解析完成先把焦点交给「确认导入」，选完文件后可直接确认为默认操作
  useEffect(() => {
    if (previewOpen) confirmRef.current?.focus();
  }, [previewOpen]);

  const handleFile = async (file: File) => {
    if (busy) return;
    setBusy('parse');
    setError(null);
    setPreview(null);
    setSelected(new Set());
    setExpanded(false);
    setProgress(null);
    setResult(null);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const next = await onPreview(data);
      setPreview(next);
      setSelected(new Set(next.newCards.map((_, index) => index)));
    } catch (err) {
      setError(err instanceof Error ? err.message : COPY.flomoParseFailed);
    } finally {
      setBusy(null);
    }
  };

  const closePreview = () => {
    if (busy) return;
    setPreview(null);
    setSelected(new Set());
    setExpanded(false);
    setError(null);
  };

  const toggleCard = (index: number) => {
    if (busy) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const toggleAll = () => {
    if (!preview || busy) return;
    if (selected.size >= preview.newCards.length) setSelected(new Set());
    else setSelected(new Set(preview.newCards.map((_, index) => index)));
  };

  const confirm = async () => {
    if (!preview || busy) return;
    const chosen = preview.newCards.filter((_, index) => selected.has(index));
    if (chosen.length === 0) return;
    setBusy('commit');
    setError(null);
    setProgress({ done: 0, total: chosen.length });
    const readyImages = chosen.reduce((sum, card) => sum + card.assets.length, 0);
    const nextPreview: FlomoImportPreview = {
      ...preview,
      newCards: chosen,
      readyImages,
      ignoredImages: Math.max(0, preview.imageCount - readyImages),
    };
    try {
      const imported = await onCommit(nextPreview, (done, total) => setProgress({ done, total }));
      setPreview(null);
      setSelected(new Set());
      setExpanded(false);
      setResult(imported);
    } catch (err) {
      setPreview(null);
      setSelected(new Set());
      setExpanded(false);
      setError(err instanceof Error ? err.message : COPY.flomoImportFailed);
    } finally {
      setBusy(null);
      setProgress(null);
    }
  };

  const cards = preview?.newCards ?? [];
  const selectedCount = selected.size;
  const overLimit = cards.length > PREVIEW_LIMIT;
  const hiddenCount = Math.max(0, cards.length - PREVIEW_LIMIT);
  const visibleCards = expanded ? cards : cards.slice(0, PREVIEW_LIMIT);
  const progressPercent =
    progress && progress.total > 0 ? Math.max(0, Math.min(100, Math.round((progress.done / progress.total) * 100))) : 0;

  return (
    <>
      <SettingsRow
        title={COPY.dataFlomoTitle}
        desc={COPY.dataFlomoDesc}
        drop={{ onFile: (file) => void handleFile(file), disabled: busy !== null, hint: TRANSFER_COPY.flomoDropHint }}
      >
        <button
          type="button"
          className="btn btn-line btn-sm"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
        >
          {busy === 'parse' && <IconSync size={14} className="sync-spin" />}
          {busy === 'parse' ? COPY.flomoParsing : COPY.dataFlomoButton}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,.html,.htm,application/zip,text/html"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFile(file);
          }}
        />
      </SettingsRow>

      {error && (
        <div className="settings-preview" role="alert">
          <p className="settings-form-error">{error}</p>
        </div>
      )}

      {preview && (
        <div className="settings-preview" role="region" aria-label={COPY.flomoPreviewTitle}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h4 className="text-[12.5px] font-semibold tracking-[0.04em] text-[var(--ink)]">
              {COPY.flomoPreviewTitle}
            </h4>
            <p role="status" aria-live="polite" className="tabular text-[12px] text-[var(--ink-muted)]">
              {flomoPreviewSummary({
                parsedCount: preview.parsedCount,
                newCount: preview.newCards.length,
                duplicateCount: preview.duplicateCount,
                skippedCount: preview.skipped.length,
              })}
            </p>
          </div>

          {preview.skipped.length > 0 && (
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--ink-muted)]">
              {COPY.flomoSkippedPrefix}
              {flomoSkippedSummary(preview.skipped)}
            </p>
          )}
          {preview.readyImages > 0 && (
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-muted)]">
              {flomoImagesReady(preview.readyImages)}
            </p>
          )}
          {preview.ignoredImages > 0 && (
            <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-muted)]">
              {flomoImagesIgnored(preview.ignoredImages)}
            </p>
          )}

          {preview.newCards.length === 0 ? (
            <p className="mt-3 text-[13px] text-[var(--ink-muted)]">{COPY.flomoEmpty}</p>
          ) : (
            <>
              <div className="settings-flomo-bulk">
                <span className="tabular text-[12px] text-[var(--ink-muted)]">
                  {flomoSelectedLabel(selectedCount, cards.length)}
                </span>
                {cards.length > 1 && (
                  <button type="button" className="settings-link" disabled={busy !== null} onClick={toggleAll}>
                    {selectedCount >= cards.length ? TRANSFER_COPY.flomoClearSelection : TRANSFER_COPY.flomoSelectAll}
                  </button>
                )}
              </div>
              <ul className="settings-flomo-list" aria-label={TRANSFER_COPY.flomoSelectGroupLabel}>
                {visibleCards.map((card, index) => {
                  const active = selected.has(index);
                  const imagesLabel = flomoCardImagesLabel(card.assets.length);
                  return (
                    <li key={`${card.createdAt}-${index}`}>
                      <label className={`settings-flomo-item${active ? '' : ' is-off'}`}>
                        <input
                          type="checkbox"
                          className="settings-flomo-check"
                          checked={active}
                          disabled={busy !== null}
                          onChange={() => toggleCard(index)}
                        />
                        <span className="settings-flomo-body min-w-0 flex-1">
                          <span className="settings-flomo-meta">
                            <time className="tabular" dateTime={new Date(card.createdAt).toISOString()}>
                              {formatTransferTime(card.createdAt)}
                            </time>
                            {imagesLabel && <span className="settings-import-meta">{imagesLabel}</span>}
                          </span>
                          <span className="settings-flomo-text">{transferExcerpt(card.content)}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {overLimit && (
                <button
                  type="button"
                  className="settings-link settings-flomo-toggle"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded ? TRANSFER_COPY.flomoCollapse : flomoExpandMore(hiddenCount)}
                </button>
              )}
            </>
          )}

          {busy === 'commit' && progress && (
            <div
              className="settings-flomo-progress"
              role="progressbar"
              aria-label={COPY.flomoImporting}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
            >
              <div className="settings-flomo-progress-track" aria-hidden="true">
                <span className="settings-flomo-progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <p className="settings-form-note" role="status">
                {flomoProgressLabel(progress.done, progress.total)}
              </p>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              ref={confirmRef}
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy !== null || selectedCount === 0 || preview.newCards.length === 0}
              onClick={() => void confirm()}
            >
              {busy === 'commit' && <IconSync size={14} className="sync-spin" />}
              {busy === 'commit' ? COPY.flomoImporting : flomoConfirmLabel(selectedCount)}
            </button>
            <button type="button" className="btn btn-line btn-sm" disabled={busy !== null} onClick={closePreview}>
              {COPY.cancel}
            </button>
          </div>
        </div>
      )}

      {result !== null && (
        <div className="settings-form-foot">
          <p className="settings-form-note" role="status">
            {flomoResultLine(result)}
          </p>
        </div>
      )}
    </>
  );
}
