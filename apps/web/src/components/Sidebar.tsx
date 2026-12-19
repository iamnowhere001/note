import { COPY } from '../copy.ts';
import type { HeatCell, TagCount } from '../view.ts';
import { IconBook, IconChart, IconList, IconShuffle, IconSliders, IconTrash } from './Icon.tsx';

export type NavKey = 'all' | 'review' | 'random' | 'stats' | 'trash' | 'settings' | 'tag';

interface Props {
  nav: NavKey;
  activeTag: string | null;
  stats: { total: number; chars: number; days: number };
  tags: TagCount[];
  heat: HeatCell[];
  open: boolean;
  onNavigate: (route: string) => void;
  onSearch: () => void;
  onClose: () => void;
}

const NAV_ITEMS: Array<{ key: NavKey; route: string; label: string; icon: typeof IconList }> = [
  { key: 'all', route: '#/', label: COPY.navAll, icon: IconList },
  { key: 'review', route: '#/review', label: COPY.navReview, icon: IconBook },
  { key: 'random', route: '#/random', label: COPY.navRandom, icon: IconShuffle },
  { key: 'stats', route: '#/stats', label: COPY.navStats, icon: IconChart },
];

const HEAT_ALPHA = [0.08, 0.3, 0.5, 0.75, 1] as const;

function MiniHeatmap({ cells }: { cells: HeatCell[] }) {
  const recent = cells.slice(-7 * 10);
  return (
    <div className="px-1.5">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[10.5px] tracking-[0.16em] text-[var(--ink-muted)]">{COPY.sideHeatTitle}</span>
        <span className="text-[10.5px] text-[var(--ink-muted)] opacity-70">{COPY.sideHeatRange}</span>
      </div>
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" aria-hidden="true">
        {recent.map((c) => (
          <span
            key={c.date}
            className="h-[6px] w-[6px] rounded-[2px]"
            style={{
              background: c.level === 0 ? 'var(--line)' : 'var(--accent)',
              opacity: c.level === 0 ? 0.75 : HEAT_ALPHA[c.level],
            }}
          />
        ))}
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-1.5 px-2 first:pl-1.5">
      <span className="tabular font-display text-[19px] leading-none font-semibold text-[var(--ink)]">{value}</span>
      <span className="text-[10.5px] tracking-[0.14em] text-[var(--ink-muted)]">{label}</span>
    </div>
  );
}

export function Sidebar({ nav, activeTag, stats, tags, heat, open, onNavigate, onSearch, onClose }: Props) {
  const go = (route: string) => {
    onNavigate(route);
    onClose();
  };
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-[var(--scrim)] md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        className={`sidebar fixed inset-y-0 left-0 z-40 flex w-[268px] shrink-0 flex-col overflow-y-auto px-4 pt-5 pb-6 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:z-auto md:h-screen md:w-[252px] md:translate-x-0 md:self-start ${
          open ? 'translate-x-0 shadow-[var(--shadow-overlay)]' : '-translate-x-full md:translate-x-0'
        }`}
        aria-label="侧栏"
      >
        <div className="flex items-center justify-between px-1.5">
          <button type="button" onClick={() => go('#/')} className="brand-word" aria-label={COPY.appName}>
            {COPY.appName}
            <span className="brand-dot">.</span>
          </button>
          <button
            type="button"
            onClick={onSearch}
            className="kbd cursor-pointer gap-1 transition-colors hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            aria-label="搜索（⌘K）"
          >
            <span>⌘</span>
            <span>K</span>
          </button>
        </div>

        <div className="mt-6 grid grid-cols-3 divide-x divide-[var(--line-hair)] px-0.5">
          <Stat value={String(stats.total)} label="卡片" />
          <Stat value={(stats.chars / 10000).toFixed(1)} label="万字" />
          <Stat value={String(stats.days)} label="天" />
        </div>

        <div className="mt-5 border-t border-[var(--line-hair)] pt-4">
          <MiniHeatmap cells={heat} />
        </div>

        <nav className="mt-5 flex flex-col gap-0.5 border-t border-[var(--line-hair)] pt-4" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active = nav === item.key;
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.route)}
                aria-current={active ? 'page' : undefined}
                className={`nav-item ${active ? 'is-active' : ''}`}
              >
                <Icon className="nav-icon" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 px-1.5">
          <div className="side-label !px-0">标签</div>
          {tags.length === 0 ? (
            <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--ink-muted)] opacity-80">
              正文里写 #标签 就会出现在这里。
            </p>
          ) : (
            <ul className="mt-2 flex flex-col gap-0.5">
              {tags.slice(0, 40).map((t) => {
                const active = activeTag !== null && t.key === activeTag;
                return (
                  <li key={t.key}>
                    <button
                      type="button"
                      onClick={() => go(`#/tags/${encodeURIComponent(t.key)}`)}
                      className={`tag-item ${active ? 'is-active' : ''}`}
                    >
                      <span className="truncate">
                        <span className="mr-0.5 text-[var(--accent)] opacity-70">#</span>
                        {t.name}
                      </span>
                      <span className="tabular text-[11px] opacity-70">{t.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-auto flex flex-col gap-0.5 border-t border-[var(--line-hair)] px-0.5 pt-4">
          <button
            type="button"
            onClick={() => go('#/trash')}
            aria-current={nav === 'trash' ? 'page' : undefined}
            className={`nav-item text-[13px] ${nav === 'trash' ? 'is-active' : ''}`}
          >
            <IconTrash className="nav-icon" size={15} />
            {COPY.navTrash}
          </button>
          <button
            type="button"
            onClick={() => go('#/settings')}
            aria-current={nav === 'settings' ? 'page' : undefined}
            className={`nav-item text-[13px] ${nav === 'settings' ? 'is-active' : ''}`}
          >
            <IconSliders className="nav-icon" size={15} />
            {COPY.navSettings}
          </button>
        </div>
      </aside>
    </>
  );
}