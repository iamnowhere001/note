/** 设置 · 同步与设备：云端逻辑备份状态、最近备份日期与手动备份；恢复文件提示贴在同一张卡底部 */
import type { ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { cloudBackupCountLabel, syncAgoLabel } from '../../design/settingsCopy.ts';
import { useNow } from '../../hooks/useNow.ts';
import type { SyncUiState } from '../../types.ts';
import { IconArchive, IconSync } from '../icons/Icon.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  sync: SyncUiState;
  onBackup: () => void;
  /** 卡片底部的「备一份恢复文件」行（用户点过「不用了」后不传） */
  recovery?: ReactNode;
}

export function SyncBackupPanel({ sync, onBackup, recovery }: Props) {
  const now = useNow();
  const latest = sync.backups[0];
  const desc = latest
    ? `${COPY.cloudBackupLast}${latest.date}${cloudBackupCountLabel(sync.backups.length)}`
    : sync.lastBackupAt
      ? `${COPY.cloudBackupLast}${syncAgoLabel(sync.lastBackupAt, now)}`
      : COPY.cloudBackupNever;

  return (
    <SettingsGroup label={COPY.syncBackupGroup}>
      <SettingsRow
        title={COPY.cloudBackup}
        desc={
          <>
            <span>{desc}</span>
            {sync.backups.length > 0 && (
              <span className="settings-backup-chips" role="list">
                {sync.backups.slice(0, 4).map((b) => (
                  <span key={b.date} className="settings-backup-chip" role="listitem">
                    <IconArchive size={12} />
                    {b.date}
                  </span>
                ))}
                {sync.backups.length > 4 && (
                  <span className="settings-backup-more">{`+${sync.backups.length - 4}`}</span>
                )}
              </span>
            )}
          </>
        }
      >
        <button type="button" className="btn btn-line btn-sm" onClick={onBackup} disabled={sync.backupRunning}>
          {sync.backupRunning && <IconSync size={14} className="sync-spin" />}
          {sync.backupRunning ? COPY.backupUploading : COPY.backupNow}
        </button>
      </SettingsRow>
      {recovery}
    </SettingsGroup>
  );
}
