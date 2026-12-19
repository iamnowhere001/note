import { useCallback, useEffect, useRef, useState } from 'react';
import { COPY } from '../copy.ts';
import { fetchAuthParams, type AuthParams } from '../api.ts';
import { FlomoImportPanel } from '../components/FlomoImportPanel.tsx';
import { AccountSecurityPanel } from '../components/AccountSecurityPanel.tsx';
import { ReviewPrefsPanel } from '../components/ReviewPrefsPanel.tsx';
import type { TagCount } from '../view.ts';
import type { SettingsCallbacks, SyncUiState, ThemeMode } from '../types.ts';

interface Props {
  theme: ThemeMode;
  sync: SyncUiState;
  cb: SettingsCallbacks;
  /** 桌面端本地模式：不显示服务器/登录，也不发网络请求 */
  desktop?: boolean;
  /** 回顾偏好里的范围标签候选 */
  tags?: TagCount[];
}

function formatAgo(ts: number | null, now: number): string {
  if (ts === null) return '从未同步';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  return `${Math.floor(s / 86400)} 天前`;
}

const SECTION_HEAD = 'eyebrow mb-3';

export function SettingsView({ theme, sync, cb, desktop = false, tags = [] }: Props) {
  const [params, setParams] = useState<AuthParams | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [baseDraft, setBaseDraft] = useState(sync.baseUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadParams = useCallback(() => {
    if (desktop || !navigator.onLine) {
      setParams(null);
      return;
    }
    fetchAuthParams(sync.baseUrl)
      .then((p) => setParams(p))
      .catch(() => setParams(null));
  }, [sync.baseUrl, desktop]);

  useEffect(() => {
    if (!desktop && !sync.email) loadParams();
  }, [sync.email, loadParams, desktop]);

  useEffect(() => {
    if (!desktop && sync.email) {
      cb.refreshDevices();
      cb.refreshBackups();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.email, desktop]);

  const submitAuth = async () => {
    setMsg(null);
    if (params?.needsSetup && password.length < 12) {
      setMsg(COPY.passwordTooShort);
      return;
    }
    setBusy(true);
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
    <div className="flex flex-col gap-9 pt-8 pb-16">
      <h1 className="page-title">{COPY.settingsTitle}</h1>

      <section aria-label={COPY.appearance}>
        <h2 className={SECTION_HEAD}>{COPY.appearance}</h2>
        <div className="seg" role="group" aria-label={COPY.appearance}>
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
              className="seg-btn"
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section aria-label={COPY.syncSection}>
        <h2 className={SECTION_HEAD}>{COPY.syncSection}</h2>
        {sync.protocolTooOld && <p className="mb-2 text-[13px] text-[var(--danger)]">{COPY.syncOldClient}</p>}
        {desktop ? (
          <div className="panel panel-pad">
            <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">{COPY.desktopLocalOnly}</p>
          </div>
        ) : sync.email ? (
          <div className="panel panel-pad flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[14px] text-[var(--ink)]">
                  {COPY.connectedAs} <strong className="font-semibold">{sync.email}</strong>
                </div>
                <div className="tabular mt-1 text-[12px] text-[var(--ink-muted)]">
                  {sync.syncing ? COPY.syncSyncing : `最近同步：${formatAgo(sync.lastSyncAt, now)}`}
                  {sync.pending > 0 ? ` · ${sync.pending} 条待同步` : ''}
                </div>
                {sync.error && <div className="mt-1 text-[12px] text-[var(--danger)]">{sync.error}</div>}
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={cb.syncNow} disabled={sync.syncing}>
                  {COPY.syncNow}
                </button>
                <button type="button" className="btn btn-line btn-sm" onClick={() => void cb.logout()}>
                  {COPY.logout}
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--line-hair)] pt-4">
              <h3 className="mb-1 text-[12.5px] font-semibold tracking-[0.04em] text-[var(--ink)]">{COPY.devices}</h3>
              {sync.devices.length === 0 ? (
                <p className="text-[12px] text-[var(--ink-muted)]">加载中或暂无设备…</p>
              ) : (
                <ul className="flex flex-col divide-y divide-[var(--line-hair)]">
                  {sync.devices.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-[13px]">
                      <span className={d.revoked_at ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'}>
                        {d.name} <span className="text-[12px] text-[var(--ink-muted)]">· {d.platform}</span>
                      </span>
                      {d.revoked_at ? (
                        <span className="text-[12px] text-[var(--ink-muted)]">已撤销</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-line btn-sm"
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

            <div className="border-t border-[var(--line-hair)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[12.5px] font-semibold tracking-[0.04em] text-[var(--ink)]">{COPY.cloudBackup}</h3>
                  <p className="tabular mt-1 text-[12px] text-[var(--ink-muted)]">
                    {sync.backups[0]
                      ? `${COPY.cloudBackupLast}${sync.backups[0].date}`
                      : sync.lastBackupAt
                        ? `${COPY.cloudBackupLast}${formatAgo(sync.lastBackupAt, now)}`
                        : COPY.cloudBackupNever}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-line btn-sm shrink-0"
                  onClick={cb.backupNow}
                  disabled={sync.backupRunning}
                >
                  {sync.backupRunning ? COPY.backupUploading : COPY.backupNow}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="panel panel-pad flex flex-col gap-4">
            <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
              {COPY.localOnly} · 数据只保存在这台设备的浏览器里。连接自己的 note 服务器后可在多设备间同步；不连接也能完整使用。
            </p>
            <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
              {COPY.serverLabel}
              <div className="flex gap-2">
                <input
                  className="field min-w-0 flex-1"
                  value={baseDraft}
                  onChange={(e) => setBaseDraft(e.target.value)}
                  placeholder="https://note.example.workers.dev"
                  inputMode="url"
                />
                <button
                  type="button"
                  className="btn btn-line shrink-0"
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
              <div className="flex flex-col gap-3 border-t border-[var(--line-hair)] pt-4">
                <p className="text-[13px] text-[var(--ink)]">
                  {params.needsSetup
                    ? '这个服务器尚未初始化。填写 SETUP_TOKEN 并设置第一个账号。'
                    : params.email
                      ? `${COPY.loginTitle}（${params.email}）`
                      : COPY.loginTitle}
                </p>
                {params.needsSetup && (
                  <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
                    {COPY.setupTokenLabel}
                    <input className="field" value={setupToken} onChange={(e) => setSetupToken(e.target.value)} autoComplete="off" />
                  </label>
                )}
                <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
                  {COPY.loginEmail}
                  <input
                    className="field"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    autoComplete="username"
                    placeholder={params.email ?? 'you@example.com'}
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
                  {COPY.loginPassword}
                  <input
                    className="field"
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
                    className="btn btn-primary"
                    disabled={busy || email.trim().length === 0 || password.length < (params.needsSetup ? 12 : 1)}
                    onClick={() => void submitAuth()}
                  >
                    {busy ? '请稍候…' : params.needsSetup ? COPY.setupButton : COPY.loginButton}
                  </button>
                </div>
                <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">{COPY.setupPasswordHint}</p>
              </div>
            )}
          </div>
        )}
      </section>

      {!desktop && sync.email && (
        <AccountSecurityPanel onChangePassword={cb.changePassword} onDeleteAccount={cb.deleteAccount} />
      )}

      <ReviewPrefsPanel tags={tags} />

      <section aria-label={COPY.dataSection}>        <h2 className={SECTION_HEAD}>{COPY.dataSection}</h2>
        <div className="panel panel-pad">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-line btn-sm" onClick={cb.exportData}>
              {COPY.exportData}
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => fileRef.current?.click()}>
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
            <button type="button" className="btn btn-line btn-sm" onClick={cb.clearImageCache}>
              {COPY.storageClearCache}
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                if (window.confirm('清空本地缓存？云端数据不受影响；重新同步会重新拉取。')) cb.clearLocal();
              }}
            >
              {COPY.clearLocal}
            </button>
          </div>
          <FlomoImportPanel onPreview={cb.previewFlomoImport} onCommit={cb.importFlomo} />
          <p className="mt-4 border-t border-[var(--line-hair)] pt-3.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
            {COPY.dataHint}
          </p>
        </div>
      </section>
    </div>
  );
}