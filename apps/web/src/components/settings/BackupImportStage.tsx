/** 设置 · 导入备份预览区：文件信息、校验结果、内容概要、样例笔记、导入方式与操作 */
import type { KeyboardEventHandler, RefObject } from 'react';
import { COPY } from '../../design/copy.ts';
import { formatStorageBytes } from '../../design/settingsCopy.ts';
import {
  TRANSFER_COPY,
  backupAttachmentsChip,
  backupCardImagesLabel,
  backupCharsChip,
  backupDocsChip,
  backupExportedAtLabel,
  backupFileMeta,
  backupIntegrityLabel,
  backupMergeImpact,
  backupNotesChip,
  backupProgressChip,
  backupRangeLabel,
  backupReplaceImpact,
  backupSchemaLabel,
  backupTagsChip,
  formatTransferTime,
  transferExcerpt,
} from '../../design/transferCopy.ts';
import type { BackupImportMode, BackupImportPreview } from '../../domain/transfer/backupImport.ts';
import { IconArchive, IconSync } from '../icons/Icon.tsx';

interface Props {
  fileName: string;
  fileSize: number;
  preview: BackupImportPreview;
  localNotes: number;
  localImages: number;
  mode: BackupImportMode;
  onMode: (mode: BackupImportMode) => void;
  importing: boolean;
  backingUp: boolean;
  backupNote: string | null;
  backupError: string | null;
  confirmRef: RefObject<HTMLButtonElement | null>;
  onConfirm: () => void;
  onBackupFirst: () => void;
  onCancel: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}

export function BackupImportStage({
  fileName,
  fileSize,
  preview,
  localNotes,
  localImages,
  mode,
  onMode,
  importing,
  backingUp,
  backupNote,
  backupError,
  confirmRef,
  onConfirm,
  onBackupFirst,
  onCancel,
  onKeyDown,
}: Props) {
  const { inspection, merge } = preview;
  const integrityTone = inspection.integrity === 'ok' ? 'is-ok' : inspection.integrity === 'mismatch' ? 'is-warn' : '';
  const schema = backupSchemaLabel(inspection.schemaVersion);
  const range = backupRangeLabel(inspection.oldestAt, inspection.newestAt);
  const mergeUnavailable = merge.add === 0;
  const confirmDisabled = importing || (mode === 'merge' && mergeUnavailable);

  return (
    <div
      className={`settings-import-stage${mode === 'merge' ? ' is-merge' : ''}`}
      role="region"
      aria-label={COPY.dataImportFileLabel}
      onKeyDown={onKeyDown}
    >
      <div className="settings-import-file">
        <span className="settings-import-badge" aria-hidden="true">
          <IconArchive size={15} />
        </span>
        <div className="min-w-0">
          <p className="settings-import-name">{fileName}</p>
          <p className="settings-import-meta tabular">
            {backupFileMeta(formatStorageBytes(fileSize), inspection.container)}
            {schema ? ` · ${schema}` : ''} · {backupExportedAtLabel(inspection.exportedAt)}
          </p>
        </div>
      </div>

      <div className="settings-pack-chips" role="list" aria-label={TRANSFER_COPY.backupSummaryLabel}>
        <span role="listitem" className={`settings-pack-chip settings-import-integrity ${integrityTone}`}>
          {backupIntegrityLabel(inspection.integrity, inspection.container)}
        </span>
        <span role="listitem" className="settings-pack-chip tabular">
          {backupNotesChip(inspection.notes.active, inspection.notes.trashed)}
        </span>
        <span role="listitem" className="settings-pack-chip tabular">
          {backupCharsChip(inspection.chars)}
        </span>
        {inspection.tags > 0 && (
          <span role="listitem" className="settings-pack-chip tabular">
            {backupTagsChip(inspection.tags)}
          </span>
        )}
        {(inspection.knowledgeBases > 0 || inspection.docs > 0) && (
          <span role="listitem" className="settings-pack-chip tabular">
            {backupDocsChip(inspection.knowledgeBases, inspection.docs)}
          </span>
        )}
        {inspection.progress && (
          <span role="listitem" className="settings-pack-chip tabular">
            {backupProgressChip(inspection.progress.count)}
          </span>
        )}
        <span role="listitem" className="settings-pack-chip tabular">
          {backupAttachmentsChip(
            inspection.attachments.referenced,
            inspection.attachments.bundled,
            inspection.attachments.missing,
            inspection.container,
          )}
        </span>
        {range && (
          <span role="listitem" className="settings-pack-chip tabular">
            {range}
          </span>
        )}
      </div>

      <p className="settings-import-progress-note">
        {inspection.progress ? TRANSFER_COPY.backupProgressIncluded : TRANSFER_COPY.backupProgressMissing}
      </p>

      {inspection.preview.length > 0 ? (
        <div className="settings-import-preview">
          <div className="settings-import-preview-head">
            <h3 className="settings-import-preview-title">{TRANSFER_COPY.backupPreviewTitle}</h3>
            {inspection.notes.active > inspection.preview.length && (
              <span className="settings-import-more">{TRANSFER_COPY.backupImportMore}</span>
            )}
          </div>
          <ul className="settings-import-samples">
            {inspection.preview.map((note, index) => (
              <li key={`${note.createdAt}-${index}`} className="settings-import-sample">
                <div className="settings-import-sample-head">
                  <time className="tabular" dateTime={new Date(note.createdAt).toISOString()}>
                    {formatTransferTime(note.createdAt)}
                  </time>
                  {note.pinned && <span className="settings-import-badge-sm">{TRANSFER_COPY.backupPinnedLabel}</span>}
                  {note.attachmentCount > 0 && (
                    <span className="settings-import-meta">{backupCardImagesLabel(note.attachmentCount)}</span>
                  )}
                </div>
                <p className="settings-import-sample-text">{transferExcerpt(note.content, 150)}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="settings-import-impact">{TRANSFER_COPY.backupPreviewEmpty}</p>
      )}

      <div className="settings-import-modes" role="radiogroup" aria-label={TRANSFER_COPY.backupModeLabel}>
        <label className={`settings-import-mode${mode === 'replace' ? ' is-active' : ''}`}>
          <input
            type="radio"
            name="backup-import-mode"
            value="replace"
            checked={mode === 'replace'}
            disabled={importing}
            onChange={() => onMode('replace')}
          />
          <span className="settings-import-mode-body">
            <span className="settings-import-mode-title">{TRANSFER_COPY.backupModeReplace}</span>
            <span className="settings-import-mode-desc">{TRANSFER_COPY.backupModeReplaceDesc}</span>
          </span>
        </label>
        <label
          className={`settings-import-mode${mode === 'merge' ? ' is-active' : ''}${mergeUnavailable ? ' is-disabled' : ''}`}
        >
          <input
            type="radio"
            name="backup-import-mode"
            value="merge"
            checked={mode === 'merge'}
            disabled={importing || mergeUnavailable}
            onChange={() => onMode('merge')}
          />
          <span className="settings-import-mode-body">
            <span className="settings-import-mode-title">{TRANSFER_COPY.backupModeMerge}</span>
            <span className="settings-import-mode-desc">
              {mergeUnavailable ? TRANSFER_COPY.backupMergeEmpty : backupMergeImpact(merge)}
            </span>
          </span>
        </label>
      </div>

      {mode === 'replace' ? (
        <>
          <p className="settings-import-warn">{COPY.confirmImport}</p>
          <p className="settings-import-impact">{backupReplaceImpact(localNotes, localImages)}</p>
        </>
      ) : (
        <p className="settings-import-warn">{TRANSFER_COPY.backupMergeNote}</p>
      )}

      <div className="settings-deploy-actions">
        <button
          ref={confirmRef}
          type="button"
          className={`btn btn-sm ${mode === 'merge' ? 'btn-primary' : 'btn-danger'}`}
          disabled={confirmDisabled}
          onClick={onConfirm}
        >
          {importing && <IconSync size={14} className="sync-spin" />}
          {importing ? COPY.dataImporting : COPY.dataImportConfirm}
        </button>
        <button type="button" className="btn btn-line btn-sm" disabled={importing || backingUp} onClick={onBackupFirst}>
          {backingUp && <IconSync size={14} className="sync-spin" />}
          {backingUp ? COPY.dataExporting : TRANSFER_COPY.backupExportFirst}
        </button>
        <button type="button" className="btn btn-text btn-sm" disabled={importing} onClick={onCancel}>
          {COPY.cancel}
        </button>
      </div>
      {backupNote && (
        <p className="settings-form-note" role="status">
          {backupNote}
        </p>
      )}
      {backupError && (
        <p className="settings-form-error" role="alert">
          {backupError}
        </p>
      )}
    </div>
  );
}
