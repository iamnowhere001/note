/** 侧栏主导航：每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计 / 思维工具 / 知识库，全部平级；单独成文件避免 Sidebar 触达 600 行红线 */
import { COPY } from '../../design/copy.ts';
import { IconBook, IconCalendar, IconChart, IconLearn, IconMap, IconShuffle } from '../icons/Icon.tsx';
import { IconDocs } from '../icons/IconDocs.tsx';
import { DOCS_NAV_COPY } from '../../design/docsNavCopy.ts';
import type { NavKey } from '../../app/router.ts';

const NAV_ITEMS: Array<{ key: NavKey; route: string; label: string; icon: typeof IconBook }> = [
  { key: 'review', route: '#/review', label: COPY.navReview, icon: IconBook },
  { key: 'weekly', route: '#/weekly', label: COPY.navWeekly, icon: IconCalendar },
  { key: 'random', route: '#/random', label: COPY.navRandom, icon: IconShuffle },
  { key: 'map', route: '#/map', label: COPY.navCognitiveMap, icon: IconMap },
  { key: 'stats', route: '#/stats', label: COPY.navStats, icon: IconChart },
  { key: 'learn', route: '#/learn', label: COPY.navLearn, icon: IconLearn },
  { key: 'docs', route: '#/docs', label: DOCS_NAV_COPY.navDocs, icon: IconDocs },
];

export function SideNav({ nav, onGo }: { nav: NavKey; onGo: (route: string) => void }) {
  return (
    <>
      {NAV_ITEMS.map((item) => {
        const active = nav === item.key;
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onGo(item.route)}
            data-view-prefetch={item.key}
            aria-current={active ? 'page' : undefined}
            className={`nav-item ${active ? 'is-active' : ''}`}
          >
            <Icon className="nav-icon" />
            {item.label}
          </button>
        );
      })}
    </>
  );
}
