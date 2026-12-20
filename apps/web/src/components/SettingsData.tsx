/** 设置 · 数据：导出 / 导入 / flomo 迁移与本地存储清理 */
import { useRef } from 'react';
import { COPY } from '../design/copy.ts';
import type { SettingsCallbacks } from '../types.ts';
import { FlomoImportPanel } from './FlomoImportPanel.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

export function SettingsData({ cb }: { cb: SettingsCallbacks }) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <SettingsGroup label={COPY.dataBackupGroup}>
        <SettingsRow title={COPY.dataExportTitle} desc={COPY.dataExportDesc}>
          <button type="button" className="btn btn-line btn-sm" onClick={cb.exportData}>
            {COPY.dataExportButton}
          </button>
        </SettingsRow>
        <SettingsRow title={COPY.dataImportTitle} desc={COPY.dataImportDesc}>
          <button type="button" className="btn btn-line btn-sm" onClick={() => fileRef.current?.click()}>
            {COPY.dataImportButton}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,application/zip,.json,.zip"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const buf = new Uint8Array(await file.arrayBuffer());
              const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
              const data = isZip ? buf : new TextDecoder().decode(buf);
              if (!window.confirm(COPY.confirmImport)) return;
              cb.importData(data);
            }}
          />
        </SettingsRow>
        <FlomoImportPanel onPreview={cb.previewFlomoImport} onCommit={cb.importFlomo} />
      </SettingsGroup>

      <SettingsGroup label={COPY.dataStorageGroup}>
        <SettingsRow title={COPY.dataImageCacheTitle} desc={COPY.dataClearCacheDesc}>
          <button type="button" className="btn btn-line btn-sm" onClick={cb.clearImageCache}>
            {COPY.storageClearCache}
          </button>
        </SettingsRow>
        <SettingsRow danger title={COPY.dataLocalTitle} desc={COPY.dataClearLocalDesc}>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              if (window.confirm(COPY.confirmClearLocal)) cb.clearLocal();
            }}
          >
            {COPY.clearLocal}
          </button>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
