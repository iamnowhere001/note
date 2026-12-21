/** 设置 · 账号与安全：Passkey 管理（M7-04）：添加（浏览器 WebAuthn）、列表、移除；不支持的环境只显示说明 */
import { useState } from 'react';
import { deletePasskey, fetchPasskeys, type PasskeyInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { addPasskey, passkeySupported } from '../api/passkey.ts';
import { passkeyLastUsed, passkeyRemoveConfirm } from '../design/settingsCopy.ts';
import { dateKey } from '../domain/notes/view.ts';
import { useSettingsList } from '../hooks/useSettingsList.ts';
import { SettingsGroup, SettingsLoadError, SettingsRow } from './SettingsPrimitives.tsx';

export function PasskeysPanel({ baseUrl }: { baseUrl: string }) {
  const supported = passkeySupported();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { items: passkeys, status, reload } = useSettingsList<PasskeyInfo>(baseUrl, fetchPasskeys, supported);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await addPasskey(baseUrl, name.trim() || COPY.passkeyDefaultName);
      if (!res.ok) {
        setError(res.message ?? COPY.settingsActionFailed);
        return;
      }
      setName('');
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: PasskeyInfo) => {
    if (busy) return;
    if (!window.confirm(passkeyRemoveConfirm(p.name))) return;
    setError(null);
    setBusy(true);
    try {
      const ok = await deletePasskey(baseUrl, p.id);
      if (!ok) setError(COPY.settingsActionFailed);
      reload();
    } catch {
      setError(COPY.settingsActionFailed);
    } finally {
      setBusy(false);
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
            className="field min-w-0 flex-1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={COPY.passkeyNamePlaceholder}
            aria-label={COPY.passkeyNameLabel}
            maxLength={40}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void add();
            }}
          />
          <button type="button" className="btn btn-primary btn-sm shrink-0" disabled={busy} onClick={() => void add()}>
            {COPY.passkeyAdd}
          </button>
        </div>
      </SettingsRow>
      {error && <SettingsLoadError message={error} />}
      {status === 'failed' && (
        <SettingsLoadError message={COPY.settingsLoadFailed} retryLabel={COPY.settingsRetry} onRetry={reload} />
      )}
      {status === 'loading' && passkeys.length === 0 ? (
        <div className="settings-empty">{COPY.syncWorking}</div>
      ) : passkeys.length === 0 ? (
        status === 'failed' ? null : <div className="settings-empty">{COPY.passkeyEmpty}</div>
      ) : (
        passkeys.map((p) => (
          <SettingsRow
            key={p.id}
            title={<span className="settings-device">{p.name}</span>}
            desc={`${passkeyLastUsed(p.lastUsedAt, p.lastUsedAt === null ? '' : dateKey(p.lastUsedAt))} · 添加于 ${dateKey(p.createdAt)}`}
          >
            <button
              type="button"
              className="btn btn-line btn-sm"
              disabled={busy}
              onClick={() => void remove(p)}
            >
              {COPY.passkeyRemove}
            </button>
          </SettingsRow>
        ))
      )}
    </SettingsGroup>
  );
}
