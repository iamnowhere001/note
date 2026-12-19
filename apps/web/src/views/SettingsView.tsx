import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../copy.ts';
import { fetchAuthParams, type AuthParams } from '../api.ts';
import type { SettingsCallbacks, SyncUiState, ThemeMode } from '../types.ts';

interface Props {
  theme: ThemeMode;
  sync: SyncUiState;
  cb: SettingsCallbacks;
}

function formatAgo(ts: number | null, now: number): string {
  if (ts === null) return '从未同步';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  return `${Math.floor(s / 86400)} 天前`;
}

const inputCls =
  'min-h-[40px] w-full rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] outline-none';
const primaryBtn =
  'min-h-[40px] rounded-[10px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg)] hover:bg-[var(--accent-hover)] disabled:opacity-50';
const ghostBtn =
  'min-h-[36px] rounded-[10px] border border-[var(--line-strong)] px-3 text-[13px] text-[var(--ink)] hover:bg-[var(--accent-soft)]';

export function SettingsView({ theme, sync, cb }: Props) {
  const [params, setParams] = useState<AuthParams | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadParams = useCallback(() => {
    if (!navigator.onLine) {
      setParams(null);
      return;
    }
    fetchAuthParams(sync.baseUrl)
      .then((p) => setParams(p))
      .catch(() => setParams(null));
  }, [sync.baseUrl]);

  useEffect(() => {
    if (!sync.email) loadParams();
  }, [sync.email, loadParams]);

  useEffect(() => {
    if (sync.email) cb.refreshDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.email]);

  const submitAuth = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const err = params?.needsSetup
        ? await cb.setup(setupToken, email, password)
        : await cb.login(email, password);
      if (err) setMsg(err);
      else {
        setPassword('');
        setSetupToken('');
      }
    } finally {
      setBusy(false);
    }
  };

  const now = Date.now();

  return (
    <div className="flex flex-col gap-8 pt-6 pb-16">
      <h1 className="text-[20px] font-semibold text-[var(--ink)]">{COPY.settingsTitle}</h1>

      <section aria-label={COPY.appearance}>
        <h2 className="mb-2 text-[14px] font-medium text-[var(--ink)]">{COPY.appearance}</h2>
        <div className="flex gap-2">
          {(
            [
              ['system', COPY.themeSystem],
              ['light', COPY.themeLight],
              ['dark', COPY.themeDark],
            ] as Array<[ThemeMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={theme === mode}
              onClick={() => cb.setTheme(mode)}
              className={`min-h-[40px] rounded-[10px] border px-4 text-[14px] ${
                theme === mode
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                  : 'border-[var(--line-strong)] text-[var(--ink)] hover:bg-[var(--accent-soft)]/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section aria-label={COPY.syncSection}>
        <h2 className="mb-2 text-[14px] font-medium text-[var(--ink)]">{COPY.syncSection}</h2>
        {sync.protocolTooOld && <p className="mb-2 text-[13px] text-[var(--danger)]">{COPY.syncOldClient}</p>}
        {sync.email ? (
          <div className="flex flex-col gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[14px] text-[var(--ink)]">
                  {COPY.connectedAs} <strong>{sync.email}</strong>
                </div>
                <div className="tabular text-[12px] text-[var(--ink-muted)]">
                  {sync.syncing ? COPY.syncSyncing : `最近同步：${formatAgo(sync.lastSyncAt, now)}`}
                  {sync.pending > 0 ? ` · ${sync.pending} 条待同步` : ''}
                </div>
                {sync.error && <div className="mt-1 text-[12px] text-[var(--danger)]">{sync.error}</div>}
              </div>
              <div className="flex gap-2">
                <button type="button" className={primaryBtn} onClick={cb.syncNow} disabled={sync.syncing}>
                  {COPY.syncNow}
                </button>
                <button type="button" className={ghostBtn} onClick={() => void cb.logout()}>
                  {COPY.logout}
                </button>
              </div>
            </div>

            <div>
              <h3 className="mb-1 text-[13px] font-medium text-[var(--ink)]">{COPY.devices}</h3>
              {sync.devices.length === 0 ? (
                <p className="text-[12px] text-[var(--ink-muted)]">加载中或暂无设备…</p>
              ) : (
                <ul className="flex flex-col divide-y divide-[var(--line)]">
                  {sync.devices.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                      <span className={d.revoked_at ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'}>
                        {d.name} <span className="text-[12px] text-[var(--ink-muted)]">· {d.platform}</span>
                      </span>
                      {d.revoked_at ? (
                        <span className="text-[12px] text-[var(--ink-muted)]">已撤销</span>
                      ) : (
                        <button
                          type="button"
                          className={ghostBtn}
                          onClick={() => {
                            if (window.confirm(`撤销设备「${d.name}」的会话？`)) void cb.revokeDevice(d.id);
                          }}
                        >
                          {COPY.revokeDevice}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--surface)] p-4">
            <p className="text-[13px] text-[var(--ink-muted)]">
              {COPY.localOnly} · 数据只保存在这台设备的浏览器里。连接自己的 note 服务器后可在多设备间同步；不连接也能完整使用。
            </p>
            <label className="flex flex-col gap-1 text-[13px] text-[var(--ink-muted)]">
              {COPY.serverLabel}
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  value={baseDraft}
                  onChange={(e) => setBaseDraft(e.target.value)}
                  placeholder="https://note.example.workers.dev"
                  inputMode="url"
                />
                <button
                  type="button"
                  className={ghostBtn}
                  onClick={() => {
                    const clean = baseDraft.trim().replace(/\/+$/, '');
                    cb.setBaseUrl(clean);
                    setMsg(null);
                  }}
                >
                  保存
                </button>
              </div>
            </label>

            {params === null ? (
              <p className="text-[13px] text-[var(--ink-muted)]">无法连接服务器（可能离线或地址不正确）。本地记录不受影响。</p>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-[13px] text-[var(--ink)]">
                  {params.needsSetup ? '这个服务器尚未初始化。填写 SETUP_TOKEN 并设置第一个账号。' : `${COPY.loginTitle}（${params.email ?? ''}）`}
                </p>
                {params.needsSetup && (
                  <label className="flex flex-col gap-1 text-[13px] text-[var(--ink-muted)]">
                    {COPY.setupTokenLabel}
                    <input className={inputCls} value={setupToken} onChange={(e) => setSetupToken(e.target.value)} autoComplete="off" />
                  </label>
                )}
                <label className="flex flex-col gap-1 text-[13px] text-[var(--ink-muted)]">
                  {COPY.loginEmail}
                  <input
                    className={inputCls}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    autoComplete="username"
                    placeholder={params.email ?? 'you@example.com'}
                  />
                </label>
                <label className="flex flex-col gap-1 text-[13px] text-[var(--ink-muted)]">
                  {COPY.loginPassword}
                  <input
                    className={inputCls}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type="password"
                    autoComplete={params.needsSetup ? 'new-password' : 'current-password'}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void submitAuth();
                    }}
                  />
                </label>
                {msg && (
                  <p className="text-[13px] text-[var(--danger)]" role="alert">
                    {msg}
                  </p>
                )}
                <div>
                  <button
                    type="button"
                    className={primaryBtn}
                    disabled={busy || email.trim().length === 0 || password.length < 8}
                    onClick={() => void submitAuth()}
                  >
                    {busy ? '请稍候…' : params.needsSetup ? COPY.setupButton : COPY.loginButton}
                  </button>
                </div>
                <p className="text-[12px] text-[var(--ink-muted)]">密码只在本地派生密钥（Argon2id），服务器只保存派生值的哈希。</p>
              </div>
            )}
          </div>
        )}
      </section>

      <section aria-label={COPY.dataSection}>
        <h2 className="mb-2 text-[14px] font-medium text-[var(--ink)]">{COPY.dataSection}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ghostBtn} onClick={cb.exportData}>
            {COPY.exportData}
          </button>
          <button type="button" className={ghostBtn} onClick={() => fileRef.current?.click()}>
            {COPY.importData}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,application/zip,.json,.zip"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const buf = new Uint8Array(await file.arrayBuffer());
              const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
              const data = isZip ? buf : new TextDecoder().decode(buf);
              if (!window.confirm('导入会覆盖这台设备上的本地数据（云端不受影响）。继续吗？')) return;
              cb.importData(data);
            }}
          />
          <button
            type="button"
            className={`${ghostBtn} text-[var(--danger)]`}
            onClick={() => {
              if (window.confirm('清空本地缓存？云端数据不受影响；重新同步会重新拉取。')) cb.clearLocal();
            }}
          >
            {COPY.clearLocal}
          </button>
        </div>
        <p className="mt-2 text-[12px] text-[var(--ink-muted)]">
          导出为 ZIP（notes.json、按月份 Markdown 与 manifest 校验和），离线可用；导入支持 ZIP 或 JSON，会覆盖本地数据，导入前建议先导出一份。
        </p>
      </section>
    </div>
  );
}
