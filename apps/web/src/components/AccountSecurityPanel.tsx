import { useState } from 'react';
import { COPY } from '../copy.ts';
import { MIN_PASSWORD_LENGTH } from '../authParams.ts';

interface Props {
  onChangePassword: (newPassword: string) => Promise<string | null>;
  onDeleteAccount: (password: string) => Promise<string | null>;
}

export function AccountSecurityPanel({ onChangePassword, onDeleteAccount }: Props) {
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [delBusy, setDelBusy] = useState(false);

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

  return (
    <section aria-label={COPY.accountSecurity}>
      <h2 className="eyebrow mb-3">{COPY.accountSecurity}</h2>
      <div className="panel panel-pad flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h3 className="text-[13px] font-semibold text-[var(--ink)]">{COPY.changePassword}</h3>
          <div className="flex flex-wrap gap-2">
            <input
              className="field min-w-[180px] flex-1"
              type="password"
              value={pw1}
              onChange={(e) => setPw1(e.target.value)}
              placeholder={COPY.newPassword}
              autoComplete="new-password"
              aria-label={COPY.newPassword}
            />
            <input
              className="field min-w-[180px] flex-1"
              type="password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              placeholder={COPY.confirmPassword}
              autoComplete="new-password"
              aria-label={COPY.confirmPassword}
            />
            <button
              type="button"
              className="btn btn-line btn-sm"
              disabled={pwBusy || pw1.length === 0 || pw2.length === 0}
              onClick={() => void submitPassword()}
            >
              {COPY.changePassword}
            </button>
          </div>
          {pwMsg && (
            <p className="text-[12px]" role={pwMsg === COPY.passwordChanged ? 'status' : 'alert'} style={{ color: pwMsg === COPY.passwordChanged ? 'var(--ink-muted)' : 'var(--danger)' }}>
              {pwMsg}
            </p>
          )}
        </div>

        <div className="border-t border-[var(--line-hair)] pt-4">
          <h3 className="text-[13px] font-semibold text-[var(--danger)]">{COPY.deleteAccount}</h3>
          <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-muted)]">{COPY.deleteAccountHint}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              className="field min-w-[180px] flex-1"
              type="password"
              value={delPw}
              onChange={(e) => setDelPw(e.target.value)}
              placeholder={COPY.deleteAccountConfirmLabel}
              autoComplete="current-password"
              aria-label={COPY.deleteAccountConfirmLabel}
            />
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={delBusy || delPw.length === 0}
              onClick={() => void submitDelete()}
            >
              {COPY.deleteAccountConfirm}
            </button>
          </div>
          {delMsg && (
            <p className="mt-2 text-[12px] text-[var(--danger)]" role="alert">
              {delMsg}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
