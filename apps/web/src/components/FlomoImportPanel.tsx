import { useRef, useState } from 'react';
import {
  COPY,
  flomoConfirmLabel,
  flomoImagesIgnored,
  flomoImagesReady,
  flomoMore,
  flomoPreviewSummary,
  flomoSkippedSummary,
} from '../design/copy.ts';
import type { FlomoImportPreview } from '../domain/transfer/flomo.ts';
import { IconSync } from './Icon.tsx';
import { SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  onPreview: (data: Uint8Array) => Promise<FlomoImportPreview>;
  onCommit: (preview: FlomoImportPreview) => Promise<number>;
}

const PREVIEW_LIMIT = 5;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function excerpt(text: string, max = 120): string {
  const chars = Array.from(text.trim());
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : text.trim();
}

/** 设置页 flomo 导入：本地解析 → 预览报告 → 确认后写入本地库（作为「导入导出」分组里的一行） */
export function FlomoImportPanel({ onPreview, onCommit }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'parse' | 'commit' | null>(null);
  const [preview, setPreview] = useState<FlomoImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setBusy('parse');
    setError(null);
    setPreview(null);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      setPreview(await onPreview(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : COPY.flomoParseFailed);
    } finally {
      setBusy(null);
    }
  };

  const confirm = async () => {
    if (!preview || preview.newCards.length === 0 || busy) return;
    setBusy('commit');
    setError(null);
    try {
      await onCommit(preview);
      setPreview(null);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : COPY.flomoImportFailed);
    } finally {
      setBusy(null);
    }
  };

  const moreCount = preview ? preview.newCards.length - Math.min(preview.newCards.length, PREVIEW_LIMIT) : 0;

  return (
    <>
      <SettingsRow title={COPY.dataFlomoTitle} desc={COPY.dataFlomoDesc}>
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
            <ul className="mt-3 flex flex-col divide-y divide-[var(--line-hair)] border-t border-[var(--line-hair)]">
              {preview.newCards.slice(0, PREVIEW_LIMIT).map((card, index) => (
                <li key={`${card.createdAt}-${index}`} className="py-2.5">
                  <time
                    className="tabular text-[11.5px] text-[var(--ink-muted)]"
                    dateTime={new Date(card.createdAt).toISOString()}
                  >
                    {formatTime(card.createdAt)}
                  </time>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--ink)]">
                    {excerpt(card.content)}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {moreCount > 0 && <p className="mt-2 text-[12px] text-[var(--ink-muted)]">{flomoMore(moreCount)}</p>}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy !== null || preview.newCards.length === 0}
              onClick={() => void confirm()}
            >
              {busy === 'commit' && <IconSync size={14} className="sync-spin" />}
              {busy === 'commit' ? COPY.flomoImporting : flomoConfirmLabel(preview.newCards.length)}
            </button>
            <button
              type="button"
              className="btn btn-line btn-sm"
              disabled={busy !== null}
              onClick={() => {
                setPreview(null);
                setError(null);
              }}
            >
              {COPY.cancel}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
