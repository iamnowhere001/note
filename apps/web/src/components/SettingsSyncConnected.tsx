/** 设置 · 同步与设备（已连接）：连接信息、服务器状态、账号、设备会话与云端备份 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DeviceInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { connectionInfoText, formatLatencyMs, isServerOutdated, syncLastLabel } from '../design/settingsCopy.ts';
import { downloadBytes } from '../domain/transfer/export.ts';
import { useNow } from '../hooks/useNow.ts';
import { useServerHealth } from '../hooks/useServerHealth.ts';
import type { SettingsCallbacks, SyncUiState } from '../types.ts';
import { IconCheck, IconCopy, IconLink, IconShield, IconSync } from './Icon.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';
import { SyncBackupPanel } from './SyncBackupPanel.tsx';
import { SyncDevicesPanel } from './SyncDevicesPanel.tsx';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
}

/** 账号状态行：独立时钟只重渲染这一行 */
function AccountStatus({ syncing, lastSyncAt, pending }: { syncing: boolean; lastSyncAt: number | null; pending: number }) {
  const now = useNow();
  return (
    <span className="settings-account-status tabular" aria-live="polite">
      {syncing && <IconSync size={13} className="sync-spin" />}
      <span>{syncing ? COPY.syncSyncing : syncLastLabel(lastSyncAt, now)}</span>
      {pending > 0 && <span className="settings-pending">{`${pending}${COPY.pendingSuffix}`}</span>}
    </span>
  );
}

export function ConnectedSync({ sync, cb, desktop }: Props) {
  const serverUrl = sync.baseUrl || (typeof window === 'undefined' ? '' : window.location.origin);
  const host = serverUrl.replace(/^https?:\/\//, '') || '—';
  const { health, checking, recheck } = useServerHealth(serverUrl);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [devicesLoading, setDevicesLoading] = useState(sync.devices.length === 0);
  const [deviceError, setDeviceError] = useState(false);
  const [nudgeHidden, setNudgeHidden] = useState(() => {
    try {
      return localStorage.getItem('note.backupNudgeDismissed') === '1';
    } catch {
      return false;
    }
  });
  const [nudgeError, setNudgeError] = useState<string | null>(null);
  const exportNudgeBackup = async () => {
    setNudgeError(null);
    try {
      const res = await cbRef.current.exportData();
      if (!res.ok) setNudgeError(res.message);
    } catch {
      setNudgeError(COPY.dataExportFailed);
    }
  };
  const copyTimer = useRef<number | null>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;

  const refreshDevices = useCallback(() => {
    setDeviceError(false);
    setDevicesLoading(true);
    void cbRef.current
      .refreshDevices()
      .catch(() => setDeviceError(true))
      .finally(() => setDevicesLoading(false));
  }, []);

  const revokeDevice = useCallback(async (device: DeviceInfo): Promise<boolean> => {
    setDeviceError(false);
    try {
      const ok = await cbRef.current.revokeDevice(device.id);
      if (!ok) setDeviceError(true);
      return ok;
    } catch {
      setDeviceError(true);
      return false;
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    cbRef.current.refreshBackups();
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, [refreshDevices]);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(serverUrl);
      setCopiedUrl(true);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // 剪贴板不可用：下方地址仍可手动选中复制
    }
  };

  const saveConnFile = () => {
    const text = connectionInfoText(serverUrl, sync.email ?? '', health.protocol ?? 1, health.version);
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

  const serverOutdated = isServerOutdated(health.version, __NOTE_VERSION__);
  const healthOk = health.status === 'ok';
  const outdated = serverOutdated || sync.protocolTooOld;
  const statusPill = healthOk ? (outdated ? COPY.connStatusOld : COPY.connStatusOn) : health.status === 'checking' ? COPY.connStatusChecking : COPY.connStatusFail;
  const dotClass = healthOk ? (outdated ? ' is-warn' : ' is-ok') : health.status === 'fail' ? ' is-fail' : ' is-checking';
  const detailParts: string[] = [];
  if (healthOk && health.version) detailParts.push(`版本 ${health.version}`);
  if (healthOk && health.protocol !== undefined) detailParts.push(`协议 v${health.protocol}`);
  if (healthOk && health.latencyMs !== undefined) {
    const latency = formatLatencyMs(health.latencyMs);
    if (latency) detailParts.push(latency);
  }
  if (healthOk) detailParts.push(COPY.serverPlan);
  const serverDesc = healthOk
    ? detailParts.join(' · ')
    : health.message ?? (health.status === 'checking' ? COPY.syncConnecting : COPY.syncOffline);
  const email = sync.email ?? '';
  const initial = email.slice(0, 1).toUpperCase();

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
        <SettingsRow className="is-mobile-stack" title={COPY.connInfoTitle} desc={COPY.connInfoDesc}>
          <div className="settings-deploy-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void copyUrl()}>
              {copiedUrl ? <IconCheck size={14} /> : <IconCopy size={14} />}
              {copiedUrl ? COPY.deployCopied : COPY.connCopyUrl}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={saveConnFile}>
              {COPY.connSaveFile}
            </button>
          </div>
          <span className="sr-only" aria-live="polite">
            {copiedUrl ? COPY.deployCopied : ''}
          </span>
        </SettingsRow>
        <SettingsRow
          stack
          title={
            <span className="settings-url-wrap">
              <code className="settings-url">{serverUrl}</code>
              <a className="settings-url-open" href={serverUrl} target="_blank" rel="noreferrer">
                <IconLink size={13} />
                {COPY.connOpen}
              </a>
            </span>
          }
        />
      </SettingsGroup>

      {!nudgeHidden && (
        <div className="settings-nudge">
          <span className="settings-nudge-icon" aria-hidden="true">
            <IconShield size={16} />
          </span>
          <div className="settings-nudge-body">
            <p className="settings-deploy-title">{COPY.nudgeTitle}</p>
            <p className="settings-footnote">{COPY.nudgeDesc}</p>
            <div className="settings-deploy-actions">
              <button type="button" className="btn btn-line btn-sm" onClick={() => void exportNudgeBackup()}>
                {COPY.nudgeExport}
              </button>
              <button type="button" className="btn btn-text btn-sm" onClick={dismissNudge}>
                {COPY.nudgeDismiss}
              </button>
            </div>
            {nudgeError && (
              <p className="settings-form-error" role="alert">
                {nudgeError}
              </p>
            )}
          </div>
        </div>
      )}

      <SettingsGroup label={COPY.serverStatusGroup}>
        <SettingsRow
          className="is-mobile-stack"
          title={
            <span className="settings-server-title">
              <span className={`sync-dot${dotClass}`} aria-hidden="true" />
              <span className="settings-server-host">{host}</span>
            </span>
          }
          desc={serverDesc}
        >
          <span className={`pill${healthOk ? (outdated ? ' is-warn' : '') : ' is-muted'}`} aria-live="polite">
            {statusPill}
          </span>
          <button type="button" className="settings-link" onClick={() => void recheck()} disabled={checking}>
            {checking ? COPY.connStatusChecking : COPY.serverRecheck}
          </button>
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
                <AccountStatus syncing={sync.syncing} lastSyncAt={sync.lastSyncAt} pending={sync.pending} />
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
              {sync.syncing && <IconSync size={14} className="sync-spin" />}
              {sync.syncing ? COPY.syncSyncing : COPY.syncNow}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => void cb.logout()}>
              {desktop ? COPY.desktopDisconnect : COPY.logout}
            </button>
          </div>
        </SettingsRow>
      </SettingsGroup>

      <SyncDevicesPanel
        devices={sync.devices}
        loading={devicesLoading}
        error={deviceError}
        onRefresh={refreshDevices}
        onRevoke={revokeDevice}
      />

      <SyncBackupPanel sync={sync} onBackup={cb.backupNow} />
    </>
  );
}
