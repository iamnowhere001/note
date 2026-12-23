/** 设置 · 账号与安全：通行密钥（免密登录）管理：一键添加（自动命名）、列表与行内确认移除 */
import { useRef, useState } from 'react';
import { deletePasskey, fetchPasskeys, type PasskeyInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { addPasskey, passkeySupported } from '../api/passkey.ts';
import { ACCOUNT_COPY, accountPasskeyDesc, passkeyAdded } from '../design/accountSecurityCopy.ts';
import { passkeyRemoveConfirm } from '../design/settingsCopy.ts';
import { useInlineConfirm } from '../hooks/useInlineConfirm.ts';
import { useNow } from '../hooks/useNow.ts';
import { useSettingsList } from '../hooks/useSettingsList.ts';
import { IconCheckCircle, IconShield, IconSync } from './Icon.tsx';
import { SettingsInlineConfirm, SettingsLoadError, SettingsRow, SettingsSkeleton } from './SettingsPrimitives.tsx';

type Feedback = { tone: 'ok' | 'note'; text: string };

export function PasskeysPanel({ baseUrl }: { baseUrl: string }) {
  const supported = passkeySupported();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const addRef = useRef<HTMLButtonElement>(null);
  const now = useNow();
  const { items: passkeys, setItems, status, reload } = useSettingsList<PasskeyInfo>(baseUrl, fetchPasskeys, supported);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    const label = passkeys.length === 0 ? COPY.passkeyDefaultName : `${COPY.passkeyDefaultName} ${passkeys.length + 1}`;
    try {
      const res = await addPasskey(baseUrl, label);
      if (!res.ok) {
        if (res.cancelled) setFeedback({ tone: 'note', text: ACCOUNT_COPY.passkeyAddCancelled });
        else setError(res.message ?? COPY.settingsActionFailed);
        return;
      }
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
      addRef.current?.focus();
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
      <SettingsRow title={COPY.passkeyGroup} desc={COPY.passkeyUnsupported} />
    );
  }

  return (
    <>
      <SettingsRow stack title={COPY.passkeyGroup} desc={COPY.passkeyDesc}>
        <div className="settings-control-stack">
          <div className="settings-deploy-actions">
            <button
              ref={addRef}
              type="button"
              className="btn btn-line btn-sm"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void add()}
            >
              {busy && <IconSync size={14} className="sync-spin" />}
              {busy ? ACCOUNT_COPY.passkeyAdding : COPY.passkeyAdd}
            </button>
          </div>
          {feedback && (
            <div className={`settings-feedback${feedback.tone === 'ok' ? ' is-ok' : ''}`} role="status">
              {feedback.tone === 'ok' && <IconCheckCircle size={14} />}
              <span>{feedback.text}</span>
            </div>
          )}
          {error && <SettingsLoadError message={error} />}
        </div>
      </SettingsRow>
      {status === 'failed' ? (
        <SettingsLoadError message={COPY.settingsLoadFailed} retryLabel={COPY.settingsRetry} onRetry={reload} />
      ) : status === 'loading' && passkeys.length === 0 ? (
        <SettingsSkeleton label={ACCOUNT_COPY.passkeyLoading} />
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
              desc={accountPasskeyDesc(p.lastUsedAt, now, p.createdAt)}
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
    </>
  );
}