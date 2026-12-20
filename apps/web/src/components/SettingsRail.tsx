/** 设置页左栏：分类导航（纸页式分组）+ 底部状态卡 */
import { useEffect, useRef } from 'react';
import { COPY } from '../design/copy.ts';
import type { SettingsNavGroup, SettingsSection } from '../domain/prefs/settingsNav.ts';
import {
  IconArchive,
  IconBook,
  IconCloud,
  IconHistory,
  IconInfo,
  IconKeyboard,
  IconLock,
  IconMonitor,
  IconShield,
  IconSliders,
} from './Icon.tsx';

export interface SectionMeta {
  label: string;
  sub: string;
  icon: typeof IconSliders;
}

export const SECTION_META: Record<SettingsSection, SectionMeta> = {
  general: { label: COPY.settingsSecGeneral, sub: COPY.settingsSecGeneralSub, icon: IconSliders },
  shortcuts: { label: COPY.settingsSecShortcuts, sub: COPY.settingsSecShortcutsSub, icon: IconKeyboard },
  sync: { label: COPY.settingsSecSync, sub: COPY.settingsSecSyncSub, icon: IconCloud },
  review: { label: COPY.settingsSecReview, sub: COPY.settingsSecReviewSub, icon: IconBook },
  data: { label: COPY.settingsSecData, sub: COPY.settingsSecDataSub, icon: IconArchive },
  account: { label: COPY.settingsSecAccount, sub: COPY.settingsSecAccountSub, icon: IconShield },
  changelog: { label: COPY.settingsSecChangelog, sub: COPY.settingsSecChangelogSub, icon: IconHistory },
  about: { label: COPY.settingsSecAbout, sub: COPY.settingsSecAboutSub, icon: IconInfo },
};

export type RailStatus = 'local' | 'cloud' | 'desktop';

interface Props {
  groups: SettingsNavGroup[];
  active: SettingsSection;
  status: RailStatus;
  onSelect: (section: SettingsSection) => void;
}

const FOOT: Record<RailStatus, { title: string; desc: string; icon: typeof IconSliders }> = {
  local: { title: COPY.railLocalTitle, desc: COPY.railLocalDesc, icon: IconLock },
  cloud: { title: COPY.railCloudTitle, desc: COPY.railCloudDesc, icon: IconCloud },
  desktop: { title: COPY.railDesktopTitle, desc: COPY.railDesktopDesc, icon: IconMonitor },
};

export function SettingsRail({ groups, active, status, onSelect }: Props) {
  const foot = FOOT[status];
  const FootIcon = foot.icon;
  const railRef = useRef<HTMLElement>(null);
  // 窄屏分类条横向滚动：切换分类时把当前项滚入视野
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || rail.scrollWidth <= rail.clientWidth) return;
    const el = rail.querySelector<HTMLElement>('.settings-nav-item.is-active');
    if (!el) return;
    const er = el.getBoundingClientRect();
    const rr = rail.getBoundingClientRect();
    if (er.left < rr.left + 12 || er.right > rr.right - 12) {
      rail.scrollTo({ left: rail.scrollLeft + (er.left - rr.left) - (rr.width - er.width) / 2, behavior: 'smooth' });
    }
  }, [active]);
  return (
    <aside className="settings-rail" ref={railRef}>
      <div className="settings-rail-head">
        <div className="settings-rail-title">{COPY.settingsTitle}</div>
      </div>

      <nav className="settings-nav" aria-label={COPY.settingsNavLabel}>
        {groups.map((group, gi) => (
          <div key={group.key} className="settings-nav-group">
            {gi > 0 && <span className="settings-nav-sep" aria-hidden="true" />}
            {group.items.map((key) => {
              const meta = SECTION_META[key];
              const Icon = meta.icon;
              const isActive = key === active;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  className={`settings-nav-item${isActive ? ' is-active' : ''}`}
                  onClick={() => onSelect(key)}
                >
                  <Icon size={16} className="settings-nav-icon" />
                  {meta.label}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="settings-rail-foot">
        <FootIcon size={16} className="settings-rail-foot-icon" />
        <div className="min-w-0">
          <div className="settings-rail-foot-title">{foot.title}</div>
          <div className="settings-rail-foot-desc">{foot.desc} · v{__NOTE_VERSION__}</div>
        </div>
      </div>
    </aside>
  );
}
