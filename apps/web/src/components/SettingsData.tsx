/** 设置 · 数据：导出 / 导入 / flomo 迁移与本地存储清理 */
import { useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import type { SettingsCallbacks } from '../types.ts';
import { FlomoImportPanel } from './FlomoImportPanel.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  cb: SettingsCallbacks;
  /** 已连接云端账号：清空本地数据可重新拉取；否则是唯一的本地副本，需要更强的确认提示 */
  cloud: boolean;
}

export function SettingsData({ cb, cloud }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await cb.exportData();
    } finally {
      setExporting(false);
    }
  };

  const importFile = async (file: File) => {
    setImportError(null);
    setImporting(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
      const data = isZip ? buf : new TextDecoder().decode(buf);
      if (!window.confirm(COPY.confirmImport)) return;
      cb.importData(data);
    } catch {
      setImportError(COPY.settingsActionFailed);
    } finally {
      setImporting(false);
    }
  };

  const clearLocal = () => {
    const message = cloud ? COPY.confirmClearLocal : COPY.confirmClearLocalOnly;
    if (window.confirm(message)) cb.clearLocal();
  };

  return (
    <>
      <SettingsGroup label={COPY.dataBackupGroup}>
        <SettingsRow title={COPY.dataExportTitle} desc={COPY.dataExportDesc}>
          <button
            type="button"
            className="btn btn-line btn-sm"
            disabled={exporting}
            onClick={() => void exportData()}
          >
            {exporting ? COPY.syncWorking : COPY.dataExportButton}
          </button>
        </SettingsRow>
        <SettingsRow title={COPY.dataImportTitle} desc={COPY.dataImportDesc}>
          <button
            type="button"
            className="btn btn-line btn-sm"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
          >
            {importing ? COPY.syncWorking : COPY.dataImportButton}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,application/zip,.json,.zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importFile(file);
            }}
          />
        </SettingsRow>
        {importError && (
          <div className="settings-form-foot">
            <p className="settings-form-error" role="alert">
              {importError}
            </p>
          </div>
        )}
        <FlomoImportPanel onPreview={cb.previewFlomoImport} onCommit={cb.importFlomo} />
      </SettingsGroup>

      <SettingsGroup label={COPY.dataStorageGroup}>
        <SettingsRow title={COPY.dataImageCacheTitle} desc={COPY.dataClearCacheDesc}>
          <button type="button" className="btn btn-line btn-sm" onClick={cb.clearImageCache}>
            {COPY.storageClearCache}
          </button>
        </SettingsRow>
        <SettingsRow danger title={COPY.dataLocalTitle} desc={cloud ? COPY.dataClearLocalDesc : COPY.dataClearLocalDescLocal}>
          <button type="button" className="btn btn-danger btn-sm" onClick={clearLocal}>
            {cloud ? COPY.clearLocal : COPY.clearLocalOnly}
          </button>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
