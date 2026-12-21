/** 设置 · 账号与安全：修改密码、删除账号与云端数据 */
import { useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { MIN_PASSWORD_LENGTH } from '../api/authParams.ts';
import { ApiTokensPanel } from './ApiTokensPanel.tsx';
import { PasskeysPanel } from './PasskeysPanel.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  baseUrl: string;
  onChangePassword: (newPassword: string) => Promise<string | null>;
  onDeleteAccount: (password: string) => Promise<string | null>;
}

export function AccountSecurityPanel({ baseUrl, onChangePassword, onDeleteAccount }: Props) {
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const pw2Ref = useRef<HTMLInputElement>(null);

  const submitPassword = async () => {
    setPwMsg(null);
    if (pw1.length < MIN_PASSWORD_LENGTH) {
      setPwMsg(COPY.passwordTooShort);
      return;
    }
    if (pw1 !== pw2) {
      setPwMsg(COPY.passwordMismatch);
      return;
    }
    setPwBusy(true);
    try {
      const err = await onChangePassword(pw1);
      if (err) setPwMsg(err);
      else {
        setPw1('');
        setPw2('');
        setPwMsg(COPY.passwordChanged);
      }
    } finally {
      setPwBusy(false);
    }
  };

  const submitDelete = async () => {
    if (delPw.length === 0) return;
    if (!window.confirm(COPY.deleteAccountHint)) return;
    setDelMsg(null);
    setDelBusy(true);
    try {
      const err = await onDeleteAccount(delPw);
      if (err) setDelMsg(err);
      else setDelPw('');
    } finally {
      setDelBusy(false);
    }
  };

  const pwOk = pwMsg === COPY.passwordChanged;

  return (
    <>
      <SettingsGroup label={COPY.accountPasswordGroup}>
        <SettingsRow stack title={COPY.accountNewPasswordTitle} desc={COPY.accountNewPasswordDesc}>
          <input
            className="field"
            type="password"
            value={pw1}
            onChange={(e) => {
              setPw1(e.target.value);
              setPwMsg(null);
            }}
            placeholder={COPY.newPassword}
            autoComplete="new-password"
            aria-label={COPY.newPassword}
            onKeyDown={(e) => {
              if (e.key === 'Enter') pw2Ref.current?.focus();
            }}
          />
        </SettingsRow>
        <SettingsRow stack title={COPY.accountConfirmTitle}>
          <input
            ref={pw2Ref}
            className="field"
            type="password"
            value={pw2}
            onChange={(e) => {
              setPw2(e.target.value);
              setPwMsg(null);
            }}
            placeholder={COPY.confirmPassword}
            autoComplete="new-password"
            aria-label={COPY.confirmPassword}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitPassword();
            }}
          />
        </SettingsRow>
        <div className="settings-form-foot">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={pwBusy || pw1.length === 0 || pw2.length === 0}
            onClick={() => void submitPassword()}
          >
            {COPY.changePassword}
          </button>
          {pwMsg && (
            <p className={pwOk ? 'settings-form-note' : 'settings-form-error'} role={pwOk ? 'status' : 'alert'}>
              {pwMsg}
            </p>
          )}
        </div>
      </SettingsGroup>

      <PasskeysPanel baseUrl={baseUrl} />

      <ApiTokensPanel baseUrl={baseUrl} />

      <SettingsGroup label={COPY.accountDangerGroup}>
        <SettingsRow danger stack title={COPY.deleteAccount} desc={COPY.deleteAccountHint}>
          <div className="settings-control-stack">
            <div className="settings-inline-form">
              <input
                className="field min-w-0 flex-1"
                type="password"
                value={delPw}
                onChange={(e) => {
                  setDelPw(e.target.value);
                  setDelMsg(null);
                }}
                placeholder={COPY.deleteAccountConfirmLabel}
                autoComplete="current-password"
                aria-label={COPY.deleteAccountConfirmLabel}
              />
              <button
                type="button"
                className="btn btn-danger btn-sm shrink-0"
                disabled={delBusy || delPw.length === 0}
                onClick={() => void submitDelete()}
              >
                {COPY.deleteAccountConfirm}
              </button>
            </div>
            {delMsg && (
              <p className="settings-form-error" role="alert">
                {delMsg}
              </p>
            )}
          </div>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
