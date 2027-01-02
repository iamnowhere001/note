/** 设置 · 同步登录表单：邮箱/密码登录与首次初始化（自 SettingsSyncConnect 拆出，保持单文件 ≤ 400 行） */
import { useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { MIN_PASSWORD_LENGTH } from '../../api/api.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  needsSetup: boolean;
  setupToken: string;
  onSetupTokenChange: (value: string) => void;
  onSetup: (token: string, email: string, password: string) => Promise<string | null>;
  onLogin: (email: string, password: string) => Promise<string | null>;
}

export function SettingsSyncLoginForm({ needsSetup, setupToken, onSetupTokenChange, onSetup, onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const submitAuth = async () => {
    setAuthMsg(null);
    if (needsSetup && password.length < MIN_PASSWORD_LENGTH) {
      setAuthMsg(COPY.passwordTooShort);
      return;
    }
    setBusy(true);
    try {
      const err = needsSetup ? await onSetup(setupToken, email, password) : await onLogin(email, password);
      if (err) setAuthMsg(err);
      else {
        setPassword('');
        onSetupTokenChange('');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsGroup
      label={needsSetup ? COPY.syncSetupGroup : COPY.syncLoginGroup}
      note={needsSetup ? COPY.syncSetupDesc : COPY.syncLoginDesc}
    >
      <SettingsRow stack title={COPY.loginEmail}>
        <input
          className="field"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          aria-label={COPY.loginEmail}
          onKeyDown={(e) => {
            if (e.key === 'Enter') passwordRef.current?.focus();
          }}
        />
      </SettingsRow>
      <SettingsRow stack title={COPY.loginPassword}>
        <input
          ref={passwordRef}
          className="field"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          autoComplete={needsSetup ? 'new-password' : 'current-password'}
          aria-label={COPY.loginPassword}
          aria-describedby={authMsg ? 'sync-auth-msg' : undefined}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void submitAuth();
          }}
        />
      </SettingsRow>
      <div className="settings-form-foot">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy || email.trim().length === 0 || password.length < (needsSetup ? MIN_PASSWORD_LENGTH : 1)}
          onClick={() => void submitAuth()}
        >
          {busy ? COPY.syncWorking : needsSetup ? COPY.setupButton : COPY.loginButton}
        </button>
        {authMsg && (
          <p id="sync-auth-msg" className="settings-form-error" role="alert">
            {authMsg}
          </p>
        )}
        {!authMsg && needsSetup && password.length > 0 && password.length < MIN_PASSWORD_LENGTH && (
          <p className="settings-form-error" role="alert">
            {COPY.passwordTooShort}
          </p>
        )}
      </div>
      {needsSetup && (
        <details className="settings-disclosure-inline">
          <summary>{COPY.setupTokenSummary}</summary>
          <div className="settings-disclosure-inner">
            <input
              className="field"
              value={setupToken}
              onChange={(e) => onSetupTokenChange(e.target.value)}
              placeholder={COPY.setupTokenOptionalLabel}
              autoComplete="off"
              aria-label={COPY.setupTokenOptionalLabel}
            />
            <p className="settings-footnote">{COPY.setupTokenOptionalHint}</p>
          </div>
        </details>
      )}
    </SettingsGroup>
  );
}
