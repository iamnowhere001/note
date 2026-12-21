/** 设置 · 同步与设备：未连接时展示部署/连接向导、服务器登录与初始化 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { fetchAuthParams, fetchHealth, type AuthParams } from '../api/api.ts';
import { claimSetup, fetchSetupStatus, type SetupStatus } from '../api/setupApi.ts';
import { CloudflareDeploy } from './CloudflareDeploy.tsx';
import { normalizeOrigin } from '../api/desktopToken.ts';
import { clearSetupToken, readSetupToken, rememberSetupToken } from '../app/setupLink.ts';
import { syncHasAccount } from '../design/settingsCopy.ts';
import type { SettingsCallbacks, SyncUiState } from '../types.ts';
import { passkeySupported } from '../api/passkey.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';
import { ConnectedSync } from './SettingsSyncConnected.tsx';

const DEPLOY_URL = 'https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
}

export function SettingsSync({ sync, cb, desktop }: Props) {
  if (sync.email) return <ConnectedSync sync={sync} cb={cb} desktop={desktop} />;
  return <ConnectSync sync={sync} cb={cb} desktop={desktop} />;
}

function ConnectSync({ sync, cb, desktop }: { sync: SyncUiState; cb: SettingsCallbacks; desktop: boolean }) {
  const [params, setParams] = useState<AuthParams | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState(() => readSetupToken() ?? '');
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimLink, setClaimLink] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const [showConnect, setShowConnect] = useState(!desktop || !!sync.baseUrl);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testFail, setTestFail] = useState(false);
  const [copied, setCopied] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (!params?.needsSetup) {
      setSetupStatus(null);
      return;
    }
    let cancelled = false;
    fetchSetupStatus(sync.baseUrl)
      .then((s) => {
        if (!cancelled) setSetupStatus(s);
      })
      .catch(() => {
        if (!cancelled) setSetupStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [params?.needsSetup, sync.baseUrl]);

  const claim = async () => {
    setMsg(null);
    setClaiming(true);
    try {
      const res = await claimSetup(sync.baseUrl);
      if (!res.ok) {
        setMsg(res.message);
        return;
      }
      setSetupToken(res.token);
      setClaimLink(res.link);
      rememberSetupToken(res.token);
      setSetupStatus({ needsSetup: true, canClaim: false, mode: 'claimed' });
    } finally {
      setClaiming(false);
    }
  };

  const copyClaimLink = async () => {
    if (!claimLink) return;
    try {
      await navigator.clipboard.writeText(claimLink);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1600);
    } catch {
      // 链接仍显示在下方，可手动复制
    }
  };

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
        setClaimLink(null);
        clearSetupToken();
      }
    } finally {
      setBusy(false);
    }
  };

  const loginWithPasskey = async () => {
    setMsg(null);
    setBusy(true);
    try {
      const err = await cb.loginPasskey();
      if (err) setMsg(err);
      else setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const connect = async (urlOverride?: string) => {
    const origin = normalizeOrigin(urlOverride ?? baseDraft) || (desktop ? '' : window.location.origin);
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
        <p className="settings-footnote">{COPY.deployAfterHint}</p>
        <p className="settings-footnote">{COPY.deployCliHint}</p>
        {desktop && (
          <CloudflareDeploy
            onDeployed={async (res) => {
              setBaseDraft(res.url);
              setSetupToken(res.setupToken);
              rememberSetupToken(res.setupToken);
              setShowConnect(true);
              await connect(res.url);
            }}
          />
        )}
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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void connect();
                    }
                  }}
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
          {ready && params?.needsSetup && (setupStatus !== null || claimLink !== null) && (
            <div className="settings-deploy">
              {setupStatus?.canClaim && (
                <>
                  <p className="settings-footnote">{COPY.setupClaimHint}</p>
                  <div className="settings-deploy-actions">
                    <button type="button" className="btn btn-primary btn-sm" disabled={claiming} onClick={() => void claim()}>
                      {claiming ? COPY.setupClaiming : COPY.setupClaimButton}
                    </button>
                  </div>
                </>
              )}
              {setupStatus?.mode === 'expired' && (
                <p className="settings-alert" role="status">
                  {COPY.setupExpiredHint}
                </p>
              )}
              {setupStatus?.mode === 'claimed' && !claimLink && <p className="settings-footnote">{COPY.setupClaimedHint}</p>}
              {claimLink && (
                <>
                  <p className="settings-footnote">{COPY.setupClaimedHint}</p>
                  <p className="settings-footnote">{COPY.setupLinkLabel}</p>
                  <code className="settings-url">{claimLink}</code>
                  <div className="settings-deploy-actions">
                    <button type="button" className="btn btn-line btn-sm" onClick={() => void copyClaimLink()}>
                      {linkCopied ? COPY.setupLinkCopied : COPY.setupLinkCopy}
                    </button>
                  </div>
                </>
              )}
            </div>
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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') passwordRef.current?.focus();
                  }}
                />
              </SettingsRow>
              <SettingsRow stack title={COPY.loginPassword}>
                <input
                  ref={passwordRef}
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
          {!needsSetup && params !== null && passkeySupported() && (
            <SettingsGroup label={COPY.passkeyLoginGroup}>
              <SettingsRow title={COPY.passkeyLoginTitle} desc={COPY.passkeyLoginDesc}>
                <button type="button" className="btn btn-line btn-sm" disabled={busy} onClick={() => void loginWithPasskey()}>
                  {COPY.passkeyLoginButton}
                </button>
              </SettingsRow>
            </SettingsGroup>
          )}
        </>
      )}
    </>
  );
}
