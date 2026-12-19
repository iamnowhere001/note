import { COPY } from '../copy.ts';

export interface TopBarProps {
  statusText: string;
  syncError: string | null;
  showError: boolean;
  onOpenSidebar: () => void;
  onHome: () => void;
  onSearch: () => void;
}

/** 顶栏：移动端导航入口 + 同步状态（不打断用户，不用弹窗） */
export function TopBar({ statusText, syncError, showError, onOpenSidebar, onHome, onSearch }: TopBarProps) {
  return (
    <>
      <div className="flex items-center justify-between gap-3 px-4 pt-3 text-[12px] text-[var(--ink-muted)] md:px-8">
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="打开导航"
            className="min-h-[36px] min-w-[36px] rounded-[10px] border border-[var(--line-strong)] px-2 text-[var(--ink)]"
          >
            ☰
          </button>
          <button type="button" onClick={onHome} className="text-[16px] font-semibold text-[var(--ink)]">
            {COPY.appName}
          </button>
        </div>
        <div className="ml-auto flex min-h-[36px] items-center gap-3" role="status" aria-live="polite">
          {statusText && <span className="max-w-[360px] truncate">{statusText}</span>}
          <button
            type="button"
            onClick={onSearch}
            className="min-h-[36px] rounded-[8px] px-2 hover:bg-[var(--accent-soft)] hover:text-[var(--ink)] md:hidden"
            aria-label="搜索"
          >
            ⌕
          </button>
        </div>
      </div>
      {syncError && showError && (
        <div className="mx-4 mt-1 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-[12px] text-[var(--danger)] md:mx-8">
          {syncError}
        </div>
      )}
    </>
  );
}
