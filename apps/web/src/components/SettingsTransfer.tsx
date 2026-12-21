/** 设置 · 导入导出：导出概况与结果、导入前确认、flomo 迁移 */
import { useEffect, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import {
  dataExportedFile,
  dataImportedLabel,
  dataLastExportLabel,
  dataPackCounts,
  formatStorageBytes,
} from '../design/settingsCopy.ts';
import { readLastExportAt } from '../domain/transfer/exportStamp.ts';
import { useNow } from '../hooks/useNow.ts';
import type { DataSummary, SettingsCallbacks } from '../types.ts';
import { IconArchive, IconSync } from './Icon.tsx';
import { FlomoImportPanel } from './FlomoImportPanel.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  cb: SettingsCallbacks;
  summary: DataSummary;
}

interface PendingImport {
  name: string;
  size: number;
  isZip: boolean;
  data: string | Uint8Array;
}

function isZipBytes(buf: Uint8Array): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

export function SettingsTransfer({ cb, summary }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const now = useNow(30_000);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportAt, setLastExportAt] = useState<number | null>(() => readLastExportAt());
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // 文件选好后把焦点交给「确认导入」，键盘与读屏用户可直接确认或 Esc 取消
  useEffect(() => {
    if (pending) confirmRef.current?.focus();
  }, [pending]);

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    setExportNote(null);
    setExportError(null);
    try {
      const res = await cb.exportData();
      if (res.ok) {
        setLastExportAt(Date.now());
        setExportNote(dataExportedFile(res.filename));
      } else {
        setExportError(res.message || COPY.dataExportFailed);
      }
    } catch {
      setExportError(COPY.dataExportFailed);
    } finally {
      setExporting(false);
    }
  };

  const pickFile = async (file: File) => {
    setImportError(null);
    setImportNote(null);
    setPending(null);
    setReading(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const isZip = isZipBytes(buf);
      setPending({
        name: file.name,
        size: file.size,
        isZip,
        data: isZip ? buf : new TextDecoder().decode(buf),
      });
    } catch {
      setImportError(COPY.dataImportReadFailed);
    } finally {
      setReading(false);
    }
  };

  const closeStage = () => {
    setPending(null);
    window.setTimeout(() => chooseRef.current?.focus(), 0);
  };

  const cancelImport = () => {
    if (importing) return;
    closeStage();
  };

  const confirmImport = () => {
    if (!pending || importing) return;
    setImporting(true);
    setImportError(null);
    setImportNote(null);
    const data = pending.data;
    // 先让「正在导入」状态渲染出来，再执行同步的解析与写入
    window.setTimeout(() => {
      try {
        const res = cb.importData(data);
        if (res.ok) {
          setImportNote(dataImportedLabel(res.notes));
          closeStage();
        } else {
          setImportError(res.message || COPY.dataImportFailed);
        }
      } catch {
        setImportError(COPY.dataImportFailed);
      } finally {
        setImporting(false);
      }
    }, 0);
  };

  return (
    <SettingsGroup label={COPY.dataBackupGroup} footnote={COPY.dataBackupFootnote}>
      <SettingsRow title={COPY.dataExportTitle} desc={COPY.dataExportDesc}>
        <button type="button" className="btn btn-line btn-sm" disabled={exporting} onClick={() => void exportData()}>
          {exporting && <IconSync size={14} className="sync-spin" />}
          {exporting ? COPY.dataExporting : COPY.dataExportButton}
        </button>
      </SettingsRow>

      <div className="settings-data-pack">
        <p className="settings-data-pack-title">{dataPackCounts(summary.notes, summary.attachments)}</p>
        <div className="settings-pack-chips" role="list" aria-label={COPY.dataPackLabel}>
          <span role="listitem" className="settings-pack-chip">{COPY.dataPackJson}</span>
          <span role="listitem" className="settings-pack-chip">{COPY.dataPackMarkdown}</span>
          <span role="listitem" className="settings-pack-chip">{COPY.dataPackManifest}</span>
        </div>
        <p className="settings-pack-time tabular" aria-live="polite">{dataLastExportLabel(lastExportAt, now)}</p>
      </div>

      {(exportNote || exportError) && (
        <div className="settings-form-foot">
          {exportNote && <p className="settings-form-note" role="status">{exportNote}</p>}
          {exportError && <p className="settings-form-error" role="alert">{exportError}</p>}
        </div>
      )}

      <SettingsRow title={COPY.dataImportTitle} desc={COPY.dataImportDesc}>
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
        <div
          className="settings-import-stage"
          role="region"
          aria-label={COPY.dataImportFileLabel}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            cancelImport();
          }}
        >
          <div className="settings-import-file">
            <span className="settings-import-badge" aria-hidden="true">
              <IconArchive size={15} />
            </span>
            <div className="min-w-0">
              <p className="settings-import-name">{pending.name}</p>
              <p className="settings-import-meta tabular">
                {formatStorageBytes(pending.size)} · {pending.isZip ? COPY.dataImportFormatZip : COPY.dataImportFormatJson}
              </p>
            </div>
          </div>
          <p className="settings-import-warn">{COPY.confirmImport}</p>
          <div className="settings-deploy-actions">
            <button ref={confirmRef} type="button" className="btn btn-danger btn-sm" disabled={importing} onClick={confirmImport}>
              {importing && <IconSync size={14} className="sync-spin" />}
              {importing ? COPY.dataImporting : COPY.dataImportConfirm}
            </button>
            <button type="button" className="btn btn-text btn-sm" disabled={importing} onClick={cancelImport}>
              {COPY.cancel}
            </button>
          </div>
        </div>
      )}

      {(importNote || importError) && (
        <div className="settings-form-foot">
          {importNote && <p className="settings-form-note" role="status">{importNote}</p>}
          {importError && <p className="settings-form-error" role="alert">{importError}</p>}
        </div>
      )}

      <FlomoImportPanel onPreview={cb.previewFlomoImport} onCommit={cb.importFlomo} />
    </SettingsGroup>
  );
}