/** 设置 · 同步（未登录）：登录 / 创建 note 账号为主路径；连接链接、服务地址与自助部署收进可展开的连接设置 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { fetchHealth, MIN_PASSWORD_LENGTH, type HealthInfo } from '../api/api.ts';
import { CloudflareDeploy } from './CloudflareDeploy.tsx';
import { normalizeOrigin } from '../api/desktopToken.ts';
import { passkeySupported } from '../api/passkey.ts';
import type { SettingsCallbacks, SyncUiState } from '../types.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

const DEPLOY_URL = 'https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
}

export function ConnectSync({ sync, cb, desktop }: Props) {
  const sameOrigin = desktop ? '' : window.location.origin;
  const effectiveBase = sync.baseUrl || sameOrigin;
  const [server, setServer] = useState<HealthInfo | null>(null);
  const [checking, setChecking] = useState(Boolean(effectiveBase));
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pairText, setPairText] = useState('');
  const [pairBusy, setPairBusy] = useState(false);
  const [pairMsg, setPairMsg] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  const probe = useCallback(async (target: string) => {
    if (!target) return;
    setChecking(true);
    setProbeMsg(null);
    const health = await fetchHealth(target);
    setChecking(false);
    if (!health.ok || !health.compatible || !health.info) {
      setServer(null);
      setProbeMsg(health.message ?? COPY.syncOffline);
      setAdvancedOpen(true);
      return;
    }
    setServer(health.info);
  }, []);

  useEffect(() => {
    if (effectiveBase) void probe(effectiveBase);
  }, [effectiveBase, probe]);

  const connectServer = async () => {
    const raw = baseDraft.trim();
    const origin = raw ? normalizeOrigin(raw) : sameOrigin;
    if (!origin) {
      setProbeMsg(COPY.serverAddressNeeded);
      return;
    }
    setBaseDraft(origin);
    if (origin !== sync.baseUrl) {
      cb.setBaseUrl(origin);
      return;
    }
    await probe(origin);
  };

  const submitPair = async () => {
    setPairMsg(null);
    setPairBusy(true);
    try {
      const err = await cb.pairClaim(pairText);
      if (err) setPairMsg(err);
      else setPairText('');
    } finally {
      setPairBusy(false);
    }
  };

  const needsSetup = server?.needsSetup ?? false;
  const submitAuth = async () => {
    setAuthMsg(null);
    if (needsSetup && password.length < MIN_PASSWORD_LENGTH) {
      setAuthMsg(COPY.passwordTooShort);
      return;
    }
    setBusy(true);
    try {
      const err = needsSetup ? await cb.setup(setupToken, email, password) : await cb.login(email, password);
      if (err) setAuthMsg(err);
      else {
        setPassword('');
        setSetupToken('');
      }
    } finally {
      setBusy(false);
    }
  };

  const loginWithPasskey = async () => {
    setAuthMsg(null);
    setBusy(true);
    try {
      const err = await cb.loginPasskey();
      if (err) setAuthMsg(err);
      else setPassword('');
    } finally {
      setBusy(false);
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

  const pairForm = (
    <div className="settings-control-stack">
      <div className="settings-inline-form">
        <input
          className="field min-w-0 flex-1"
          value={pairText}
          onChange={(e) => {
            setPairText(e.target.value);
            setPairMsg(null);
          }}
          placeholder={COPY.syncPairLinkPlaceholder}
          aria-label={COPY.syncPairLinkLabel}
          autoComplete="off"
          spellCheck={false}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && pairText.trim()) void submitPair();
          }}
        />
        <button
          type="button"
          className="btn btn-line btn-sm shrink-0"
          disabled={pairBusy || pairText.trim().length === 0}
          onClick={() => void submitPair()}
        >
          {pairBusy ? COPY.syncPairLinkWorking : COPY.syncPairLinkButton}
        </button>
      </div>
      {pairMsg && (
        <p className="settings-form-error" role="alert">
          {pairMsg}
        </p>
      )}
    </div>
  );

  const addressForm = (
    <SettingsRow stack title={COPY.syncServerAddress} desc={desktop ? COPY.syncDesktopNeedServer : undefined}>
      <div className="settings-inline-form">
        <input
          className="field min-w-0 flex-1"
          value={baseDraft}
          onChange={(e) => setBaseDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void connectServer();
            }
          }}
          placeholder={desktop ? 'https://note.example.workers.dev' : COPY.syncSameOriginPlaceholder}
          inputMode="url"
          aria-label={COPY.syncServerAddress}
        />
        <button type="button" className="btn btn-line btn-sm shrink-0" onClick={() => void connectServer()} disabled={checking}>
          {checking ? COPY.syncConnecting : COPY.connectTestButton}
        </button>
      </div>
      {probeMsg && (
        <p className="settings-form-error" role="alert">
          {probeMsg}
        </p>
      )}
    </SettingsRow>
  );

  const deployPanel = (
    <div className="settings-deploy">
      <p className="settings-deploy-title">{COPY.deployTitle}</p>
      <p className="settings-footnote">{COPY.deployDesc}</p>
      <div className="settings-deploy-actions">
        <a className="btn btn-line btn-sm" href={DEPLOY_URL} target="_blank" rel="noreferrer">
          {COPY.deployButton}
        </a>
        <button type="button" className="btn btn-text btn-sm" onClick={() => void copyCommand()}>
          {copied ? COPY.deployCopied : COPY.deployCopy}
        </button>
      </div>
      <p className="settings-footnote">{COPY.deployAfterHint}</p>
      <p className="settings-footnote">{COPY.deployCliHint}</p>
      <CloudflareDeploy
        onDeployed={async (res) => {
          setBaseDraft(res.url);
          if (res.setupToken) setSetupToken(res.setupToken);
          cb.setBaseUrl(res.url);
          await probe(res.url);
        }}
      />
    </div>
  );

  // 桌面端首次打开：还没有同步服务地址，先填地址或粘贴另一台设备的连接链接
  if (!effectiveBase) {
    return (
      <>
        <SettingsGroup label={COPY.syncLoginGroup} footnote={COPY.syncLoginDesc}>
          {addressForm}
        </SettingsGroup>
        <details className="settings-advanced">
          <summary>{COPY.syncPairDisclosureSummary}</summary>
          <div className="settings-advanced-body">
            <SettingsGroup label={COPY.syncPairLinkLabel}>
              <SettingsRow stack title={COPY.syncPairDesc}>
                {pairForm}
              </SettingsRow>
            </SettingsGroup>
          </div>
        </details>
        {desktop && (
          <details className="settings-advanced">
            <summary>{COPY.syncDeployDisclosureSummary}</summary>
            <div className="settings-advanced-body">{deployPanel}</div>
          </details>
        )}
      </>
    );
  }

  if (!server && checking) {
    return (
      <p className="settings-loading" role="status">
        {COPY.syncConnecting}
      </p>
    );
  }

  if (!server) {
    return (
      <>
        <SettingsGroup label={COPY.syncLoginGroup}>
          <SettingsRow title={COPY.syncOffline}>
            <button type="button" className="btn btn-line btn-sm" onClick={() => void probe(effectiveBase)} disabled={checking}>
              {checking ? COPY.syncConnecting : COPY.settingsRetry}
            </button>
          </SettingsRow>
        </SettingsGroup>
        <details className="settings-advanced" open={advancedOpen} onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}>
          <summary>{COPY.syncLoginAdvancedSummary}</summary>
          <div className="settings-advanced-body">
            <SettingsGroup label={COPY.syncServerSection}>{addressForm}</SettingsGroup>
            <SettingsGroup label={COPY.syncPairLinkLabel}>
              <SettingsRow stack title={COPY.syncPairDesc}>
                {pairForm}
              </SettingsRow>
            </SettingsGroup>
          </div>
        </details>
      </>
    );
  }

  return (
    <>
      <SettingsGroup label={needsSetup ? COPY.syncSetupGroup : COPY.syncLoginGroup}>
        <SettingsRow stack title={COPY.loginEmail}>
          <input
            className="field"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            autoComplete="username"
            placeholder="you@example.com"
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
            aria-describedby={authMsg ? 'sync-auth-msg' : undefined}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitAuth();
            }}
          />
        </SettingsRow>
        <div className="settings-form-foot">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || email.trim().length === 0 || password.length < (needsSetup ? MIN_PASSWORD_LENGTH : 1)}
            onClick={() => void submitAuth()}
          >
            {busy ? COPY.syncWorking : needsSetup ? COPY.setupButton : COPY.loginButton}
          </button>
          {authMsg && (
            <p id="sync-auth-msg" className="settings-form-error" role="alert">
              {authMsg}
            </p>
          )}
          {!authMsg && needsSetup && password.length > 0 && password.length < MIN_PASSWORD_LENGTH && (
            <p className="settings-form-error" role="alert">
              {COPY.passwordTooShort}
            </p>
          )}
        </div>
        {needsSetup && (
          <details className="settings-disclosure-inline">
            <summary>{COPY.setupTokenSummary}</summary>
            <div className="settings-disclosure-inner">
              <input
                className="field"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                placeholder={COPY.setupTokenOptionalLabel}
                autoComplete="off"
                aria-label={COPY.setupTokenOptionalLabel}
              />
              <p className="settings-footnote">{COPY.setupTokenOptionalHint}</p>
            </div>
          </details>
        )}
      </SettingsGroup>
      <p className="settings-footnote">{needsSetup ? COPY.syncSetupDesc : COPY.syncLoginDesc}</p>

      {!needsSetup && passkeySupported() && (
        <SettingsGroup label={COPY.passkeyLoginGroup}>
          <SettingsRow title={COPY.passkeyLoginTitle} desc={COPY.passkeyLoginDesc}>
            <button type="button" className="btn btn-line btn-sm" disabled={busy} onClick={() => void loginWithPasskey()}>
              {COPY.passkeyLoginButton}
            </button>
          </SettingsRow>
        </SettingsGroup>
      )}

      <details className="settings-advanced">
        <summary>{COPY.syncLoginAdvancedSummary}</summary>
        <div className="settings-advanced-body">
          <SettingsGroup label={COPY.syncServerSection}>{addressForm}</SettingsGroup>
          <SettingsGroup label={COPY.syncPairLinkLabel}>
            <SettingsRow stack title={COPY.syncPairDesc}>
              {pairForm}
            </SettingsRow>
          </SettingsGroup>
          {desktop && deployPanel}
        </div>
      </details>
    </>
  );
}