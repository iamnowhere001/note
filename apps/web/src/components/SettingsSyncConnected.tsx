/** 设置 · 同步与设备（已连接）：连接信息、服务器状态、账号、设备会话与云端备份 */
import { useEffect, useState } from 'react';
import type { DeviceInfo } from '../api/api.ts';
import { deviceIdOf, fetchHealth } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import {
  connectionInfoText,
  isServerOutdated,
  syncAgoLabel,
  syncLastLabel,
  syncPendingLabel,
  syncRevokeConfirm,
  syncRevokeCurrentConfirm,
} from '../design/settingsCopy.ts';
import { downloadBytes } from '../domain/transfer/export.ts';
import type { SettingsCallbacks, SyncUiState } from '../types.ts';
import { IconMonitor } from './Icon.tsx';
import { SettingsGroup, SettingsLoadError, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
}

export function ConnectedSync({ sync, cb, desktop }: Props) {
  const serverUrl = sync.baseUrl || (typeof window === 'undefined' ? '' : window.location.origin);
  const host = serverUrl.replace(/^https?:\/\//, '') || '—';
  const [health, setHealth] = useState<{ protocol: number; version?: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState(false);
  const currentDeviceId = deviceIdOf();
  const [nudgeHidden, setNudgeHidden] = useState(() => {
    try {
      return localStorage.getItem('note.backupNudgeDismissed') === '1';
    } catch {
      return false;
    }
  });

  const refreshDevices = () => {
    setDevicesLoading(true);
    void cb.refreshDevices().finally(() => setDevicesLoading(false));
  };

  useEffect(() => {
    refreshDevices();
    cb.refreshBackups();
    // 与旧设置页一致：进入已连接视图时拉取一次设备与备份列表
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setNow(Date.now());
  }, [sync.lastSyncAt]);

  useEffect(() => {
    let cancelled = false;
    fetchHealth(serverUrl)
      .then((h) => {
        if (!cancelled && h.ok && h.info) setHealth({ protocol: h.info.protocol, version: h.info.version });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [serverUrl]);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(serverUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // 剪贴板不可用：下方地址仍可手动选中复制
    }
  };

  const saveConnFile = () => {
    const text = connectionInfoText(serverUrl, sync.email ?? '', health?.protocol ?? 1, health?.version);
    downloadBytes(new TextEncoder().encode(text), 'note-connection.txt', 'text/plain;charset=utf-8');
  };

  const dismissNudge = () => {
    try {
      localStorage.setItem('note.backupNudgeDismissed', '1');
    } catch {
      // ignore
    }
    setNudgeHidden(true);
  };

  const revoke = async (device: DeviceInfo, isCurrent: boolean) => {
    if (revokingId) return;
    const message = isCurrent ? syncRevokeCurrentConfirm(device.name) : syncRevokeConfirm(device.name);
    if (!window.confirm(message)) return;
    setDeviceError(false);
    setRevokingId(device.id);
    try {
      const ok = await cb.revokeDevice(device.id);
      if (!ok) setDeviceError(true);
    } catch {
      setDeviceError(true);
    } finally {
      setRevokingId(null);
    }
  };

  const serverOutdated = isServerOutdated(health?.version, __NOTE_VERSION__);
  const email = sync.email ?? '';
  const initial = email.slice(0, 1).toUpperCase();
  const statusLine = sync.syncing ? COPY.syncSyncing : syncLastLabel(sync.lastSyncAt, now);
  const lastBackup = sync.backups[0]
    ? `${COPY.cloudBackupLast}${sync.backups[0].date}`
    : sync.lastBackupAt
      ? `${COPY.cloudBackupLast}${syncAgoLabel(sync.lastBackupAt, now)}`
      : COPY.cloudBackupNever;

  return (
    <>
      {sync.protocolTooOld && (
        <p className="settings-alert" role="alert">
          {COPY.syncOldClient}{' '}
          <button type="button" className="settings-link" onClick={() => window.location.reload()}>
            {COPY.reloadApp}
          </button>
        </p>
      )}

      <SettingsGroup label={COPY.connInfoGroup}>
        <SettingsRow title={COPY.connInfoTitle} desc={COPY.connInfoDesc}>
          <div className="settings-deploy-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void copyUrl()}>
              {copiedUrl ? COPY.deployCopied : COPY.connCopyUrl}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={saveConnFile}>
              {COPY.connSaveFile}
            </button>
          </div>
        </SettingsRow>
        <SettingsRow stack title={<code className="settings-url">{serverUrl}</code>} />
      </SettingsGroup>

      {!nudgeHidden && (
        <div className="settings-deploy">
          <p className="settings-deploy-title settings-nudge-title">{COPY.nudgeTitle}</p>
          <p className="settings-footnote">{COPY.nudgeDesc}</p>
          <div className="settings-deploy-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={() => void cb.exportData()}>
              {COPY.nudgeExport}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={dismissNudge}>
              {COPY.nudgeDismiss}
            </button>
          </div>
        </div>
      )}

      <SettingsGroup label={COPY.serverStatusGroup}>
        <SettingsRow title={host} desc={`${health?.version ? `版本 ${health.version} · ` : ''}${COPY.serverPlan}`}>
          <span className="pill">{sync.protocolTooOld || serverOutdated ? COPY.connStatusOld : COPY.connStatusOn}</span>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup label={COPY.syncAccountGroup}>
        <SettingsRow
          stack
          title={
            <span className="settings-account">
              <span className="settings-avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="min-w-0">
                <span className="settings-account-email">{email}</span>
                <span className="settings-account-status tabular">
                  {statusLine}
                  {syncPendingLabel(sync.pending)}
                </span>
              </span>
            </span>
          }
          desc={
            sync.error ? (
              <span className="settings-inline-error" role="alert">
                {sync.error}
              </span>
            ) : undefined
          }
        >
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={cb.syncNow} disabled={sync.syncing}>
              {sync.syncing ? COPY.syncSyncing : COPY.syncNow}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => void cb.logout()}>
              {desktop ? COPY.desktopDisconnect : COPY.logout}
            </button>
          </div>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup label={COPY.syncDevicesGroup}>
        {deviceError && <SettingsLoadError message={COPY.settingsActionFailed} />}
        {sync.devices.length === 0 ? (
          <div className="settings-empty flex flex-wrap items-center justify-between gap-2">
            <span>{devicesLoading ? COPY.syncDevicesLoading : COPY.syncDevicesEmpty}</span>
            {!devicesLoading && (
              <button type="button" className="settings-link" onClick={refreshDevices}>
                {COPY.settingsRetry}
              </button>
            )}
          </div>
        ) : (
          sync.devices.map((d) => {
            const isCurrent = d.id === currentDeviceId && !d.revoked_at;
            return (
              <SettingsRow
                key={d.id}
                title={
                  <span className={`settings-device${d.revoked_at ? ' is-revoked' : ''}`}>
                    <IconMonitor size={15} className="settings-device-icon" />
                    {d.name}
                    <span className="settings-device-platform">· {d.platform}</span>
                    {isCurrent && <span className="pill">{COPY.syncDeviceCurrent}</span>}
                  </span>
                }
              >
                {d.revoked_at ? (
                  <span className="pill is-muted">{COPY.syncDeviceRevoked}</span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-line btn-sm"
                    disabled={revokingId !== null}
                    onClick={() => void revoke(d, isCurrent)}
                  >
                    {COPY.revokeDevice}
                  </button>
                )}
              </SettingsRow>
            );
          })
        )}
      </SettingsGroup>

      <SettingsGroup label={COPY.syncBackupGroup}>
        <SettingsRow title={COPY.cloudBackup} desc={lastBackup}>
          <button type="button" className="btn btn-line btn-sm" onClick={cb.backupNow} disabled={sync.backupRunning}>
            {sync.backupRunning ? COPY.backupUploading : COPY.backupNow}
          </button>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
