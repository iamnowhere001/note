import { useState } from 'react';
import { CF_TOKEN_URL, deployViaCloudflare, type CfDeployResult } from '../../api/cloudflareDeploy.ts';
import { COPY } from '../../design/copy.ts';

/** 路线 B：桌面端用 Cloudflare API 令牌在应用内一键部署（只建 D1 + Worker，不绑卡） */
export function CloudflareDeploy({ onDeployed }: { onDeployed: (res: CfDeployResult) => Promise<void> | void }) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [fail, setFail] = useState(false);

  const run = async () => {
    if (!token.trim() || busy) return;
    setBusy(true);
    setFail(false);
    setMsg(COPY.cfDeploying);
    try {
      const res = await deployViaCloudflare(token);
      setToken('');
      setMsg(COPY.cfDeployDone);
      await onDeployed(res);
    } catch (err) {
      setFail(true);
      setMsg(typeof err === 'string' ? err : err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="settings-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {COPY.cfDeployToggle}
      </button>
      {open && (
        <div className="settings-deploy">
          <p className="settings-footnote">{COPY.cfDeployHint}</p>
          <div className="settings-deploy-actions">
            <a className="btn btn-line btn-sm" href={CF_TOKEN_URL} target="_blank" rel="noreferrer">
              {COPY.cfDeployOpenToken}
            </a>
          </div>
          <div className="settings-inline-form">
            <input
              className="field min-w-0 flex-1"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={COPY.cfTokenPlaceholder}
              aria-label={COPY.cfTokenPlaceholder}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" className="btn btn-primary btn-sm" disabled={!token.trim() || busy} onClick={() => void run()}>
              {busy ? COPY.cfDeployingButton : COPY.cfDeployButton}
            </button>
          </div>
          {msg && (
            <p className={fail ? 'settings-alert' : 'settings-footnote'} role={fail ? 'alert' : 'status'}>
              {msg}
            </p>
          )}
          <p className="settings-footnote">{COPY.cfDeployPrivacy}</p>
        </div>
      )}
    </>
  );
}
