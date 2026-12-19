import { COPY } from '../copy.ts';
import type { HeatCell, TagCount } from '../view.ts';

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

const NAV_ITEMS: Array<{ key: NavKey; route: string; label: string }> = [
  { key: 'all', route: '#/', label: COPY.navAll },
  { key: 'review', route: '#/review', label: COPY.navReview },
  { key: 'random', route: '#/random', label: COPY.navRandom },
  { key: 'stats', route: '#/stats', label: COPY.navStats },
];

const HEAT_ALPHA = [0.08, 0.3, 0.5, 0.75, 1] as const;

function MiniHeatmap({ cells }: { cells: HeatCell[] }) {
  const recent = cells.slice(-7 * 10);
  return (
    <div className="mt-3 grid grid-flow-col grid-rows-7 gap-[3px]" aria-hidden="true">
      {recent.map((c) => (
        <span
          key={c.date}
          className="h-[7px] w-[7px] rounded-[2px]"
          style={{
            background: c.level === 0 ? 'var(--line)' : 'var(--accent)',
            opacity: c.level === 0 ? 1 : HEAT_ALPHA[c.level],
          }}
        />
      ))}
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
      {open && (
        <div className="fixed inset-0 z-30 bg-black/25 md:hidden" onClick={onClose} aria-hidden="true" />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] shrink-0 flex-col overflow-y-auto border-r border-[var(--line)] bg-[var(--bg)] px-5 pt-6 pb-8 transition-transform duration-150 md:static md:z-auto md:w-[240px] md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        aria-label="侧栏"
      >
        <div className="flex items-baseline justify-between">
          <button
            type="button"
            onClick={() => go('#/')}
            className="text-[20px] font-semibold tracking-tight text-[var(--ink)]"
          >
            {COPY.appName}
          </button>
          <button
            type="button"
            onClick={onSearch}
            className="tabular rounded-[8px] border border-[var(--line-strong)] px-2 py-[1px] text-[12px] text-[var(--ink-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink)]"
            aria-label="搜索（⌘K）"
          >
            ⌘ K
          </button>
        </div>

        <div className="tabular mt-5 flex items-baseline gap-3 text-[13px] text-[var(--ink-muted)]">
          <span>
            <strong className="text-[16px] font-semibold text-[var(--ink)]">{stats.total}</strong> 条
          </span>
          <span>
            <strong className="text-[16px] font-semibold text-[var(--ink)]">{(stats.chars / 10000).toFixed(1)}</strong> 万字
          </span>
          <span>
            <strong className="text-[16px] font-semibold text-[var(--ink)]">{stats.days}</strong> 天
          </span>
        </div>
        <MiniHeatmap cells={heat} />

        <nav className="mt-6 flex flex-col gap-[2px]" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active = nav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.route)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[40px] items-center rounded-[10px] px-3 text-left text-[15px] transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                    : 'text-[var(--ink)] hover:bg-[var(--accent-soft)]/60'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-6">
          <div className="px-3 text-[12px] font-medium tracking-wide text-[var(--ink-muted)]">{COPY.tagsTitle}</div>
          {tags.length === 0 ? (
            <p className="mt-2 px-3 text-[13px] text-[var(--ink-muted)]">正文里写 #标签 就会出现在这里。</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-[2px]">
              {tags.slice(0, 40).map((t) => {
                const active = activeTag !== null && t.key === activeTag;
                return (
                  <li key={t.key}>
                    <button
                      type="button"
                      onClick={() => go(`#/tags/${encodeURIComponent(t.key)}`)}
                      className={`flex min-h-[36px] w-full items-center justify-between gap-2 rounded-[10px] px-3 text-left text-[14px] ${
                        active ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink)] hover:bg-[var(--accent-soft)]/60'
                      }`}
                    >
                      <span className="truncate">
                        <span className="text-[var(--accent)]">#</span>
                        {t.name}
                      </span>
                      <span className="tabular text-[12px] text-[var(--ink-muted)]">{t.count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-auto flex flex-col gap-[2px] pt-6">
          <button
            type="button"
            onClick={() => go('#/trash')}
            className={`flex min-h-[40px] items-center rounded-[10px] px-3 text-left text-[14px] ${
              nav === 'trash' ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]' : 'text-[var(--ink-muted)] hover:bg-[var(--accent-soft)]/60 hover:text-[var(--ink)]'
            }`}
          >
            {COPY.navTrash}
          </button>
          <button
            type="button"
            onClick={() => go('#/settings')}
            className={`flex min-h-[40px] items-center rounded-[10px] px-3 text-left text-[14px] ${
              nav === 'settings' ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]' : 'text-[var(--ink-muted)] hover:bg-[var(--accent-soft)]/60 hover:text-[var(--ink)]'
            }`}
          >
            {COPY.navSettings}
          </button>
        </div>
      </aside>
    </>
  );
}
