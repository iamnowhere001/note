/** 设置 · 账号与安全：个人 API Token 管理（M7-03）：生成（明文只显示一次）、列表、撤销 */
import { useState } from 'react';
import { createApiToken, fetchApiTokens, revokeApiToken, type ApiTokenInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { apiTokenLastUsed, apiTokenRevokeConfirm } from '../design/settingsCopy.ts';
import { dateKey } from '../domain/notes/view.ts';
import { useSettingsList } from '../hooks/useSettingsList.ts';
import { SettingsGroup, SettingsLoadError, SettingsRow } from './SettingsPrimitives.tsx';

export function ApiTokensPanel({ baseUrl }: { baseUrl: string }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { items: tokens, status, reload } = useSettingsList<ApiTokenInfo>(baseUrl, fetchApiTokens);

  const create = async () => {
    const clean = name.trim();
    if (clean.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await createApiToken(baseUrl, clean);
      if (!res.ok || !res.token) {
        setError(res.message ?? COPY.settingsActionFailed);
        return;
      }
      setFresh(res.token);
      setName('');
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (token: ApiTokenInfo) => {
    if (busy) return;
    if (!window.confirm(apiTokenRevokeConfirm(token.name))) return;
    setError(null);
    setBusy(true);
    try {
      const ok = await revokeApiToken(baseUrl, token.id);
      if (!ok) setError(COPY.settingsActionFailed);
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
    } finally {
      setBusy(false);
    }
  };

  const copyFresh = async () => {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError(COPY.settingsActionFailed);
    }
  };

  return (
    <SettingsGroup label={COPY.apiTokensGroup} footnote={COPY.apiTokenHint}>
      <SettingsRow stack title={COPY.apiTokensDesc}>
        <div className="settings-inline-form">
          <input
            className="field min-w-0 flex-1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={COPY.apiTokenNamePlaceholder}
            aria-label={COPY.apiTokenNameLabel}
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create();
            }}
          />
          <button type="button" className="btn btn-primary btn-sm shrink-0" disabled={busy || name.trim().length === 0} onClick={() => void create()}>
            {COPY.apiTokenCreate}
          </button>
        </div>
      </SettingsRow>
      {fresh && (
        <SettingsRow stack title={COPY.apiTokenCreatedOnce}>
          <div className="settings-inline-form">
            <input className="field min-w-0 flex-1 font-mono text-xs" value={fresh} readOnly aria-label={COPY.apiTokenCreatedOnce} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-line btn-sm shrink-0" onClick={() => void copyFresh()}>
              {copied ? COPY.apiTokenCopied : COPY.apiTokenCopy}
            </button>
          </div>
        </SettingsRow>
      )}
      {error && <SettingsLoadError message={error} />}
      {status === 'failed' && (
        <SettingsLoadError message={COPY.settingsLoadFailed} retryLabel={COPY.settingsRetry} onRetry={reload} />
      )}
      {status === 'loading' && tokens.length === 0 ? (
        <div className="settings-empty">{COPY.syncWorking}</div>
      ) : tokens.length === 0 ? (
        status === 'failed' ? null : <div className="settings-empty">{COPY.apiTokenEmpty}</div>
      ) : (
        tokens.map((t) => (
          <SettingsRow
            key={t.id}
            title={<span className={t.revokedAt ? 'settings-device is-revoked' : 'settings-device'}>{t.name}</span>}
            desc={`${apiTokenLastUsed(t.lastUsedAt, t.lastUsedAt === null ? '' : dateKey(t.lastUsedAt))} · 创建于 ${dateKey(t.createdAt)}`}
          >
            {t.revokedAt ? (
              <span className="pill is-muted">{COPY.apiTokenRevoked}</span>
            ) : (
              <button
                type="button"
                className="btn btn-line btn-sm"
                disabled={busy}
                onClick={() => void revoke(t)}
              >
                {COPY.apiTokenRevoke}
              </button>
            )}
          </SettingsRow>
        ))
      )}
    </SettingsGroup>
  );
}
