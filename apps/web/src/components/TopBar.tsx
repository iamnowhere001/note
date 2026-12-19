import { COPY } from '../copy.ts';
import { IconMenu, IconSearch } from './Icon.tsx';

export interface TopBarProps {
  statusText: string;
  syncError: string | null;
  showError: boolean;
  /** 设置页等宽版面：与主内容列同宽对齐 */
  wide?: boolean;
  onOpenSidebar: () => void;
  onHome: () => void;
  onSearch: () => void;
}

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

function todayLabel(): string {
  const d = new Date();
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${WEEK[d.getDay()]}`;
}

/** 顶栏：与正文列同宽对齐；移动端导航入口 + 同步状态（不打断用户，不用弹窗） */
export function TopBar({ statusText, syncError, showError, wide = false, onOpenSidebar, onHome, onSearch }: TopBarProps) {
  const dot = syncError && showError ? 'bg-[var(--danger)]' : statusText === COPY.syncDone ? 'bg-[var(--accent)]' : 'bg-[var(--ink-muted)] opacity-60';
  const width = wide ? 'max-w-[1080px]' : 'max-w-[760px]';
  return (
    <header
      data-tauri-drag-region
      className="sticky top-0 z-20 border-b border-[var(--line-hair)] bg-[var(--bg)]/85 backdrop-blur-md md:static md:border-0 md:bg-transparent md:backdrop-blur-none"
    >
      <div className={`mx-auto flex w-full ${width} items-center justify-between gap-3 px-4 py-2.5 md:px-8 md:pt-6 md:pb-0`}>
        <div className="flex items-center gap-1 md:hidden">
          <button type="button" onClick={onOpenSidebar} aria-label="打开导航" className="icon-btn -ml-2">
            <IconMenu />
          </button>
          <button type="button" onClick={onHome} className="brand-word !text-[19px]">
            {COPY.appName}
            <span className="brand-dot">.</span>
          </button>
        </div>
        <time data-tauri-drag-region className="hidden select-none font-display text-[12.5px] tracking-[0.12em] text-[var(--ink-muted)] md:block">
          {todayLabel()}
        </time>
        <div className="ml-auto flex min-h-[36px] items-center gap-2">
          <button
            type="button"
            onClick={onSearch}
            className="search-trigger hidden md:inline-flex"
            aria-label="搜索（⌘K）"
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
          <button type="button" onClick={onSearch} className="icon-btn -mr-2 md:hidden" aria-label="搜索">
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
