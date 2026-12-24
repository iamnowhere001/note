/** 设置页左栏：分类导航（纸页式分组）+ 底部状态卡 */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { COPY } from '../design/copy.ts';
import { DEDUPE_COPY } from '../design/dedupeCopy.ts';
import { NETWORK_COPY } from '../design/networkCopy.ts';
import { settingsPlatformLabel, type SettingsPlatform } from '../design/platformCopy.ts';
import { IconGlobe } from './IconGlobe.tsx';
import {
  settingsSectionOrder,
  stepSettingsSection,
  type SettingsNavGroup,
  type SettingsSection,
} from '../domain/prefs/settingsNav.ts';
import {
  IconArchive,
  IconBook,
  IconCloud,
  IconCopy,
  IconDatabase,
  IconHistory,
  IconInfo,
  IconKeyboard,
  IconLock,
  IconMonitor,
  IconSliders,
  IconSparkles,
} from './Icon.tsx';

export interface SectionMeta {
  label: string;
  sub: string;
  icon: typeof IconSliders;
}

export const SECTION_META: Record<SettingsSection, SectionMeta> = {
  general: { label: COPY.settingsSecGeneral, sub: COPY.settingsSecGeneralSub, icon: IconSliders },
  smart: { label: COPY.settingsSecSmart, sub: COPY.settingsSecSmartSub, icon: IconSparkles },
  shortcuts: { label: COPY.settingsSecShortcuts, sub: COPY.settingsSecShortcutsSub, icon: IconKeyboard },
  network: { label: NETWORK_COPY.settingsSecNetwork, sub: NETWORK_COPY.settingsSecNetworkSub, icon: IconGlobe },
  sync: { label: COPY.settingsSecSync, sub: COPY.settingsSecSyncSub, icon: IconCloud },
  review: { label: COPY.settingsSecReview, sub: COPY.settingsSecReviewSub, icon: IconBook },
  transfer: { label: COPY.settingsSecTransfer, sub: COPY.settingsSecTransferSub, icon: IconArchive },
  dedupe: { label: DEDUPE_COPY.settingsSecDedupe, sub: DEDUPE_COPY.settingsSecDedupeSub, icon: IconCopy },
  storage: { label: COPY.settingsSecStorage, sub: COPY.settingsSecStorageSub, icon: IconDatabase },
  changelog: { label: COPY.settingsSecChangelog, sub: COPY.settingsSecChangelogSub, icon: IconHistory },
  about: { label: COPY.settingsSecAbout, sub: COPY.settingsSecAboutSub, icon: IconInfo },
};

export type RailStatus = 'local' | 'cloud' | 'desktop';

interface Props {
  groups: SettingsNavGroup[];
  active: SettingsSection;
  status: RailStatus;
  /** 当前运行环境：网页版 / macOS 客户端 / 其他桌面客户端 */
  platform: SettingsPlatform;
  onSelect: (section: SettingsSection) => void;
  /** 右栏内容区 id：分类按钮 aria-controls 指向它 */
  paneId?: string;
}

const GROUP_LABEL: Record<SettingsNavGroup['key'], string> = {
  prefs: COPY.settingsNavGroupPrefs,
  cloud: COPY.settingsNavGroupCloud,
  data: COPY.settingsNavGroupData,
  info: COPY.settingsNavGroupInfo,
};

const FOOT: Record<RailStatus, { title: string; desc: string; icon: typeof IconSliders }> = {
  local: { title: COPY.railLocalTitle, desc: COPY.railLocalDesc, icon: IconLock },
  cloud: { title: COPY.railCloudTitle, desc: COPY.railCloudDesc, icon: IconCloud },
  desktop: { title: COPY.railDesktopTitle, desc: COPY.railDesktopDesc, icon: IconMonitor },
};

export function SettingsRail({ groups, active, status, platform, onSelect, paneId }: Props) {
  const foot = FOOT[status];
  const FootIcon = foot.icon;
  const railRef = useRef<HTMLElement>(null);
  const itemRefs = useRef(new Map<SettingsSection, HTMLButtonElement>());
  const order = settingsSectionOrder(groups);

  const moveTo = (key: SettingsSection) => {
    onSelect(key);
    itemRefs.current.get(key)?.focus();
  };

  const onNavKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Home') {
      e.preventDefault();
      if (order[0]) moveTo(order[0]);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      const last = order[order.length - 1];
      if (last) moveTo(last);
      return;
    }
    const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (delta === 0) return;
    e.preventDefault();
    moveTo(stepSettingsSection(active, groups, delta));
  };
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

      <nav className="settings-nav" aria-label={COPY.settingsNavLabel} onKeyDown={onNavKeyDown}>
        {groups.map((group) => (
          <div key={group.key} className="settings-nav-group">
            <div className="settings-nav-caption">
              <span className="settings-nav-caption-label">{GROUP_LABEL[group.key]}</span>
            </div>
            {group.items.map((key) => {
              const meta = SECTION_META[key];
              const Icon = meta.icon;
              const isActive = key === active;
              return (
                <button
                  key={key}
                  ref={(el) => {
                    if (el) itemRefs.current.set(key, el);
                    else itemRefs.current.delete(key);
                  }}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  aria-controls={paneId}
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
        <div className="settings-rail-foot-top">
          <span className="settings-rail-foot-badge" aria-hidden="true">
            <FootIcon size={14} />
          </span>
          <div className="settings-rail-foot-head">
            <div className="settings-rail-foot-title">{foot.title}</div>
            <span className="settings-rail-foot-platform">{settingsPlatformLabel(platform)}</span>
          </div>
        </div>
        <div className="settings-rail-foot-desc">{foot.desc}</div>
        <div className="settings-rail-foot-version">v{__NOTE_VERSION__}</div>
      </div>
    </aside>
  );
}
