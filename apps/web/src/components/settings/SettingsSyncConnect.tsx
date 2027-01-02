/** 设置 · 同步（未登录）：登录 / 创建 note 账号为主路径；连接链接、服务地址与自助部署收进可展开的连接设置 */
import { useCallback, useEffect, useState } from 'react';
import { copyText, readClipboardText } from '../../app/clipboard.ts';
import { parsePairLink } from '../../app/pairLink.ts';
import { COPY } from '../../design/copy.ts';
import { syncExpiredNotice } from '../../design/syncCopy.ts';
import { fetchHealth, type HealthInfo } from '../../api/api.ts';
import { isOfficialDemoUrl } from '../../api/officialDemo.ts';
import { CloudflareDeploy } from './CloudflareDeploy.tsx';
import { normalizeOrigin } from '../../api/desktopToken.ts';
import type { SettingsCallbacks, SyncUiState } from '../../types.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';
import { SettingsSyncLoginForm } from './SettingsSyncLoginForm.tsx';

const DEPLOY_URL = 'https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
  android: boolean;
}

export function ConnectSync({ sync, cb, desktop, android }: Props) {
  const sameOrigin = desktop ? '' : window.location.origin;
  const effectiveBase = sync.baseUrl || sameOrigin;
  // 桌面客户端专属文案（一键部署 / 填服务地址提示）：Android 壳里 store 虽为桌面库，仍按手机处理
  const desktopClient = desktop && !android;
  const [server, setServer] = useState<HealthInfo | null>(null);
  const [checking, setChecking] = useState(Boolean(effectiveBase));
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pairText, setPairText] = useState('');
  const [pairBusy, setPairBusy] = useState(false);
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pairMsg, setPairMsg] = useState<string | null>(null);
  const [setupToken, setSetupToken] = useState('');
  const [copied, setCopied] = useState(false);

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

  const submitPair = async (input: string = pairText) => {
    const text = input.trim();
    if (!text) return;
    setPairMsg(null);
    setPairBusy(true);
    try {
      const err = await cb.pairClaim(text);
      if (err) setPairMsg(err);
      else setPairText('');
    } finally {
      setPairBusy(false);
    }
  };

  const connectServer = async () => {
    const raw = baseDraft.trim();
    // 地址框里粘贴了整条连接链接：直接按配对登录，不当作服务器地址去探测（M197-01）
    if (raw && parsePairLink(raw)) {
      setPairText(raw);
      await submitPair(raw);
      return;
    }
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

  /** Android 主路径：一键读取剪贴板里的连接链接并直接配对（M197-01） */
  const pastePair = async () => {
    setPairMsg(null);
    setPasteBusy(true);
    try {
      const text = (await readClipboardText())?.trim() ?? '';
      if (!text) {
        setPairMsg(COPY.syncPairClipboardEmpty);
        return;
      }
      setPairText(text);
      await submitPair(text);
    } finally {
      setPasteBusy(false);
    }
  };

  const needsSetup = server?.needsSetup ?? false;

  const copyCommand = async () => {
    // 剪贴板不可用时命令已显示在上方提示里
    if (!(await copyText('pnpm selfhost'))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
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
        {!android && (
          <button
            type="button"
            className="btn btn-line btn-sm shrink-0"
            disabled={pairBusy || pairText.trim().length === 0}
            onClick={() => void submitPair()}
          >
            {pairBusy ? COPY.syncPairLinkWorking : COPY.syncPairLinkButton}
          </button>
        )}
      </div>
      {android && (
        <div className="settings-pair-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={pasteBusy || pairBusy}
            onClick={() => void pastePair()}
          >
            {pasteBusy ? COPY.syncPairPasting : COPY.syncPairPaste}
          </button>
          <button
            type="button"
            className="btn btn-line btn-sm"
            disabled={pairBusy || pasteBusy || pairText.trim().length === 0}
            onClick={() => void submitPair()}
          >
            {pairBusy ? COPY.syncPairLinkWorking : COPY.syncPairLinkButton}
          </button>
        </div>
      )}
      {pairMsg && (
        <p className="settings-form-error" role="alert">
          {pairMsg}
        </p>
      )}
    </div>
  );

  const addressForm = (
    <SettingsRow stack title={COPY.syncServerAddress} desc={desktopClient ? COPY.syncDesktopNeedServer : undefined}>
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
          placeholder={desktopClient ? 'https://note.example.workers.dev' : COPY.syncSameOriginPlaceholder}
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

  const demoNotice = isOfficialDemoUrl(effectiveBase) ? (
    <p className="settings-footnote settings-demo-note" role="note">
      {COPY.syncDemoSiteNotice}
    </p>
  ) : null;

  // 桌面端首次打开：还没有同步服务地址，先填地址或粘贴另一台设备的连接链接
  if (!effectiveBase) {
    // Android 手机：以「粘贴连接链接」为主路径，服务器地址与登录收进二级折叠（M197-01）
    if (android) {
      return (
        <>
          {demoNotice}
          {sync.sessionExpired && (
            <p className="settings-alert" role="alert">
              {syncExpiredNotice(sync.pending)}
            </p>
          )}
          <SettingsGroup label={COPY.syncPairAndroidGroup}>
            <SettingsRow stack title={COPY.syncPairAndroidTitle} desc={COPY.syncPairAndroidDesc}>
              {pairForm}
            </SettingsRow>
          </SettingsGroup>
          <details className="settings-advanced">
            <summary>{COPY.syncMobileServerSummary}</summary>
            <div className="settings-advanced-body">
              <SettingsGroup label={COPY.syncServerSection}>{addressForm}</SettingsGroup>
            </div>
          </details>
        </>
      );
    }
    return (
      <>
        {demoNotice}
        <SettingsGroup label={COPY.syncLoginGroup} note={COPY.syncLoginDesc}>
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
        {desktopClient && (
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
      <>
        {demoNotice}
        <p className="settings-loading" role="status">
          {COPY.syncConnecting}
        </p>
      </>
    );
  }

  if (!server) {
    return (
      <>
        {demoNotice}
        {sync.sessionExpired && (
          <p className="settings-alert" role="alert">
            {syncExpiredNotice(sync.pending)}
          </p>
        )}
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
      {demoNotice}
      {sync.sessionExpired && (
        <p className="settings-alert" role="alert">
          {syncExpiredNotice(sync.pending)}
        </p>
      )}
      <SettingsSyncLoginForm
        needsSetup={needsSetup}
        setupToken={setupToken}
        onSetupTokenChange={setSetupToken}
        onSetup={cb.setup}
        onLogin={cb.login}
      />

      <details className="settings-advanced">
        <summary>{COPY.syncLoginAdvancedSummary}</summary>
        <div className="settings-advanced-body">
          <SettingsGroup label={COPY.syncServerSection}>{addressForm}</SettingsGroup>
          <SettingsGroup label={COPY.syncPairLinkLabel}>
            <SettingsRow stack title={COPY.syncPairDesc}>
              {pairForm}
            </SettingsRow>
          </SettingsGroup>
          {desktopClient && deployPanel}
        </div>
      </details>
    </>
  );
}