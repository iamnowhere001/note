/** 设置 · 同步与设备（未连接）：部署主推、粘贴一次性配对链接、填写服务器地址后登录或初始化 */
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
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testFail, setTestFail] = useState(false);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const [pairText, setPairText] = useState('');
  const [pairBusy, setPairBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const baseRef = useRef(effectiveBase);
  baseRef.current = effectiveBase;

  const probe = useCallback(async (target: string, quiet = false) => {
    if (!target) {
      if (!quiet) {
        setTestFail(true);
        setTestMsg(COPY.serverAddressNeeded);
      }
      return;
    }
    setTesting(true);
    if (!quiet) {
      setTestFail(false);
      setTestMsg(COPY.syncConnecting);
    }
    const health = await fetchHealth(target);
    setTesting(false);
    if (!health.ok || !health.compatible || !health.info) {
      setServer(null);
      setTestFail(true);
      setTestMsg(health.message ?? COPY.syncOffline);
      return;
    }
    setTestFail(false);
    setTestMsg(null);
    setServer(health.info);
  }, []);

  useEffect(() => {
    if (effectiveBase) void probe(effectiveBase, true);
    // 只在服务器地址变化时探测一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveBase]);

  const connectServer = async (urlOverride?: string) => {
    const raw = (urlOverride ?? baseDraft).trim();
    const origin = raw ? normalizeOrigin(raw) : desktop ? '' : window.location.origin;
    if (!origin) {
      setTestFail(true);
      setTestMsg(COPY.serverAddressNeeded);
      return;
    }
    setBaseDraft(origin);
    if (origin !== sync.baseUrl) cb.setBaseUrl(origin);
    baseRef.current = origin;
    await probe(origin);
  };

  const submitPair = async () => {
    setMsg(null);
    setPairBusy(true);
    try {
      const err = await cb.pairClaim(pairText);
      if (err) setMsg(err);
      else setPairText('');
    } finally {
      setPairBusy(false);
    }
  };

  const needsSetup = server?.needsSetup ?? false;
  const submitAuth = async () => {
    setMsg(null);
    if (needsSetup && password.length < MIN_PASSWORD_LENGTH) {
      setMsg(COPY.passwordTooShort);
      return;
    }
    setBusy(true);
    try {
      const err = needsSetup ? await cb.setup(setupToken, email, password) : await cb.login(email, password);
      if (err) setMsg(err);
      else {
        setPassword('');
        setSetupToken('');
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

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText('pnpm selfhost');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // 剪贴板不可用时命令已显示在上方提示里
    }
  };

  const footnote = needsSetup ? COPY.syncSetupDesc : COPY.syncLoginDesc;

  return (
    <>
      {desktop && !sync.baseUrl && (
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
          <CloudflareDeploy
            onDeployed={async (res) => {
              setBaseDraft(res.url);
              if (res.setupToken) setSetupToken(res.setupToken);
              cb.setBaseUrl(res.url);
              baseRef.current = res.url;
              await probe(res.url);
            }}
          />
        </div>
      )}

      <SettingsGroup label={COPY.syncPairLinkLabel}>
        <SettingsRow stack title={COPY.syncPairLinkLabel} desc={COPY.syncPairDesc}>
          <div className="settings-inline-form">
            <input
              className="field min-w-0 flex-1"
              value={pairText}
              onChange={(e) => {
                setPairText(e.target.value);
                setMsg(null);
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
              className="btn btn-primary btn-sm shrink-0"
              disabled={pairBusy || pairText.trim().length === 0}
              onClick={() => void submitPair()}
            >
              {pairBusy ? COPY.syncPairLinkWorking : COPY.syncPairLinkButton}
            </button>
          </div>
          {msg && (
            <p className="settings-form-error" role="alert">
              {msg}
            </p>
          )}
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup
        label={COPY.syncServerSection}
        footnote={desktop ? COPY.syncDesktopNeedServer : undefined}
      >
        <SettingsRow stack title={COPY.syncServerAddress}>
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
            <button type="button" className="btn btn-line shrink-0" onClick={() => void connectServer()} disabled={testing}>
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

      {server && (
        <SettingsGroup label={needsSetup ? COPY.syncSetupGroup : COPY.syncLoginGroup} footnote={footnote}>
          {needsSetup && (
            <SettingsRow stack title={COPY.setupTokenOptionalLabel} desc={COPY.setupTokenOptionalHint}>
              <input
                className="field"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                placeholder={COPY.setupTokenOptionalLabel}
                autoComplete="off"
                aria-label={COPY.setupTokenOptionalLabel}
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
            {needsSetup && password.length > 0 && password.length < MIN_PASSWORD_LENGTH && (
              <p className="settings-form-error" role="alert">
                {COPY.passwordTooShort}
              </p>
            )}
          </div>
        </SettingsGroup>
      )}

      {server && !needsSetup && passkeySupported() && (
        <SettingsGroup label={COPY.passkeyLoginGroup}>
          <SettingsRow title={COPY.passkeyLoginTitle} desc={COPY.passkeyLoginDesc}>
            <button type="button" className="btn btn-line btn-sm" disabled={busy} onClick={() => void loginWithPasskey()}>
              {COPY.passkeyLoginButton}
            </button>
          </SettingsRow>
        </SettingsGroup>
      )}
    </>
  );
}