/** 设置弹窗：居中浮层（左分类导航 · 右分组行），按环境与登录态收敛分类；Esc / 遮罩 / 关闭按钮退出 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { ACCOUNT_SECURITY_HEADING } from '../design/accountSecurityCopy.ts';
import { resolveSettingsSection, settingsSectionFromHash, visibleSettingsSections, type SettingsSection } from '../domain/prefs/settingsNav.ts';
import type { FontPrefs } from '../domain/prefs/fontPrefs.ts';
import type { SettingsPlatform } from '../design/platformCopy.ts';
import type { TagCount } from '../domain/notes/view.ts';
import type { DataSummary, SettingsCallbacks, SyncUiState, ThemeMode } from '../types.ts';
import { AccountSecurityPanel } from '../components/AccountSecurityPanel.tsx';
import { IconClose, IconShield } from '../components/Icon.tsx';
import { SettingsAbout } from '../components/SettingsAbout.tsx';
import { SettingsAppearance } from '../components/SettingsAppearance.tsx';
import { SettingsChangelog } from '../components/SettingsChangelog.tsx';
import { SettingsDedupe } from '../components/SettingsDedupe.tsx';
import { SettingsNetwork } from '../components/SettingsNetwork.tsx';
import { SettingsRail, SECTION_META, type RailStatus } from '../components/SettingsRail.tsx';
import { SettingsReview } from '../components/SettingsReview.tsx';
import { SettingsShortcuts } from '../components/SettingsShortcuts.tsx';
import { SettingsSmart } from '../components/SettingsSmart.tsx';
import { SettingsStorage } from '../components/SettingsStorage.tsx';
import { SettingsSync } from '../components/SettingsSync.tsx';
import { SYNC_ANCHOR_IDS, SettingsSyncNav, type SyncJumpKey } from '../components/SettingsSyncNav.tsx';
import { SettingsTransfer } from '../components/SettingsTransfer.tsx';
import settingsCss from '../styles/settings.css?inline';
import '../styles/page.css';
import { useDialogA11y } from '../components/ui/useDialogA11y.ts';

const EMPTY_SUMMARY: DataSummary = { notes: 0, trashed: 0, attachments: 0 };

interface Props {
  theme: ThemeMode;
  font: FontPrefs;
  onFont: (next: FontPrefs) => void;
  sync: SyncUiState;
  cb: SettingsCallbacks;
  /** 桌面端本地模式：不显示服务器/登录，也不发网络请求 */
  desktop?: boolean;
  /** 当前运行环境（网页版 / macOS 客户端 / 其他桌面客户端）：决定平台标识与网页版下载引导 */
  platform: SettingsPlatform;
  /** 回顾偏好里的范围标签候选 */
  tags?: TagCount[];
  /** 导入导出 / 缓存页共用的本机笔记与附件数量 */
  summary?: DataSummary;
  /** 关闭弹窗（回到打开设置前的视图） */
  onClose: () => void;
  /** 上层还有搜索弹层时暂停 Esc 关闭，避免一次 Esc 关掉两层 */
  paused?: boolean;
}

export function SettingsView({
  theme,
  font,
  onFont,
  sync,
  cb,
  desktop = false,
  platform,
  tags = [],
  summary = EMPTY_SUMMARY,
  onClose,
  paused = false,
}: Props) {
  const [section, setSection] = useState<SettingsSection>(
    () => settingsSectionFromHash(typeof window === 'undefined' ? '' : window.location.hash) ?? 'general',
  );
  const dialogRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const loggedIn = sync.email !== null;
  const groups = visibleSettingsSections({ desktop, loggedIn });
  const active = resolveSettingsSection(section, groups);
  const meta = SECTION_META[active];
  const status: RailStatus = loggedIn ? 'cloud' : desktop ? 'desktop' : 'local';
  const [syncJump, setSyncJump] = useState<SyncJumpKey>('top');
  const [openPasswordTick, setOpenPasswordTick] = useState(0);

  // 同步页内快速跳转：顶部胶囊条 + 吸顶，随滚动位置高亮当前分区
  const jumpTo = (key: SyncJumpKey) => {
    setSyncJump(key);
    const pane = paneRef.current;
    if (!pane) return;
    if (key === 'top') {
      pane.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    document.getElementById(SYNC_ANCHOR_IDS[key])?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const trackSyncJump = () => {
    if (active !== 'sync') return;
    const pane = paneRef.current;
    if (!pane) return;
    const paneTop = pane.getBoundingClientRect().top;
    // 滚到底时最后一段（账号与安全）不一定能顶到吸顶线，按容器底部兜底高亮
    const atBottom = pane.scrollHeight > pane.clientHeight && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2;
    let next: SyncJumpKey = atBottom ? 'account' : 'top';
    if (!atBottom) {
      for (const key of ['devices', 'backup', 'account'] as const) {
        const el = document.getElementById(SYNC_ANCHOR_IDS[key]);
        if (el && el.getBoundingClientRect().top - paneTop <= 96) next = key;
      }
    }
    setSyncJump((prev) => (prev === next ? prev : next));
  };
  // 账号与安全并入「同步」分类：账号卡的「账号与安全」滚到页内账号区并展开修改密码
  const openAccount = () => {
    jumpTo('account');
    setOpenPasswordTick((n) => n + 1);
  };

  // 切换分类后让右栏回到顶部，避免在新分类里停在上一分类的滚动位置
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
    setSyncJump('top');
  }, [active]);

  // 设置弹窗样式只在打开时注入：16KB 的设置样式不占首屏样式预算（关闭即移除）
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.settingsCss = '';
    style.textContent = settingsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  // 锁滚动、聚焦弹窗、Tab 圈定、Esc 关闭；关闭时把焦点还给触发按钮（输入法组合期间不接管键盘）
  useDialogA11y(dialogRef, {
    onEscape: onClose,
    paused,
    fallbackFocusSelector: '[data-settings-trigger]',
  });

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
        <SettingsRail
          groups={groups}
          active={active}
          status={status}
          platform={platform}
          onSelect={setSection}
          paneId="settings-pane"
        />
        <section
          ref={paneRef}
          id="settings-pane"
          className="settings-pane"
          aria-labelledby="settings-pane-title"
          onScroll={trackSyncJump}
        >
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
            {active === 'sync' && loggedIn && (
              <SettingsSyncNav active={syncJump} deviceCount={sync.devices.length} onJump={jumpTo} />
            )}
            {active === 'general' && (
              <SettingsAppearance
                theme={theme}
                font={font}
                onTheme={cb.setTheme}
                onFont={onFont}
                platform={platform}
              />
            )}
            {active === 'smart' && <SettingsSmart />}
            {active === 'shortcuts' && <SettingsShortcuts desktop={desktop} />}
            {active === 'network' && <SettingsNetwork desktop={desktop} />}
            {active === 'sync' && (
              <>
                <SettingsSync sync={sync} cb={cb} desktop={desktop} onOpenAccount={openAccount} />
                {loggedIn && (
                  <section id="settings-account-security" className="settings-chapter" aria-labelledby="settings-account-security-title">
                    <header className="settings-chapter-head">
                      <span className="settings-chapter-icon" aria-hidden="true">
                        <IconShield size={17} />
                      </span>
                      <div className="min-w-0">
                        <h2 id="settings-account-security-title" className="settings-chapter-title">{ACCOUNT_SECURITY_HEADING.title}</h2>
                        <p className="settings-chapter-sub">{ACCOUNT_SECURITY_HEADING.desc}</p>
                      </div>
                    </header>
                    <div className="settings-chapter-body">
                      <AccountSecurityPanel
                        onChangePassword={cb.changePassword}
                        onDeleteAccount={cb.deleteAccount}
                        openPasswordTick={openPasswordTick}
                      />
                    </div>
                  </section>
                )}
              </>
            )}
            {active === 'review' && <SettingsReview tags={tags} />}
            {active === 'transfer' && <SettingsTransfer cb={cb} summary={summary} />}
            {active === 'dedupe' && <SettingsDedupe cb={cb} summary={summary} />}
            {active === 'storage' && (
              <SettingsStorage cb={cb} summary={summary} cloud={loggedIn} platform={platform} />
            )}
            {active === 'changelog' && <SettingsChangelog />}
            {active === 'about' && (
              <SettingsAbout desktop={desktop} platform={platform} onOpenChangelog={() => setSection('changelog')} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
