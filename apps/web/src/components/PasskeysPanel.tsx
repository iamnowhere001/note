/** 设置 · 账号与安全：Passkey 管理（M7-04）：添加（浏览器 WebAuthn）、列表、移除；不支持的环境只显示说明 */
import { useRef, useState } from 'react';
import { deletePasskey, fetchPasskeys, type PasskeyInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { addPasskey, passkeySupported } from '../api/passkey.ts';
import { ACCOUNT_COPY, accountLastUsed, passkeyAdded } from '../design/accountSecurityCopy.ts';
import { passkeyRemoveConfirm } from '../design/settingsCopy.ts';
import { dateKey } from '../domain/notes/view.ts';
import { useInlineConfirm } from '../hooks/useInlineConfirm.ts';
import { useNow } from '../hooks/useNow.ts';
import { useSettingsList } from '../hooks/useSettingsList.ts';
import { IconCheckCircle, IconShield, IconSync } from './Icon.tsx';
import { SettingsGroup, SettingsInlineConfirm, SettingsLoadError, SettingsRow, SettingsSkeleton } from './SettingsPrimitives.tsx';

type Feedback = { tone: 'ok' | 'note'; text: string };

export function PasskeysPanel({ baseUrl }: { baseUrl: string }) {
  const supported = passkeySupported();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const nameRef = useRef<HTMLInputElement>(null);
  const now = useNow();
  const { items: passkeys, setItems, status, reload } = useSettingsList<PasskeyInfo>(baseUrl, fetchPasskeys, supported);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    const label = name.trim() || COPY.passkeyDefaultName;
    try {
      const res = await addPasskey(baseUrl, label);
      if (!res.ok) {
        if (res.cancelled) setFeedback({ tone: 'note', text: ACCOUNT_COPY.passkeyAddCancelled });
        else setError(res.message ?? COPY.settingsActionFailed);
        return;
      }
      setName('');
      setFeedback({ tone: 'ok', text: passkeyAdded(label) });
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: PasskeyInfo) => {
    if (removingId !== null) return;
    setError(null);
    setFeedback(null);
    setRemovingId(p.id);
    try {
      const ok = await deletePasskey(baseUrl, p.id);
      if (!ok) {
        setError(COPY.settingsActionFailed);
        cancel(p.id);
        return;
      }
      setItems((list) => list.filter((it) => it.id !== p.id));
      close();
      nameRef.current?.focus();
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
      cancel(p.id);
    } finally {
      setRemovingId(null);
    }
  };

  if (!supported) {
    return (
      <SettingsGroup label={COPY.passkeyGroup} footnote={COPY.passkeyHint}>
        <div className="settings-empty">{COPY.passkeyUnsupported}</div>
      </SettingsGroup>
    );
  }

  return (
    <SettingsGroup label={COPY.passkeyGroup} footnote={COPY.passkeyHint}>
      <SettingsRow stack title={COPY.passkeyDesc}>
        <div className="settings-inline-form">
          <input
            ref={nameRef}
            className="field min-w-0 flex-1"
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            placeholder={COPY.passkeyNamePlaceholder}
            aria-label={COPY.passkeyNameLabel}
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void add();
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm shrink-0"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void add()}
          >
            {busy && <IconSync size={14} className="sync-spin" />}
            {busy ? ACCOUNT_COPY.passkeyAdding : COPY.passkeyAdd}
          </button>
        </div>
      </SettingsRow>
      {feedback && (
        <div className={`settings-feedback${feedback.tone === 'ok' ? ' is-ok' : ''}`} role="status">
          {feedback.tone === 'ok' && <IconCheckCircle size={14} />}
          <span>{feedback.text}</span>
        </div>
      )}
      {error && <SettingsLoadError message={error} />}
      {status === 'failed' && (
        <SettingsLoadError message={COPY.settingsLoadFailed} retryLabel={COPY.settingsRetry} onRetry={reload} />
      )}
      {status === 'loading' && passkeys.length === 0 ? (
        <SettingsSkeleton label={ACCOUNT_COPY.passkeyLoading} />
      ) : passkeys.length === 0 ? (
        status === 'failed' ? null : <div className="settings-empty">{COPY.passkeyEmpty}</div>
      ) : (
        passkeys.map((p) => {
          const confirming = confirmId === p.id;
          const removing = removingId === p.id;
          return (
            <SettingsRow
              key={p.id}
              stack={confirming}
              title={
                <span className="settings-device">
                  <span className="settings-device-badge" aria-hidden="true">
                    <IconShield size={15} />
                  </span>
                  <span className="settings-device-name">{p.name}</span>
                </span>
              }
              desc={`${accountLastUsed(p.lastUsedAt, now)} · 添加于 ${dateKey(p.createdAt)}`}
            >
              {confirming ? (
                <SettingsInlineConfirm
                  text={passkeyRemoveConfirm(p.name)}
                  confirmLabel={ACCOUNT_COPY.passkeyRemoveConfirm}
                  busyLabel={ACCOUNT_COPY.passkeyRemoving}
                  busy={removing}
                  onConfirm={() => void remove(p)}
                  onCancel={() => {
                    if (!removing) cancel(p.id);
                  }}
                />
              ) : (
                <button
                  ref={bindTrigger(p.id)}
                  type="button"
                  className="btn btn-line btn-sm"
                  disabled={removingId !== null}
                  onClick={() => {
                    setError(null);
                    setFeedback(null);
                    request(p.id);
                  }}
                >
                  {COPY.passkeyRemove}
                </button>
              )}
            </SettingsRow>
          );
        })
      )}
    </SettingsGroup>
  );
}