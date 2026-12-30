/** 侧栏主导航（ADR-0065）：记录 / 回看 / 书写 / 思考四组，分组标题可折叠（只存本机）；单独成文件避免 Sidebar 触达 600 行红线 */
import { useCallback, useState, type ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconBook, IconChevron, IconLearn } from '../icons/Icon.tsx';
import { IconDocs } from '../icons/IconDocs.tsx';
import { DOCS_NAV_COPY } from '../../design/docsNavCopy.ts';
import { RECALL_NAV_COPY } from '../../design/recallCopy.ts';
import type { NavKey } from '../../app/router.ts';
import {
  isRecallView,
  loadNavGroups,
  navGroupOf,
  saveNavGroups,
  toggleNavGroup,
  type NavGroupId,
  type NavGroupsOpen,
} from '../../domain/prefs/navGroups.ts';

type IconComp = typeof IconBook;

interface NavItemDef {
  key: NavKey;
  route: string;
  label: string;
  icon: IconComp;
}

interface NavGroupDef {
  id: NavGroupId;
  label: string;
  items: NavItemDef[];
}

/** 回看组（M174-03 / ADR-0065）：收敛为「回看台」单入口（→ #/review 今日）；第二级时间尺度只在五个回看页顶的镜头条里 */
const RECALL_ITEMS: NavItemDef[] = [
  { key: 'review', route: '#/review', label: RECALL_NAV_COPY.navHub, icon: IconBook },
];

/** 回看台单入口在五个回看路由上都算当前页（本周 / 漫步 / 地图 / 统计由页内镜头条表达） */
function isNavItemActive(item: NavItemDef, nav: NavKey): boolean {
  return item.key === 'review' ? isRecallView(nav) : nav === item.key;
}

const NAV_GROUPS: readonly NavGroupDef[] = [
  { id: 'record', label: COPY.navGroupRecord, items: [] },
  { id: 'recall', label: COPY.navGroupRecall, items: RECALL_ITEMS },
  {
    id: 'write',
    label: COPY.navGroupWrite,
    items: [{ key: 'docs', route: '#/docs', label: DOCS_NAV_COPY.navDocs, icon: IconDocs }],
  },
  {
    id: 'think',
    label: COPY.navGroupThink,
    items: [{ key: 'learn', route: '#/learn', label: COPY.navLearn, icon: IconLearn }],
  },
];

function NavItemButton({ item, active, onGo }: { item: NavItemDef; active: boolean; onGo: (route: string) => void }) {
  const Icon = item.icon;
  return (
    <button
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
}

interface Props {
  nav: NavKey;
  onGo: (route: string) => void;
  /** 「记录」组内容（全部笔记、分类子项、置顶 / 全部标签树、主题、回收站），由 Sidebar 负责状态 */
  record: ReactNode;
}

export function SideNav({ nav, onGo, record }: Props) {
  const [groupsOpen, setGroupsOpen] = useState<NavGroupsOpen>(() => loadNavGroups());
  const activeGroup = navGroupOf(nav);
  const onToggle = useCallback((id: NavGroupId) => {
    setGroupsOpen((prev) => {
      const next = toggleNavGroup(prev, id);
      saveNavGroups(next);
      return next;
    });
  }, []);
  return (
    <nav className="side-nav mt-5 flex flex-col" aria-label={COPY.navMainLabel}>
      {NAV_GROUPS.map((group) => {
        const open = groupsOpen[group.id];
        const active = activeGroup === group.id;
        const bodyId = `side-group-${group.id}`;
        return (
          <section key={group.id} className={`nav-group${active ? ' is-current' : ''}`}>
            <button
              type="button"
              onClick={() => onToggle(group.id)}
              aria-expanded={open}
              aria-controls={open ? bodyId : undefined}
              className="nav-group-toggle"
            >
              <span className="nav-group-label">{group.label}</span>
              {active && !open && <span className="nav-group-dot" aria-hidden="true" />}
              <IconChevron size={12} className={`nav-group-chevron${open ? ' is-open' : ''}`} />
            </button>
            {open && (
              <div id={bodyId} className="nav-group-body">
                {group.id === 'record'
                  ? record
                  : group.items.map((item) => (
                      <NavItemButton key={item.key} item={item} active={isNavItemActive(item, nav)} onGo={onGo} />
                    ))}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );
}
