/** 设置 · 同步与设备：本地模式说明、账号状态、设备会话、云端备份与服务器登录 */
import { useCallback, useEffect, useState } from 'react';
import { COPY } from '../copy.ts';
import { fetchAuthParams, fetchHealth, type AuthParams } from '../api.ts';
import { normalizeOrigin } from '../desktopToken.ts';
import { syncAgoLabel, syncHasAccount, syncLastLabel, syncPendingLabel, syncRevokeConfirm } from '../settingsCopy.ts';
import type { SettingsCallbacks, SyncUiState } from '../types.ts';
import { IconMonitor } from './Icon.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

const DEPLOY_URL = 'https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note/tree/main/deploy';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
}

export function SettingsSync({ sync, cb, desktop }: Props) {
  if (sync.email) return <ConnectedSync sync={sync} cb={cb} desktop={desktop} />;
  return <ConnectSync sync={sync} cb={cb} desktop={desktop} />;
}

function ConnectedSync({ sync, cb, desktop }: { sync: SyncUiState; cb: SettingsCallbacks; desktop: boolean }) {
  useEffect(() => {
    cb.refreshDevices();
    cb.refreshBackups();
    // 与旧设置页一致：进入已连接视图时拉取一次设备与备份列表
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const now = Date.now();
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
          {COPY.syncOldClient}
        </p>
      )}

      {desktop && (
        <SettingsGroup label={COPY.syncServerGroup}>
          <SettingsRow title={COPY.syncServerCurrent} desc={sync.baseUrl || '—'} />
        </SettingsGroup>
      )}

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
              {COPY.syncNow}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => void cb.logout()}>
              {desktop ? COPY.desktopDisconnect : COPY.logout}
            </button>
          </div>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup label={COPY.syncDevicesGroup}>
        {sync.devices.length === 0 ? (
          <div className="settings-empty">{COPY.syncDevicesEmpty}</div>
        ) : (
          sync.devices.map((d) => (
            <SettingsRow
              key={d.id}
              title={
                <span className={`settings-device${d.revoked_at ? ' is-revoked' : ''}`}>
                  <IconMonitor size={15} className="settings-device-icon" />
                  {d.name}
                  <span className="settings-device-platform">· {d.platform}</span>
                </span>
              }
            >
              {d.revoked_at ? (
                <span className="pill is-muted">{COPY.syncDeviceRevoked}</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-line btn-sm"
                  onClick={() => {
                    if (window.confirm(syncRevokeConfirm(d.name))) void cb.revokeDevice(d.id);
                  }}
                >
                  {COPY.revokeDevice}
                </button>
              )}
            </SettingsRow>
          ))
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

function ConnectSync({ sync, cb, desktop }: { sync: SyncUiState; cb: SettingsCallbacks; desktop: boolean }) {
  const [params, setParams] = useState<AuthParams | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const [showConnect, setShowConnect] = useState(!desktop || !!sync.baseUrl);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testFail, setTestFail] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadParams = useCallback(() => {
    if (desktop && !sync.baseUrl) {
      setParams(null);
      setReady(true);
      return;
    }
    if (!navigator.onLine) {
      setParams(null);
      setReady(true);
      return;
    }
    setReady(false);
    fetchAuthParams(sync.baseUrl)
      .then((p) => {
        setParams(p);
        setReady(true);
      })
      .catch(() => {
        setParams(null);
        setReady(true);
      });
  }, [sync.baseUrl, desktop]);

  useEffect(() => {
    loadParams();
  }, [loadParams]);

  const submitAuth = async () => {
    setMsg(null);
    if (params?.needsSetup && password.length < 12) {
      setMsg(COPY.passwordTooShort);
      return;
    }
    setBusy(true);
    try {
      const err = params?.needsSetup
        ? await cb.setup(setupToken, email, password)
        : await cb.login(email, password);
      if (err) setMsg(err);
      else {
        setPassword('');
        setSetupToken('');
      }
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    const origin = normalizeOrigin(baseDraft) || (desktop ? '' : window.location.origin);
    if (!origin) {
      setTestFail(true);
      setTestMsg(COPY.serverAddressNeeded);
      return;
    }
    setTesting(true);
    setTestFail(false);
    setTestMsg(COPY.syncConnecting);
    const health = await fetchHealth(origin);
    setTesting(false);
    if (!health.ok || !health.compatible) {
      setTestFail(true);
      setTestMsg(health.message ?? COPY.syncOffline);
      return;
    }
    setTestMsg(`${COPY.connectOk}${health.info?.name ?? 'note'}${health.info?.needsSetup ? COPY.connectNeedsSetup : ''}`);
    if (origin !== sync.baseUrl) {
      setBaseDraft(origin);
      setMsg(null);
      setParams(null);
      setReady(false);
      cb.setBaseUrl(origin);
    } else {
      loadParams();
    }
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText('pnpm selfhost');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 剪贴板不可用时命令已显示在上方提示里
    }
  };

  const needsSetup = params?.needsSetup ?? false;
  const footnote = needsSetup
    ? `${COPY.syncSetupDesc}\n${COPY.setupPasswordHint}`
    : params?.email
      ? syncHasAccount(params.email)
      : COPY.syncLoginDesc;

  return (
    <>
      <SettingsGroup label={COPY.syncCloudGroup}>
        <SettingsRow title={COPY.syncCloudTitle} desc={COPY.syncCloudDesc}>
          <span className="pill">{COPY.syncBetaPill}</span>
        </SettingsRow>
      </SettingsGroup>
      <p className="settings-footnote">{COPY.syncBetaNote}</p>
      <div className="settings-deploy">
        <p className="settings-deploy-title">{COPY.deployTitle}</p>
        <p className="settings-footnote">{COPY.deployDesc}</p>
        <div className="settings-deploy-actions">
          <a className="btn btn-primary btn-sm" href={DEPLOY_URL} target="_blank" rel="noreferrer">
            {COPY.deployButton}
          </a>
          <button type="button" className="btn btn-line btn-sm" onClick={() => void copyCommand()}>
            {copied ? COPY.deployCopied : COPY.deployCopy}
          </button>
        </div>
        <p className="settings-footnote">{COPY.deployCliHint}</p>
        <button
          type="button"
          className="settings-link"
          aria-expanded={showConnect}
          onClick={() => setShowConnect((v) => !v)}
        >
          {COPY.connectExisting}
        </button>
      </div>

      {showConnect && (
        <>
          <SettingsGroup label={COPY.syncServerGroup} footnote={COPY.syncDesktopNeedServer}>
            <SettingsRow stack title={COPY.syncServerAddress}>
              <div className="settings-inline-form">
                <input
                  className="field min-w-0 flex-1"
                  value={baseDraft}
                  onChange={(e) => setBaseDraft(e.target.value)}
                  placeholder="https://note.example.workers.dev"
                  inputMode="url"
                  aria-label={COPY.syncServerAddress}
                />
                <button type="button" className="btn btn-line" onClick={() => void connect()} disabled={testing}>
                  {testing ? COPY.syncConnecting : COPY.connectTestButton}
                </button>
              </div>
            </SettingsRow>
          </SettingsGroup>
          {testMsg && (
            <p className={testFail ? 'settings-alert' : 'settings-footnote'} role={testFail ? 'alert' : 'status'}>
              {testMsg}
            </p>
          )}
          {!ready ? (
            <p className="settings-loading">{COPY.syncConnecting}</p>
          ) : params === null ? (
            <p className="settings-alert" role="status">
              {COPY.syncOffline}
            </p>
          ) : (
        <SettingsGroup label={needsSetup ? COPY.syncSetupGroup : COPY.syncLoginGroup} footnote={footnote}>
          {needsSetup && (
            <SettingsRow stack title={COPY.setupTokenLabel}>
              <input
                className="field"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                autoComplete="off"
                aria-label={COPY.setupTokenLabel}
              />
            </SettingsRow>
          )}
          <SettingsRow stack title={COPY.loginEmail}>
            <input
              className="field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="username"
              placeholder={params.email ?? 'you@example.com'}
              aria-label={COPY.loginEmail}
            />
          </SettingsRow>
          <SettingsRow stack title={COPY.loginPassword}>
            <input
              className="field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              aria-label={COPY.loginPassword}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void submitAuth();
              }}
            />
          </SettingsRow>
          <div className="settings-form-foot">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || email.trim().length === 0 || password.length < (needsSetup ? 12 : 1)}
              onClick={() => void submitAuth()}
            >
              {busy ? COPY.syncWorking : needsSetup ? COPY.setupButton : COPY.loginButton}
            </button>
            {msg && (
              <p className="settings-form-error" role="alert">
                {msg}
              </p>
            )}
          </div>
        </SettingsGroup>
          )}
        </>
      )}
    </>
  );
}
