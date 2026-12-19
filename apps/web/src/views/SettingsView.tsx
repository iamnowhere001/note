/** 设置页：纸页式双栏（左分类导航 · 右分组行），按环境与登录态收敛分类 */
import { useState } from 'react';
import { resolveSettingsSection, visibleSettingsSections, type SettingsSection } from '../settingsNav.ts';
import type { TagCount } from '../view.ts';
import type { SettingsCallbacks, SyncUiState, ThemeMode } from '../types.ts';
import { AccountSecurityPanel } from '../components/AccountSecurityPanel.tsx';
import { SettingsAppearance } from '../components/SettingsAppearance.tsx';
import { SettingsData } from '../components/SettingsData.tsx';
import { SettingsRail, SECTION_META, type RailStatus } from '../components/SettingsRail.tsx';
import { SettingsReview } from '../components/SettingsReview.tsx';
import { SettingsShortcuts } from '../components/SettingsShortcuts.tsx';
import { SettingsSync } from '../components/SettingsSync.tsx';

interface Props {
  theme: ThemeMode;
  sync: SyncUiState;
  cb: SettingsCallbacks;
  /** 桌面端本地模式：不显示服务器/登录，也不发网络请求 */
  desktop?: boolean;
  /** 回顾偏好里的范围标签候选 */
  tags?: TagCount[];
}

export function SettingsView({ theme, sync, cb, desktop = false, tags = [] }: Props) {
  const [section, setSection] = useState<SettingsSection>('general');
  const loggedIn = !desktop && sync.email !== null;
  const groups = visibleSettingsSections({ desktop, loggedIn });
  const active = resolveSettingsSection(section, groups);
  const meta = SECTION_META[active];
  const status: RailStatus = desktop ? 'desktop' : loggedIn ? 'cloud' : 'local';

  return (
    <div className="settings-sheet">
      <SettingsRail groups={groups} active={active} status={status} onSelect={setSection} />
      <section className="settings-pane" aria-label={meta.label}>
        <header className="settings-pane-head">
          <h1 className="settings-pane-title">{meta.label}</h1>
          <p className="settings-pane-sub">{meta.sub}</p>
        </header>
        <div key={active} className="settings-pane-body animate-in">
          {active === 'general' && <SettingsAppearance theme={theme} onTheme={cb.setTheme} />}
          {active === 'shortcuts' && <SettingsShortcuts desktop={desktop} />}
          {active === 'sync' && <SettingsSync sync={sync} cb={cb} desktop={desktop} />}
          {active === 'review' && <SettingsReview tags={tags} />}
          {active === 'data' && <SettingsData cb={cb} />}
          {active === 'account' && (
            <AccountSecurityPanel onChangePassword={cb.changePassword} onDeleteAccount={cb.deleteAccount} />
          )}
        </div>
      </section>
    </div>
  );
}
