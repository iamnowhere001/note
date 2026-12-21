import { useEffect, useRef, type ReactNode } from 'react';
import { COPY, WEEKDAY_SHORT } from '../design/copy.ts';
import { IconHome, IconMenu, IconSearch } from './Icon.tsx';

export interface TopCrumb {
  key: string;
  label: string;
}

export interface TopBarProps {
  statusText: string;
  syncError: string | null;
  showError: boolean;
  /** 设置页等宽版面：与主内容列同宽对齐 */
  wide?: boolean;
  /** 标签页面包屑（参考 flomo）：主页图标 / 各级标签；为空时左侧显示日期 */
  crumbs?: TopCrumb[];
  /** 当前标签页面包屑尾部的「∨」菜单入口（置顶/排序/来源/多选/导出/删除） */
  crumbMenu?: ReactNode;
  /** 桌面端更新入口（顶栏右侧紧凑按钮，点开弹层） */
  updateEntry?: ReactNode;
  onOpenSidebar: () => void;
  onHome: () => void;
  onCrumb?: (key: string) => void;
  onSearch: () => void;
}


function todayLabel(): { date: string; weekday: string } {
  const d = new Date();
  return { date: `${d.getMonth() + 1}月${d.getDate()}日`, weekday: `周${WEEKDAY_SHORT[(d.getDay() + 6) % 7]}` };
}

function Crumbs({ crumbs, onHome, onCrumb, crumbMenu, className }: { crumbs: TopCrumb[]; onHome: () => void; onCrumb?: (key: string) => void; crumbMenu?: ReactNode; className: string }) {
  return (
    <nav aria-label={COPY.tagBreadcrumb} className={`top-crumbs ${className}`}>
      <button type="button" onClick={onHome} aria-label={COPY.navAll} className="top-crumb-home">
        <IconHome size={18} />
      </button>
      {crumbs.map((c, i) => (
        <span key={c.key} className="inline-flex min-w-0 items-center gap-0.5">
          <span aria-hidden="true" className="top-crumb-sep">
            /
          </span>
          {i === crumbs.length - 1 ? (
            <>
              <span aria-current="page" className="top-crumb is-current truncate">
                {c.label}
              </span>
              {crumbMenu}
            </>
          ) : (
            <button type="button" onClick={() => onCrumb?.(c.key)} className="top-crumb truncate">
              {c.label}
            </button>
          )}
        </span>
      ))}
    </nav>
  );
}

/** 顶栏：与正文列同宽对齐；移动端导航入口 + 同步状态（不打断用户，不用弹窗） */
export function TopBar({ statusText, syncError, showError, wide = false, crumbs, crumbMenu, updateEntry, onOpenSidebar, onHome, onCrumb, onSearch }: TopBarProps) {
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const sync = () => {
      document.documentElement.style.setProperty('--topbar-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    };
    sync();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
    ro?.observe(el);
    window.addEventListener('resize', sync);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', sync);
      document.documentElement.style.removeProperty('--topbar-h');
    };
  }, []);
  const dot = syncError && showError ? 'bg-[var(--danger)]' : statusText === COPY.syncDone ? 'bg-[var(--accent)]' : 'bg-[var(--ink-muted)] opacity-60';
  const width = wide ? 'max-w-[1080px]' : 'max-w-[760px]';
  const hasCrumbs = !!crumbs && crumbs.length > 0;
  return (
    <header
      ref={headerRef}
      data-tauri-drag-region
      className="sticky top-0 z-20 border-b border-[var(--line-hair)] bg-[var(--bg)] md:static md:border-0 md:bg-transparent"
    >
      <div data-tauri-drag-region className={`mx-auto flex w-full ${width} items-center justify-between gap-3 px-4 py-2.5 md:px-8 md:pt-6 md:pb-0`}>
        <div className="flex min-w-0 items-center gap-1 md:hidden">
          <button type="button" onClick={onOpenSidebar} aria-label={COPY.navOpen} className="icon-btn -ml-2">
            <IconMenu />
          </button>
          {hasCrumbs ? (
            <Crumbs crumbs={crumbs ?? []} onHome={onHome} onCrumb={onCrumb} crumbMenu={crumbMenu} className="md:hidden" />
          ) : (
            <button type="button" onClick={onHome} className="brand-word !text-[19px]">
              {COPY.appName}
              <span className="brand-dot">.</span>
            </button>
          )}
        </div>
        {hasCrumbs ? (
          <Crumbs crumbs={crumbs ?? []} onHome={onHome} onCrumb={onCrumb} crumbMenu={crumbMenu} className="hidden md:flex" />
        ) : (
          <time data-tauri-drag-region className="masthead hidden select-none md:flex">
            <span className="masthead-date">{todayLabel().date}</span>
            <span className="masthead-rule" aria-hidden="true" />
            <span className="masthead-week">{todayLabel().weekday}</span>
          </time>
        )}
        <div className="ml-auto flex min-h-[36px] items-center gap-2">
          <button
            type="button"
            onClick={onSearch}
            className="search-trigger hidden md:inline-flex"
          >
            <IconSearch size={14} />
            <span>{COPY.searchTitle}</span>
            <span className="kbd" aria-hidden="true">
              ⌘K
            </span>
          </button>
          <span
            className="flex max-w-[340px] items-center gap-2 text-[11.5px] tracking-[0.04em] text-[var(--ink-muted)]"
            role="status"
            aria-live="polite"
          >
            {statusText && (
              <>
                <span className={`h-[5px] w-[5px] shrink-0 rounded-full ${dot}`} aria-hidden="true" />
                <span className="truncate">{statusText}</span>
              </>
            )}
          </span>
          {updateEntry}
          <button type="button" onClick={onSearch} className="icon-btn -mr-2 md:hidden" aria-label={COPY.searchFieldLabel}>
            <IconSearch />
          </button>
        </div>
      </div>
      {syncError && showError && (
        <div className={`mx-auto w-full ${width} px-4 md:px-8`}>
          <div className="mt-2 rounded-[10px] border border-[var(--danger)]/45 bg-[var(--surface)] px-3.5 py-2 text-[12px] text-[var(--danger)] shadow-[var(--shadow-xs)]">
            {syncError}
          </div>
        </div>
      )}
    </header>
  );
}
