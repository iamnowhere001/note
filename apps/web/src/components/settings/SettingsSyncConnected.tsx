/** 设置 · 同步（已登录）：云同步总开关 → 账号卡 → 设备（分组头添加新设备 + 登录设备列表）→ 云端备份（含恢复文件提示）→ 服务器状态 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { copyText } from '../../app/clipboard.ts';
import { startPairLink, type DeviceInfo } from '../../api/api.ts';
import { COPY } from '../../design/copy.ts';
import {
  connectionInfoText,
  formatLatencyMs,
  isServerOutdated,
  syncLastLabel,
  syncProgressLabel,
} from '../../design/settingsCopy.ts';
import {
  PAIR_REGENERATE_NOTE,
  pairRemainingLabel,
  serverStackLabel,
  serverVersionLabel,
  syncDevicesGroupLabel,
} from '../../design/settingsSyncViewCopy.ts';
import { downloadBytes } from '../../domain/transfer/download.ts';
import { useNow } from '../../hooks/useNow.ts';
import { useServerHealth } from '../../hooks/useServerHealth.ts';
import type { SettingsCallbacks, SyncUiState } from '../../types.ts';
import { IconCheck, IconCopy, IconShield, IconSync } from '../icons/Icon.tsx';
import { IconPlus } from '../icons/IconDocs.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';
import { SyncBackupPanel } from './SyncBackupPanel.tsx';
import { SyncSpaceRow } from './SyncSpaceRow.tsx';
import { SyncDevicesPanel } from './SyncDevicesPanel.tsx';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
  onOpenAccount?: () => void;
}

interface PairLinkState {
  link: string;
  expiresAt: number;
}

/** 账号状态行：独立时钟只重渲染这一行；同步中显示进度（已推 / 剩余），同步中不再显示过期的待同步徽标 */
function AccountStatus({
  syncing,
  lastSyncAt,
  pending,
  progress,
}: {
  syncing: boolean;
  lastSyncAt: number | null;
  pending: number;
  progress: SyncUiState['progress'];
}) {
  const now = useNow();
  return (
    <span className="settings-account-status tabular" aria-live="polite">
      {syncing && <IconSync size={12} className="sync-spin" />}
      <span>
        {syncing
          ? syncProgressLabel(progress?.pushed ?? 0, progress?.remaining ?? 0, progress)
          : syncLastLabel(lastSyncAt, now)}
      </span>
      {!syncing && pending > 0 && <span className="settings-pending">{`${pending}${COPY.pendingSuffix}`}</span>}
    </span>
  );
}

export function ConnectedSync({ sync, cb, desktop, onOpenAccount }: Props) {
  const serverUrl = sync.baseUrl || (typeof window === 'undefined' ? '' : window.location.origin);
  const host = serverUrl.replace(/^https?:\/\//, '') || '—';
  const { health, checking, recheck } = useServerHealth(serverUrl);
  const now = useNow();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [devicesLoading, setDevicesLoading] = useState(sync.devices.length === 0);
  const [deviceError, setDeviceError] = useState(false);
  const [pair, setPair] = useState<PairLinkState | null>(null);
  const [pairBusy, setPairBusy] = useState(false);
  const [pairErr, setPairErr] = useState<string | null>(null);
  const [pairCopied, setPairCopied] = useState(false);
  const [nudgeHidden, setNudgeHidden] = useState(() => {
    try {
      return localStorage.getItem('note.backupNudgeDismissed') === '1';
    } catch {
      return false;
    }
  });
  const [nudgeError, setNudgeError] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;

  const exportNudgeBackup = async () => {
    setNudgeError(null);
    try {
      const res = await cbRef.current.exportData();
      if (!res.ok) setNudgeError(res.message);
    } catch {
      setNudgeError(COPY.dataExportFailed);
    }
  };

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
    // 剪贴板不可用：地址仍显示在笔记标题中，可手动选中复制
    if (!(await copyText(serverUrl))) return;
    setCopiedUrl(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedUrl(false), 1600);
  };

  const saveConnFile = () => {
    const text = connectionInfoText(serverUrl, sync.email ?? '', health.protocol ?? 3, health.version);
    downloadBytes(new TextEncoder().encode(text), 'note-connection.txt', 'text/plain;charset=utf-8');
  };

  const createPair = async () => {
    setPairErr(null);
    setPairBusy(true);
    try {
      const res = await startPairLink(serverUrl);
      if (!res.ok || !res.link || res.expiresAt === undefined) {
        setPairErr(res.retryAfter !== undefined ? COPY.syncPairRateLimited : (res.message ?? COPY.syncPairFail));
        return;
      }
      setPair({ link: res.link, expiresAt: res.expiresAt });
      setPairCopied(false);
    } catch {
      setPairErr(COPY.syncPairFail);
    } finally {
      setPairBusy(false);
    }
  };

  const copyPair = async () => {
    if (!pair) return;
    // 链接仍显示在下方，可手动复制
    if (!(await copyText(pair.link))) return;
    setPairCopied(true);
    window.setTimeout(() => setPairCopied(false), 1600);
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
  const statusPill = healthOk
    ? outdated
      ? COPY.connStatusOld
      : COPY.connStatusOn
    : health.status === 'checking'
      ? COPY.connStatusChecking
      : COPY.connStatusFail;
  const dotClass = healthOk
    ? outdated
      ? ' is-warn'
      : ' is-ok'
    : health.status === 'fail'
      ? ' is-fail'
      : ' is-checking';
  const detailParts: string[] = [];
  if (healthOk) {
    detailParts.push(serverStackLabel(health.runtime, health.region));
    if (health.version) detailParts.push(serverVersionLabel(health.version));
    if (health.latencyMs !== undefined) {
      const latency = formatLatencyMs(health.latencyMs);
      if (latency) detailParts.push(latency);
    }
  }
  const serverDesc = healthOk
    ? detailParts.join(' · ')
    : (health.message ?? (health.status === 'checking' ? COPY.syncConnecting : COPY.syncOffline));
  const email = sync.email ?? '';
  const initial = email.slice(0, 1).toUpperCase();
  const accountTone = sync.error
    ? 'error'
    : sync.syncing
      ? 'syncing'
      : sync.pending > 0
        ? 'pending'
        : sync.lastSyncAt !== null
          ? 'ok'
          : 'idle';
  const pairExpired = pair !== null && pair.expiresAt <= now;

  const addDeviceAction = (
    <button type="button" className="settings-head-link" onClick={() => void createPair()} disabled={pairBusy}>
      {pairBusy ? <IconSync size={12} className="sync-spin" /> : <IconPlus size={14} />}
      {pairBusy ? COPY.syncAddDeviceWorking : COPY.syncAddDevice}
    </button>
  );

  const pairBanner =
    pairErr || pair ? (
      <div className="settings-sync-pair">
        {pairErr && (
          <p className="settings-form-error" role="alert">
            {pairErr}
          </p>
        )}
        {pair && (
          <>
            <div className="settings-sync-pair-head">
              <p className="settings-sync-pair-title">{COPY.syncPairTitle}</p>
              <button type="button" className="btn btn-line btn-sm" onClick={() => void copyPair()}>
                {pairCopied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                {pairCopied ? COPY.syncPairCopied : COPY.syncPairCopy}
              </button>
            </div>
            <p className="settings-sync-pair-desc">{COPY.syncPairDesc}</p>
            <code className="settings-url">{pair.link}</code>
            <p className="settings-sync-pair-note">
              {pairRemainingLabel(pair.expiresAt, now)}
              {pairExpired ? '' : PAIR_REGENERATE_NOTE}
            </p>
          </>
        )}
      </div>
    ) : null;

  const recoveryNode = nudgeHidden ? undefined : (
    <div className="settings-recovery">
      <span className="settings-recovery-icon" aria-hidden="true">
        <IconShield size={16} />
      </span>
      <div className="settings-recovery-main">
        <p className="settings-recovery-title">{COPY.nudgeTitle}</p>
        <p className="settings-recovery-desc">{COPY.nudgeDesc}</p>
        {nudgeError && (
          <p className="settings-form-error" role="alert">
            {nudgeError}
          </p>
        )}
      </div>
      <div className="settings-recovery-actions">
        <button type="button" className="btn btn-line btn-sm" onClick={() => void exportNudgeBackup()}>
          {COPY.nudgeExport}
        </button>
        <button type="button" className="btn btn-text btn-sm" onClick={dismissNudge}>
          {COPY.nudgeDismiss}
        </button>
      </div>
    </div>
  );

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

      <SettingsGroup label={COPY.syncAccountGroup} note={COPY.syncSafetyNote}>
        <SettingsRow
          stack
          className="settings-account-row"
          title={
            <span className="settings-account">
              <span className="settings-avatar" aria-hidden="true">
                {initial}
                <span className={`settings-avatar-dot is-${accountTone}`} />
              </span>
              <span className="min-w-0">
                <span className="settings-account-email">{email}</span>
                <AccountStatus
                  syncing={sync.syncing}
                  lastSyncAt={sync.lastSyncAt}
                  pending={sync.pending}
                  progress={sync.progress}
                />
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
          <div className="settings-account-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={cb.syncNow} disabled={sync.syncing}>
              {sync.syncing && <IconSync size={14} className="sync-spin" />}
              {sync.syncing ? COPY.syncSyncing : COPY.syncNow}
            </button>
            {onOpenAccount && (
              <button type="button" className="btn btn-line btn-sm" onClick={onOpenAccount}>
                {COPY.syncAccountManage}
              </button>
            )}
            <button type="button" className="btn btn-text btn-sm" onClick={() => void cb.logout()}>
              {desktop ? COPY.desktopDisconnect : COPY.logout}
            </button>
          </div>
        </SettingsRow>
      </SettingsGroup>

      <div id="settings-sync-devices" className="settings-anchor">
        <SyncDevicesPanel
          label={syncDevicesGroupLabel(sync.devices.length)}
          devices={sync.devices}
          loading={devicesLoading}
          error={deviceError}
          onRefresh={refreshDevices}
          onRevoke={revokeDevice}
          extraAction={addDeviceAction}
          banner={pairBanner}
        />
      </div>

      <div id="settings-sync-backup" className="settings-anchor">
        <SyncBackupPanel sync={sync} onBackup={cb.backupNow} recovery={recoveryNode} />
      </div>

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
        <SyncSpaceRow serverUrl={serverUrl} />
        <SettingsRow stack title={COPY.connInfoTitle} desc={COPY.connInfoDesc}>
          <div className="settings-deploy-actions">
            <button type="button" className="btn btn-line btn-sm" onClick={() => void copyUrl()}>
              {copiedUrl ? <IconCheck size={14} /> : <IconCopy size={14} />}
              {copiedUrl ? COPY.deployCopied : COPY.connCopyUrl}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={saveConnFile}>
              {COPY.connSaveFile}
            </button>
          </div>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
