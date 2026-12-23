/** 设置 · 账号与安全（精简版）：改密码与通行密钥合并在一张卡里、按需展开；连接令牌与删除账号各自收起 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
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
  /** 账号卡上的「账号与安全」：递增时自动展开修改密码并聚焦新密码输入框 */
  openPasswordTick?: number;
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

export function AccountSecurityPanel({ baseUrl, onChangePassword, onDeleteAccount, openPasswordTick = 0 }: Props) {
  const [pwOpen, setPwOpen] = useState(false);
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [showPw1, setShowPw1] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const pw1Ref = useRef<HTMLInputElement>(null);
  const pw2Ref = useRef<HTMLInputElement>(null);
  const delInputRef = useRef<HTMLInputElement>(null);
  const focusPwRef = useRef(false);

  // 从账号卡「账号与安全」进来：展开修改密码并把焦点落到新密码
  useEffect(() => {
    if (openPasswordTick > 0) {
      focusPwRef.current = true;
      setPwOpen(true);
    }
  }, [openPasswordTick]);
  useEffect(() => {
    if (!pwOpen || !focusPwRef.current) return;
    focusPwRef.current = false;
    requestAnimationFrame(() => pw1Ref.current?.focus());
  }, [pwOpen]);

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

  const closePassword = () => {
    if (pwBusy) return;
    setPwOpen(false);
    setPw1('');
    setPw2('');
    setPwMsg(null);
    setShowPw1(false);
    setShowPw2(false);
    setCapsOn(false);
  };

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

  const closeDelete = () => {
    if (delBusy) return;
    setDelOpen(false);
    setDelPw('');
    setDelMsg(null);
    cancel('delete');
  };

  return (
    <>
      <SettingsGroup label={COPY.accountSecurityGroupLabel}>
        <SettingsRow stack={pwOpen} title={COPY.changePassword} desc={ACCOUNT_COPY.passwordRowDesc}>
          {pwOpen ? (
            <div className="settings-control-stack">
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
                <button type="button" className="btn btn-text btn-sm" disabled={pwBusy} onClick={closePassword}>
                  {ACCOUNT_COPY.collapse}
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
            </div>
          ) : (
            <button type="button" className="btn btn-line btn-sm" aria-expanded={false} onClick={() => setPwOpen(true)}>
              {COPY.changePassword}
            </button>
          )}
        </SettingsRow>

        <PasskeysPanel baseUrl={baseUrl} />
      </SettingsGroup>

      <details
        className="settings-advanced"
        open={tokenOpen}
        onToggle={(e) => setTokenOpen(e.currentTarget.open)}
      >
        <summary>{ACCOUNT_COPY.apiTokenDisclosure}</summary>
        {tokenOpen && (
          <div className="settings-advanced-body">
            <ApiTokensPanel baseUrl={baseUrl} />
          </div>
        )}
      </details>

      <SettingsGroup label={COPY.accountDangerGroup}>
        <SettingsRow danger stack={delOpen} title={COPY.deleteAccount} desc={COPY.deleteAccountHint}>
          {delOpen ? (
            <div className="settings-control-stack">
              <p className="settings-form-note">{ACCOUNT_COPY.accountDeleteWarning}</p>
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
                  <button type="button" className="btn btn-text btn-sm shrink-0" disabled={delBusy} onClick={closeDelete}>
                    {ACCOUNT_COPY.collapse}
                  </button>
                </div>
              )}
              {delMsg && (
                <p className="settings-form-error" role="alert">
                  {delMsg}
                </p>
              )}
            </div>
          ) : (
            <button type="button" className="btn btn-line btn-sm" aria-expanded={false} onClick={() => setDelOpen(true)}>
              {ACCOUNT_COPY.accountDeleteOpen}
            </button>
          )}
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}