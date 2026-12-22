/** 设置弹窗：居中浮层（左分类导航 · 右分组行），按环境与登录态收敛分类；Esc / 遮罩 / 关闭按钮退出 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { resolveSettingsSection, visibleSettingsSections, type SettingsSection } from '../domain/prefs/settingsNav.ts';
import type { FontPrefs } from '../domain/prefs/fontPrefs.ts';
import type { TagCount } from '../domain/notes/view.ts';
import type { DataSummary, SettingsCallbacks, SyncUiState, ThemeMode } from '../types.ts';
import { AccountSecurityPanel } from '../components/AccountSecurityPanel.tsx';
import { IconClose } from '../components/Icon.tsx';
import { SettingsAbout } from '../components/SettingsAbout.tsx';
import { SettingsAppearance } from '../components/SettingsAppearance.tsx';
import { SettingsChangelog } from '../components/SettingsChangelog.tsx';
import { SettingsDedupe } from '../components/SettingsDedupe.tsx';
import { SettingsRail, SECTION_META, type RailStatus } from '../components/SettingsRail.tsx';
import { SettingsReview } from '../components/SettingsReview.tsx';
import { SettingsShortcuts } from '../components/SettingsShortcuts.tsx';
import { SettingsSmart } from '../components/SettingsSmart.tsx';
import { SettingsStorage } from '../components/SettingsStorage.tsx';
import { SettingsSync } from '../components/SettingsSync.tsx';
import { SettingsTransfer } from '../components/SettingsTransfer.tsx';
import settingsCss from '../styles/settings.css?inline';

const EMPTY_SUMMARY: DataSummary = { notes: 0, trashed: 0, attachments: 0 };

interface Props {
  theme: ThemeMode;
  font: FontPrefs;
  onFont: (next: FontPrefs) => void;
  sync: SyncUiState;
  cb: SettingsCallbacks;
  /** 桌面端本地模式：不显示服务器/登录，也不发网络请求 */
  desktop?: boolean;
  /** 回顾偏好里的范围标签候选 */
  tags?: TagCount[];
  /** 导入导出 / 缓存页共用的本机卡片与附件数量 */
  summary?: DataSummary;
  /** 关闭弹窗（回到打开设置前的视图） */
  onClose: () => void;
  /** 上层还有搜索弹层时暂停 Esc 关闭，避免一次 Esc 关掉两层 */
  paused?: boolean;
}

const FOCUSABLE =
  'button:not(:disabled), select:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

export function SettingsView({
  theme,
  font,
  onFont,
  sync,
  cb,
  desktop = false,
  tags = [],
  summary = EMPTY_SUMMARY,
  onClose,
  paused = false,
}: Props) {
  const [section, setSection] = useState<SettingsSection>('general');
  const dialogRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const loggedIn = sync.email !== null;
  const groups = visibleSettingsSections({ desktop, loggedIn });
  const active = resolveSettingsSection(section, groups);
  const meta = SECTION_META[active];
  const status: RailStatus = loggedIn ? 'cloud' : desktop ? 'desktop' : 'local';
  // 同源 Web 未手填服务器地址时，账号面板仍应请求当前源；桌面端未连接时为空
  const accountBaseUrl = sync.baseUrl || (desktop || typeof window === 'undefined' ? '' : window.location.origin);

  // 切换分类后让右栏回到顶部，避免在新分类里停在上一分类的滚动位置
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
  }, [active]);

  // 设置弹窗样式只在打开时注入：16KB 的设置样式不占首屏样式预算（关闭即移除）
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.settingsCss = '';
    style.textContent = settingsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  // 打开时锁滚动、聚焦弹窗，关闭时把焦点还给触发按钮
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      if (prev && prev !== document.body && prev.isConnected) prev.focus();
      else document.querySelector<HTMLElement>('[data-settings-trigger]')?.focus();
    };
  }, []);

  // Esc 关闭 + Tab 焦点圈定在弹窗内（搜索弹层打开时不接管键盘，否则 Tab 会把焦点从搜索框抢回设置弹窗）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused) return;
      // 输入法组合期间的 Esc/Tab 交给输入法，不关闭设置弹窗
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      const current = document.activeElement;
      if (!current || !root.contains(current)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (current === first || current === root)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && current === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, paused]);

  return (
    <div
      className="settings-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="settings-modal pop-in"
        role="dialog"
        aria-modal="true"
        aria-label={COPY.settingsTitle}
        tabIndex={-1}
      >
        <SettingsRail groups={groups} active={active} status={status} onSelect={setSection} paneId="settings-pane" />
        <section ref={paneRef} id="settings-pane" className="settings-pane" aria-labelledby="settings-pane-title">
          <header className="settings-pane-head">
            <div className="min-w-0">
              <h1 id="settings-pane-title" className="settings-pane-title">{meta.label}</h1>
              <p className="settings-pane-sub">{meta.sub}</p>
            </div>
            <button
              type="button"
              className="settings-close"
              aria-label={COPY.settingsClose}
              title={COPY.settingsClose}
              onClick={onClose}
            >
              <IconClose size={16} />
            </button>
          </header>
          <div key={active} className="settings-pane-body animate-in">
            {active === 'general' && (
              <SettingsAppearance theme={theme} font={font} onTheme={cb.setTheme} onFont={onFont} />
            )}
            {active === 'smart' && <SettingsSmart />}
            {active === 'shortcuts' && <SettingsShortcuts desktop={desktop} />}
            {active === 'sync' && (
              <SettingsSync sync={sync} cb={cb} desktop={desktop} onOpenAccount={() => setSection('account')} />
            )}
            {active === 'review' && <SettingsReview tags={tags} />}
            {active === 'transfer' && <SettingsTransfer cb={cb} summary={summary} />}
            {active === 'dedupe' && <SettingsDedupe cb={cb} summary={summary} />}
            {active === 'storage' && <SettingsStorage cb={cb} summary={summary} cloud={loggedIn} />}
            {active === 'account' && (
              <AccountSecurityPanel baseUrl={accountBaseUrl} onChangePassword={cb.changePassword} onDeleteAccount={cb.deleteAccount} />
            )}
            {active === 'changelog' && <SettingsChangelog />}
            {active === 'about' && (
              <SettingsAbout desktop={desktop} onOpenChangelog={() => setSection('changelog')} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
