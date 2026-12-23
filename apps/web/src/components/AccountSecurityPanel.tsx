/** 设置 · 同步（账号与安全区）：修改密码、Passkey、个人 API Token、删除账号与云端数据 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { COPY } from '../design/copy.ts';
import { MIN_PASSWORD_LENGTH } from '../api/api.ts';
import { ACCOUNT_COPY, passwordNeedMore } from '../design/accountSecurityCopy.ts';
import { passwordCheck, passwordRemaining } from '../domain/prefs/accountSecurity.ts';
import { useInlineConfirm } from '../hooks/useInlineConfirm.ts';
import { ApiTokensPanel } from './ApiTokensPanel.tsx';
import { IconCheckCircle, IconEye, IconEyeOff, IconSync } from './Icon.tsx';
import { PasskeysPanel } from './PasskeysPanel.tsx';
import { SettingsGroup, SettingsInlineConfirm, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  baseUrl: string;
  onChangePassword: (newPassword: string) => Promise<string | null>;
  onDeleteAccount: (password: string) => Promise<string | null>;
}

/** 密码可见切换按钮：贴在输入框右侧，兼顾读屏与触控目标 */
function PasswordToggle({
  shown,
  busy,
  onToggle,
}: {
  shown: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  const label = shown ? ACCOUNT_COPY.passwordHide : ACCOUNT_COPY.passwordShow;
  return (
    <button
      type="button"
      className="settings-pw-toggle"
      aria-label={label}
      title={label}
      aria-pressed={shown}
      disabled={busy}
      onClick={onToggle}
    >
      {shown ? <IconEyeOff size={16} /> : <IconEye size={16} />}
    </button>
  );
}

export function AccountSecurityPanel({ baseUrl, onChangePassword, onDeleteAccount }: Props) {
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [showPw1, setShowPw1] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const pw1Ref = useRef<HTMLInputElement>(null);
  const pw2Ref = useRef<HTMLInputElement>(null);
  const delInputRef = useRef<HTMLInputElement>(null);

  const check = passwordCheck(pw1, pw2, MIN_PASSWORD_LENGTH);
  const live = capsOn
    ? { tone: 'note' as const, text: ACCOUNT_COPY.passwordCapsLock }
    : check === 'short'
      ? { tone: 'note' as const, text: passwordNeedMore(passwordRemaining(pw1, MIN_PASSWORD_LENGTH)) }
      : check === 'mismatch'
        ? { tone: 'error' as const, text: ACCOUNT_COPY.passwordLiveMismatch }
        : check === 'match'
          ? { tone: 'ok' as const, text: ACCOUNT_COPY.passwordLiveMatch }
          : null;
  const pwOk = pwMsg === COPY.passwordChanged;
  const statusText = pwMsg ?? live?.text ?? null;
  const statusTone = pwMsg ? (pwOk ? 'ok' : 'error') : (live?.tone ?? 'note');
  const pw1Invalid = !pwOk && (pwMsg !== null || check === 'short' || check === 'mismatch');
  const pw2Invalid = !pwOk && (pwMsg !== null || check === 'mismatch');
  const delConfirming = confirmId === 'delete';

  const trackCaps = (e: KeyboardEvent<HTMLInputElement>) => setCapsOn(e.getModifierState('CapsLock'));

  const submitPassword = async () => {
    if (pwBusy) return;
    setPwMsg(null);
    if (pw1.length < MIN_PASSWORD_LENGTH) {
      setPwMsg(COPY.passwordTooShort);
      pw1Ref.current?.focus();
      return;
    }
    if (pw1 !== pw2) {
      setPwMsg(COPY.passwordMismatch);
      pw2Ref.current?.focus();
      return;
    }
    setPwBusy(true);
    try {
      const err = await onChangePassword(pw1);
      if (err) setPwMsg(err);
      else {
        setPw1('');
        setPw2('');
        setShowPw1(false);
        setShowPw2(false);
        setCapsOn(false);
        setPwMsg(COPY.passwordChanged);
      }
    } finally {
      setPwBusy(false);
    }
  };

  const askDelete = () => {
    if (delBusy || delPw.length === 0) return;
    setDelMsg(null);
    request('delete');
  };

  const submitDelete = async () => {
    if (delBusy) return;
    setDelMsg(null);
    setDelBusy(true);
    try {
      const err = await onDeleteAccount(delPw);
      if (err) {
        setDelMsg(err);
        cancel('delete');
        requestAnimationFrame(() => delInputRef.current?.focus());
      } else {
        setDelPw('');
        close();
      }
    } finally {
      setDelBusy(false);
    }
  };

  return (
    <>
      <SettingsGroup label={COPY.accountPasswordGroup}>
        <SettingsRow stack title={COPY.accountNewPasswordTitle} desc={COPY.accountNewPasswordDesc}>
          <div className="settings-pw-wrap">
            <input
              ref={pw1Ref}
              id="account-password-input"
              className="field"
              type={showPw1 ? 'text' : 'password'}
              value={pw1}
              disabled={pwBusy}
              onChange={(e) => {
                setPw1(e.target.value);
                setPwMsg(null);
              }}
              placeholder={COPY.newPassword}
              autoComplete="new-password"
              aria-label={COPY.newPassword}
              aria-invalid={pw1Invalid}
              aria-describedby={statusText ? 'account-password-status' : undefined}
              onKeyDown={(e) => {
                trackCaps(e);
                if (e.key !== 'Enter') return;
                if (pw2.length > 0) void submitPassword();
                else pw2Ref.current?.focus();
              }}
              onKeyUp={trackCaps}
              onBlur={() => setCapsOn(false)}
            />
            <PasswordToggle shown={showPw1} busy={pwBusy} onToggle={() => setShowPw1((v) => !v)} />
          </div>
        </SettingsRow>
        <SettingsRow stack title={COPY.accountConfirmTitle}>
          <div className="settings-pw-wrap">
            <input
              ref={pw2Ref}
              className="field"
              type={showPw2 ? 'text' : 'password'}
              value={pw2}
              disabled={pwBusy}
              onChange={(e) => {
                setPw2(e.target.value);
                setPwMsg(null);
              }}
              placeholder={COPY.confirmPassword}
              autoComplete="new-password"
              aria-label={COPY.confirmPassword}
              aria-invalid={pw2Invalid}
              aria-describedby={statusText ? 'account-password-status' : undefined}
              onKeyDown={(e) => {
                trackCaps(e);
                if (e.key === 'Enter') void submitPassword();
              }}
              onKeyUp={trackCaps}
              onBlur={() => setCapsOn(false)}
            />
            <PasswordToggle shown={showPw2} busy={pwBusy} onToggle={() => setShowPw2((v) => !v)} />
          </div>
        </SettingsRow>
        <div className="settings-form-foot">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={pwBusy || pw1.length === 0 || pw2.length === 0}
            aria-busy={pwBusy}
            onClick={() => void submitPassword()}
          >
            {pwBusy && <IconSync size={14} className="sync-spin" />}
            {pwBusy ? ACCOUNT_COPY.passwordChanging : COPY.changePassword}
          </button>
          {statusText && (
            <p
              id="account-password-status"
              className={`settings-form-status ${statusTone === 'error' ? 'settings-form-error' : 'settings-form-note'}`}
              role={pwMsg !== null && !pwOk ? 'alert' : 'status'}
            >
              {statusTone === 'ok' && <IconCheckCircle size={14} />}
              {statusText}
            </p>
          )}
        </div>
      </SettingsGroup>

      <PasskeysPanel baseUrl={baseUrl} />

      <ApiTokensPanel baseUrl={baseUrl} />

      <SettingsGroup label={COPY.accountDangerGroup}>
        <SettingsRow danger stack title={COPY.deleteAccount} desc={COPY.deleteAccountHint}>
          <div className="settings-control-stack">
            {delConfirming ? (
              <SettingsInlineConfirm
                danger
                text={ACCOUNT_COPY.deleteAccountFinalPrompt}
                confirmLabel={COPY.deleteAccountConfirm}
                busyLabel={ACCOUNT_COPY.deleteAccountDeleting}
                busy={delBusy}
                onConfirm={() => void submitDelete()}
                onCancel={() => {
                  if (!delBusy) cancel('delete');
                }}
              />
            ) : (
              <div className="settings-inline-form">
                <input
                  ref={delInputRef}
                  className="field min-w-0 flex-1"
                  type="password"
                  value={delPw}
                  disabled={delBusy}
                  onChange={(e) => {
                    setDelPw(e.target.value);
                    setDelMsg(null);
                  }}
                  placeholder={COPY.deleteAccountConfirmLabel}
                  autoComplete="current-password"
                  aria-label={COPY.deleteAccountConfirmLabel}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    // 阻止 Chrome 把这次 Enter 继续派给刚聚焦的确认按钮（否则会立刻点掉「取消」）
                    e.preventDefault();
                    askDelete();
                  }}
                />
                <button
                  ref={bindTrigger('delete')}
                  type="button"
                  className="btn btn-danger btn-sm shrink-0"
                  disabled={delBusy || delPw.length === 0}
                  onClick={askDelete}
                >
                  {ACCOUNT_COPY.deleteAccountStart}
                </button>
              </div>
            )}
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