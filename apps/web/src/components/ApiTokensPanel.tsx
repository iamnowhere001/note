/** 设置 · 账号与安全：个人 API Token 管理（M7-03）：生成（明文只显示一次）、列表、撤销 */
import { useEffect, useRef, useState } from 'react';
import { createApiToken, fetchApiTokens, revokeApiToken, type ApiTokenInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { ACCOUNT_COPY, accountLastUsed } from '../design/accountSecurityCopy.ts';
import { apiTokenRevokeConfirm } from '../design/settingsCopy.ts';
import { dateKey } from '../domain/notes/view.ts';
import { useInlineConfirm } from '../hooks/useInlineConfirm.ts';
import { useNow } from '../hooks/useNow.ts';
import { useSettingsList } from '../hooks/useSettingsList.ts';
import { IconCheck, IconCopy, IconKey, IconSync } from './Icon.tsx';
import { SettingsGroup, SettingsInlineConfirm, SettingsLoadError, SettingsRow, SettingsSkeleton } from './SettingsPrimitives.tsx';

export function ApiTokensPanel({ baseUrl }: { baseUrl: string }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyHint, setCopyHint] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const nameRef = useRef<HTMLInputElement>(null);
  const freshRef = useRef<HTMLInputElement>(null);
  const copyTimer = useRef<number | null>(null);
  const now = useNow();
  const { items: tokens, setItems, status, reload } = useSettingsList<ApiTokenInfo>(baseUrl, fetchApiTokens);

  // 新 Token 生成后立即聚焦并全选，Cmd/Ctrl+C 即可复制；卸载时清理「已复制」计时器
  useEffect(() => {
    if (!fresh) return;
    freshRef.current?.focus();
    freshRef.current?.select();
  }, [fresh]);
  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const create = async () => {
    const clean = name.trim();
    if (clean.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    setCopyHint(null);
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
    if (revokingId !== null) return;
    setError(null);
    setRevokingId(token.id);
    try {
      const ok = await revokeApiToken(baseUrl, token.id);
      if (!ok) {
        setError(COPY.settingsActionFailed);
        cancel(token.id);
        return;
      }
      setItems((list) => list.map((it) => (it.id === token.id ? { ...it, revokedAt: Date.now() } : it)));
      close();
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
      cancel(token.id);
    } finally {
      setRevokingId(null);
    }
  };

  const copyFresh = async () => {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh);
      setCopied(true);
      setCopyHint(null);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      freshRef.current?.focus();
      freshRef.current?.select();
      setCopyHint(ACCOUNT_COPY.apiTokenCopyFailed);
    }
  };

  const dismissFresh = () => {
    setFresh(null);
    setCopied(false);
    setCopyHint(null);
    nameRef.current?.focus();
  };

  return (
    <SettingsGroup label={COPY.apiTokensGroup} footnote={COPY.apiTokenHint}>
      <SettingsRow stack title={COPY.apiTokensDesc}>
        <div className="settings-inline-form">
          <input
            ref={nameRef}
            className="field min-w-0 flex-1"
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            placeholder={COPY.apiTokenNamePlaceholder}
            aria-label={COPY.apiTokenNameLabel}
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void create();
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm shrink-0"
            disabled={busy || name.trim().length === 0}
            aria-busy={busy}
            onClick={() => void create()}
          >
            {busy && <IconSync size={14} className="sync-spin" />}
            {busy ? ACCOUNT_COPY.apiTokenCreating : COPY.apiTokenCreate}
          </button>
        </div>
      </SettingsRow>
      {fresh && (
        <div className="settings-fresh animate-in" role="status">
          <p className="settings-fresh-title">{COPY.apiTokenCreatedOnce}</p>
          <input
            ref={freshRef}
            className="field font-mono text-xs"
            value={fresh}
            readOnly
            spellCheck={false}
            autoComplete="off"
            aria-label={COPY.apiTokenCreatedOnce}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="settings-deploy-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void copyFresh()}>
              {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
              {copied ? COPY.apiTokenCopied : COPY.apiTokenCopy}
            </button>
            <button type="button" className="btn btn-text btn-sm" onClick={dismissFresh}>
              {ACCOUNT_COPY.apiTokenSaved}
            </button>
          </div>
          {copyHint && (
            <p className="settings-form-note" role="status">
              {copyHint}
            </p>
          )}
        </div>
      )}
      {error && <SettingsLoadError message={error} />}
      {status === 'failed' && (
        <SettingsLoadError message={COPY.settingsLoadFailed} retryLabel={COPY.settingsRetry} onRetry={reload} />
      )}
      {status === 'loading' && tokens.length === 0 ? (
        <SettingsSkeleton label={ACCOUNT_COPY.apiTokenLoading} />
      ) : tokens.length === 0 ? (
        status === 'failed' ? null : <div className="settings-empty">{COPY.apiTokenEmpty}</div>
      ) : (
        tokens.map((t) => {
          const confirming = confirmId === t.id;
          const revoking = revokingId === t.id;
          return (
            <SettingsRow
              key={t.id}
              stack={confirming}
              title={
                <span className={`settings-device${t.revokedAt ? ' is-revoked' : ''}`}>
                  <span className="settings-device-badge" aria-hidden="true">
                    <IconKey size={15} />
                  </span>
                  <span className="settings-device-name">{t.name}</span>
                </span>
              }
              desc={`${accountLastUsed(t.lastUsedAt, now)} · 创建于 ${dateKey(t.createdAt)}`}
            >
              {t.revokedAt ? (
                <span className="pill is-muted">{COPY.apiTokenRevoked}</span>
              ) : confirming ? (
                <SettingsInlineConfirm
                  text={apiTokenRevokeConfirm(t.name)}
                  confirmLabel={ACCOUNT_COPY.apiTokenRevokeConfirm}
                  busyLabel={ACCOUNT_COPY.apiTokenRevoking}
                  busy={revoking}
                  onConfirm={() => void revoke(t)}
                  onCancel={() => {
                    if (!revoking) cancel(t.id);
                  }}
                />
              ) : (
                <button
                  ref={bindTrigger(t.id)}
                  type="button"
                  className="btn btn-line btn-sm"
                  disabled={revokingId !== null}
                  onClick={() => {
                    setError(null);
                    request(t.id);
                  }}
                >
                  {COPY.apiTokenRevoke}
                </button>
              )}
            </SettingsRow>
          );
        })
      )}
    </SettingsGroup>
  );
}