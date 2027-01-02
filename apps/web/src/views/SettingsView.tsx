/** 设置弹窗：居中浮层（左分类导航 · 右分组行），按环境与登录态收敛分类；Esc / 遮罩 / 关闭按钮退出 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { ACCOUNT_SECURITY_HEADING } from '../design/accountSecurityCopy.ts';
import {
  resolveSettingsSection,
  settingsSectionFromHash,
  visibleSettingsSections,
  type SettingsSection,
} from '../domain/prefs/settingsNav.ts';
import type { FontPrefs } from '../domain/prefs/fontPrefs.ts';
import { desktopSettingsEnabled, type SettingsPlatform } from '../design/platformCopy.ts';
import type { NoteView, TagCount } from '../domain/notes/view.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import type { DataSummary, SettingsCallbacks, SyncUiState, ThemeMode } from '../types.ts';
import { AccountSecurityPanel } from '../components/settings/AccountSecurityPanel.tsx';
import { IconClose } from '../components/icons/Icon.tsx';
import { SettingsAbout } from '../components/settings/SettingsAbout.tsx';
import { SettingsAppearance } from '../components/settings/SettingsAppearance.tsx';
import { SettingsChangelog } from '../components/settings/SettingsChangelog.tsx';
import { SettingsDedupe } from '../components/settings/SettingsDedupe.tsx';
import { SettingsNetwork } from '../components/settings/SettingsNetwork.tsx';
import { SettingsRail, SECTION_META, type RailStatus } from '../components/settings/SettingsRail.tsx';
import { SettingsReview } from '../components/settings/SettingsReview.tsx';
import { SettingsShortcuts } from '../components/settings/SettingsShortcuts.tsx';
import { SettingsSmart } from '../components/settings/SettingsSmart.tsx';
import { SettingsStorage } from '../components/settings/SettingsStorage.tsx';
import { SettingsSync } from '../components/settings/SettingsSync.tsx';
import { SettingsTrash } from '../components/settings/SettingsTrash.tsx';
import { SettingsTransfer } from '../components/settings/SettingsTransfer.tsx';
import settingsCss from '../styles/settings.css?inline';
import '../styles/page.css';
import { useDialogA11y } from '../components/ui/useDialogA11y.ts';
import { useBackHandler } from '../app/useBackHandler.ts';
import { BACK_PRIORITY } from '../app/backStack.ts';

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
  /** 智能页「我的笔记」试算与回收站共用的真实笔记列表（只读） */
  notes?: readonly NoteView[];
  /** 设置 › 数据 › 回收站：本机笔记 / 知识库 / 文档的恢复与彻底删除 */
  trash: {
    now: number;
    store: WebNoteStore;
    version: number;
    onRestore: (id: string) => void;
    onDeleteForever: (id: string) => void;
    onEmptyTrash: (ids: string[]) => void;
    onTag: (name: string) => void;
    refresh?: () => void;
  };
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
  notes = [],
  trash,
  onClose,
  paused = false,
}: Props) {
  const [section, setSection] = useState<SettingsSection>(
    () => settingsSectionFromHash(typeof window === 'undefined' ? '' : window.location.hash) ?? 'general',
  );
  const dialogRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const loggedIn = sync.email !== null;
  const desktopSettings = desktopSettingsEnabled(desktop, platform);
  const groups = visibleSettingsSections({ desktop, loggedIn });
  const active = resolveSettingsSection(section, groups);
  const meta = SECTION_META[active];
  const sub = active === 'sync' && loggedIn ? COPY.settingsSecSyncConnectedSub : meta.sub;
  const status: RailStatus = loggedIn
    ? 'cloud'
    : sync.sessionExpired
      ? 'expired'
      : platform === 'android'
        ? 'android'
        : desktop
          ? 'desktop'
          : 'local';
  const [openPasswordTick, setOpenPasswordTick] = useState(0);
  // 账号与安全并入「同步」分类：账号卡的「账号与安全」滚到页内账号区并展开修改密码
  const openAccount = () => {
    document.getElementById('settings-account-security')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setOpenPasswordTick((n) => n + 1);
  };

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

  // Android 返回键：设置弹窗优先关闭
  useBackHandler('settings', BACK_PRIORITY.settings, true, onClose);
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
        <SettingsRail groups={groups} active={active} status={status} onSelect={setSection} paneId="settings-pane" />
        <section ref={paneRef} id="settings-pane" className="settings-pane" aria-labelledby="settings-pane-title">
          <header className="settings-pane-head">
            <div className="min-w-0">
              <h1 id="settings-pane-title" className="settings-pane-title">
                {meta.label}
              </h1>
              {sub && <p className="settings-pane-sub">{sub}</p>}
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
          <div key={active} className={`settings-pane-body animate-in${active === 'sync' ? ' is-sync' : ''}`}>
            {active === 'general' && (
              <>
                <SettingsAppearance
                  theme={theme}
                  font={font}
                  onTheme={cb.setTheme}
                  onFont={onFont}
                  platform={platform}
                />
                <SettingsReview tags={tags} />
              </>
            )}
            {active === 'smart' && <SettingsSmart notes={notes} />}
            {active === 'shortcuts' && <SettingsShortcuts desktop={desktopSettings} platform={platform} />}
            {active === 'network' && <SettingsNetwork desktop={desktopSettings} platform={platform} />}
            {active === 'sync' && (
              <>
                <SettingsSync sync={sync} cb={cb} desktop={desktop} platform={platform} onOpenAccount={openAccount} />
                {loggedIn && (
                  <section
                    id="settings-account-security"
                    className="settings-chapter"
                    aria-label={ACCOUNT_SECURITY_HEADING.title}
                  >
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
            {active === 'transfer' && <SettingsTransfer cb={cb} summary={summary} />}
            {active === 'dedupe' && <SettingsDedupe cb={cb} summary={summary} />}
            {active === 'storage' && <SettingsStorage cb={cb} summary={summary} cloud={loggedIn} platform={platform} />}
            {active === 'trash' && <SettingsTrash {...trash} notes={notes} />}
            {active === 'changelog' && <SettingsChangelog />}
            {active === 'about' && <SettingsAbout desktop={desktop} platform={platform} />}
          </div>
        </section>
      </div>
    </div>
  );
}
