/** 设置 · 导入导出：导出概况与结果、导入前预览校验与合并/覆盖、flomo 迁移入口 */
import { useEffect, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { dataImportedLabel, dataLastExportLabel, dataPackCounts } from '../../design/settingsCopy.ts';
import {
  TRANSFER_COPY,
  dataExportedSummary,
  dataLastExportDetail,
  dataMergedLabel,
  dataPackTrashChip,
  dataRestoredImagesLabel,
} from '../../design/transferCopy.ts';
import type { BackupImportMode, BackupImportPreview } from '../../domain/transfer/backupImport.ts';
import { readLastExportInfo, type LastExportInfo } from '../../domain/transfer/exportStamp.ts';
import { isZipBytes } from '../../domain/transfer/zip.ts';
import { useNow } from '../../hooks/useNow.ts';
import type { DataSummary, ExportResult, SettingsCallbacks } from '../../types.ts';
import { BackupImportStage } from './BackupImportStage.tsx';
import { FlomoImportPanel } from './FlomoImportPanel.tsx';
import { IconSync } from '../icons/Icon.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  cb: SettingsCallbacks;
  summary: DataSummary;
}

interface PendingImport {
  name: string;
  size: number;
  data: string | Uint8Array;
  preview: BackupImportPreview;
  mode: BackupImportMode;
}

export function SettingsTransfer({ cb, summary }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const now = useNow(30_000);
  const [exporting, setExporting] = useState(false);
  const [includeProgress, setIncludeProgress] = useState(true);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<LastExportInfo | null>(() => readLastExportInfo());
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const pendingOpen = pending !== null;

  // 文件检查通过后把焦点交给「确认导入」，键盘与读屏用户可直接确认或 Esc 取消
  useEffect(() => {
    if (pendingOpen) confirmRef.current?.focus();
  }, [pendingOpen]);

  const performExport = async (): Promise<ExportResult> => {
    try {
      const res = await cb.exportData({ includeProgress });
      if (res.ok) {
        const info = readLastExportInfo();
        setLastExport((prev) => ({
          at: info?.at ?? prev?.at ?? Date.now(),
          filename: res.filename,
          bytes: res.bytes ?? info?.bytes ?? null,
        }));
      }
      return res;
    } catch {
      return { ok: false, message: COPY.dataExportFailed };
    }
  };

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    setExportNote(null);
    setExportError(null);
    try {
      const res = await performExport();
      if (res.ok) setExportNote(dataExportedSummary(res.filename, res.bytes));
      else setExportError(res.message || COPY.dataExportFailed);
    } finally {
      setExporting(false);
    }
  };

  const backupFirst = async () => {
    if (backingUp || importing) return;
    setBackingUp(true);
    setBackupNote(null);
    setBackupError(null);
    try {
      const res = await performExport();
      if (res.ok) setBackupNote(dataExportedSummary(res.filename, res.bytes));
      else setBackupError(res.message || COPY.dataExportFailed);
    } finally {
      setBackingUp(false);
    }
  };

  const pickFile = async (file: File) => {
    if (reading || importing) return;
    setImportError(null);
    setImportNote(null);
    setPending(null);
    setBackupNote(null);
    setBackupError(null);
    setReading(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const isZip = isZipBytes(buf);
      const data: string | Uint8Array = isZip ? buf : new TextDecoder().decode(buf);
      const preview = await cb.inspectBackupImport(data);
      setPending({ name: file.name, size: file.size, data, preview, mode: 'replace' });
    } catch (err) {
      setImportError(err instanceof Error && err.message ? err.message : COPY.dataImportFailed);
    } finally {
      setReading(false);
    }
  };

  const closeStage = () => {
    setPending(null);
    setBackupNote(null);
    setBackupError(null);
    window.setTimeout(() => chooseRef.current?.focus(), 0);
  };

  const cancelImport = () => {
    if (importing) return;
    closeStage();
  };

  const confirmImport = () => {
    if (!pending || importing) return;
    const { data, mode } = pending;
    setImporting(true);
    setImportError(null);
    setImportNote(null);
    // 先让「正在导入」状态渲染出来，再执行异步解析与写入
    window.setTimeout(() => {
      void (async () => {
        try {
          const res = await cb.importData(data, mode);
          if (res.ok) {
            const base =
              mode === 'merge'
                ? dataMergedLabel(res.notes, res.skipped ?? 0)
                : dataImportedLabel(res.notes, {
                    knowledgeBases: res.knowledgeBases ?? 0,
                    documents: res.documents ?? 0,
                  });
            const extra = dataRestoredImagesLabel(res.restoredImages ?? 0, res.missingImages ?? 0);
            setImportNote(extra ? `${base} ${extra}` : base);
            closeStage();
          } else {
            setImportError(res.message || COPY.dataImportFailed);
          }
        } catch {
          setImportError(COPY.dataImportFailed);
        } finally {
          setImporting(false);
        }
      })();
    }, 0);
  };

  const lastExportDetail = dataLastExportDetail(lastExport);

  return (
    <SettingsGroup label={COPY.dataBackupGroup} footnote={COPY.dataBackupFootnote}>
      <SettingsRow title={COPY.dataExportTitle} desc={COPY.dataExportDesc}>
        <button type="button" className="btn btn-line btn-sm" disabled={exporting} onClick={() => void exportData()}>
          {exporting && <IconSync size={14} className="sync-spin" />}
          {exporting ? COPY.dataExporting : COPY.dataExportButton}
        </button>
      </SettingsRow>

      <div className="settings-data-pack">
        <label className="settings-pack-option">
          <input type="checkbox" checked={includeProgress} onChange={(e) => setIncludeProgress(e.target.checked)} />
          <span>{COPY.dataExportIncludeProgress}</span>
        </label>
        <p className="settings-data-pack-title">{dataPackCounts(summary.notes, summary.attachments)}</p>
        <div className="settings-pack-chips" role="list" aria-label={COPY.dataPackLabel}>
          <span role="listitem" className="settings-pack-chip">
            {COPY.dataPackJson}
          </span>
          <span role="listitem" className="settings-pack-chip">
            {COPY.dataPackMarkdown}
          </span>
          <span role="listitem" className="settings-pack-chip">
            {COPY.dataPackDocs}
          </span>
          {includeProgress && (
            <span role="listitem" className="settings-pack-chip">
              {COPY.dataPackProgress}
            </span>
          )}
          <span role="listitem" className="settings-pack-chip">
            {COPY.dataPackManifest}
          </span>
          {summary.trashed > 0 && (
            <span role="listitem" className="settings-pack-chip tabular">
              {dataPackTrashChip(summary.trashed)}
            </span>
          )}
        </div>
        <p className="settings-pack-time tabular" aria-live="polite">
          {dataLastExportLabel(lastExport?.at ?? null, now)}
          {lastExportDetail && <span className="settings-pack-file">{lastExportDetail}</span>}
        </p>
      </div>

      {(exportNote || exportError) && (
        <div className="settings-form-foot">
          {exportNote && (
            <p className="settings-form-note" role="status">
              {exportNote}
            </p>
          )}
          {exportError && (
            <p className="settings-form-error" role="alert">
              {exportError}
            </p>
          )}
        </div>
      )}

      <SettingsRow
        title={COPY.dataImportTitle}
        desc={COPY.dataImportDesc}
        drop={{
          onFile: (file) => void pickFile(file),
          disabled: reading || importing,
          hint: TRANSFER_COPY.backupDropHint,
        }}
      >
        <button
          ref={chooseRef}
          type="button"
          className="btn btn-line btn-sm"
          disabled={reading || importing}
          onClick={() => fileRef.current?.click()}
        >
          {reading && <IconSync size={14} className="sync-spin" />}
          {reading ? COPY.dataImportReading : COPY.dataImportButton}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,application/zip,.json,.zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void pickFile(file);
          }}
        />
      </SettingsRow>

      {pending && (
        <BackupImportStage
          fileName={pending.name}
          fileSize={pending.size}
          preview={pending.preview}
          localNotes={summary.notes + summary.trashed}
          localImages={summary.attachments}
          mode={pending.mode}
          onMode={(mode) => setPending((prev) => (prev ? { ...prev, mode } : prev))}
          importing={importing}
          backingUp={backingUp}
          backupNote={backupNote}
          backupError={backupError}
          confirmRef={confirmRef}
          onConfirm={confirmImport}
          onBackupFirst={() => void backupFirst()}
          onCancel={cancelImport}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            cancelImport();
          }}
        />
      )}

      {(importNote || importError) && (
        <div className="settings-form-foot">
          {importNote && (
            <p className="settings-form-note" role="status">
              {importNote}
            </p>
          )}
          {importError && (
            <p className="settings-form-error" role="alert">
              {importError}
            </p>
          )}
        </div>
      )}

      <FlomoImportPanel onPreview={cb.previewFlomoImport} onCommit={cb.importFlomo} />
    </SettingsGroup>
  );
}
