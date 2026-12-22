/** 侧栏主导航：每日回顾 / 每周回顾 / 随机漫步（下挂认知地图）/ 学习 / 统计；单独成文件避免 Sidebar 触达 600 行红线 */
import { COPY } from '../design/copy.ts';
import { IconBook, IconCalendar, IconChart, IconLearn, IconMap, IconShuffle } from './Icon.tsx';
import type { NavKey } from './Sidebar.tsx';

const NAV_ITEMS: Array<{ key: NavKey; route: string; label: string; icon: typeof IconBook }> = [
  { key: 'review', route: '#/review', label: COPY.navReview, icon: IconBook },
  { key: 'weekly', route: '#/weekly', label: COPY.navWeekly, icon: IconCalendar },
  { key: 'random', route: '#/random', label: COPY.navRandom, icon: IconShuffle },
  { key: 'learn', route: '#/learn', label: COPY.navLearn, icon: IconLearn },
  { key: 'stats', route: '#/stats', label: COPY.navStats, icon: IconChart },
];

export function SideNav({ nav, onGo }: { nav: NavKey; onGo: (route: string) => void }) {
  return (
    <>
      {NAV_ITEMS.map((item) => {
        const active = nav === item.key;
        const Icon = item.icon;
        if (item.key !== 'random') {
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onGo(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`nav-item ${active ? 'is-active' : ''}`}
            >
              <Icon className="nav-icon" />
              {item.label}
            </button>
          );
        }
        const mapActive = nav === 'map';
        return (
          <div key={item.key}>
            <button
              type="button"
              onClick={() => onGo(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`nav-item ${active ? 'is-active' : ''}`}
            >
              <Icon className="nav-icon" />
              {item.label}
            </button>
            <div className="nav-children">
              <button
                type="button"
                onClick={() => onGo('#/random/map')}
                aria-current={mapActive ? 'page' : undefined}
                className={`nav-item nav-item-sub${mapActive ? ' is-active' : ''}`}
              >
                <IconMap size={13} className="nav-icon" />
                {COPY.navCognitiveMap}
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}