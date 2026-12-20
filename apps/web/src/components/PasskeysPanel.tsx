/** 设置 · 账号与安全：Passkey 管理（M7-04）：添加（浏览器 WebAuthn）、列表、移除；不支持的环境只显示说明 */
import { useCallback, useEffect, useState } from 'react';
import { deletePasskey, fetchPasskeys, type PasskeyInfo } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import { addPasskey, passkeySupported } from '../api/passkey.ts';
import { passkeyLastUsed, passkeyRemoveConfirm } from '../design/settingsCopy.ts';
import { dateKey } from '../domain/notes/view.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

export function PasskeysPanel({ baseUrl }: { baseUrl: string }) {
  const supported = passkeySupported();
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    if (!baseUrl || !supported) return;
    void fetchPasskeys(baseUrl)
      .then(setPasskeys)
      .catch(() => setPasskeys([]));
  }, [baseUrl, supported]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await addPasskey(baseUrl, name.trim() || COPY.passkeyNamePlaceholder.split('：')[1] || '我的 Passkey');
      if (!res.ok) {
        setError(res.message ?? COPY.apiTokenFailed);
        return;
      }
      setName('');
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: PasskeyInfo) => {
    if (!window.confirm(passkeyRemoveConfirm(p.name))) return;
    setError(null);
    try {
      const ok = await deletePasskey(baseUrl, p.id);
      if (!ok) setError(COPY.apiTokenFailed);
      refresh();
    } catch {
      setError(COPY.apiTokenFailed);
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
      {error && (
        <div className="settings-empty" role="alert">
          {error}
        </div>
      )}
      {passkeys.length === 0 ? (
        <div className="settings-empty">{COPY.passkeyEmpty}</div>
      ) : (
        passkeys.map((p) => (
          <SettingsRow
            key={p.id}
            title={<span className="settings-device">{p.name}</span>}
            desc={`${passkeyLastUsed(p.lastUsedAt, p.lastUsedAt === null ? '' : dateKey(p.lastUsedAt))} · 添加于 ${dateKey(p.createdAt)}`}
          >
            <button type="button" className="btn btn-line btn-sm" onClick={() => void remove(p)}>
              {COPY.passkeyRemove}
            </button>
          </SettingsRow>
        ))
      )}
    </SettingsGroup>
  );
}
