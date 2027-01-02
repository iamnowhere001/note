import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COPY, syncStatusHint } from '../../design/copy.ts';
import { modifierKeyLabel } from '../../domain/prefs/shortcutPrefs.ts';
import { IconHome, IconMenu, IconSearch } from '../icons/Icon.tsx';

export interface TopCrumb {
  key: string;
  label: string;
}

export interface TopBarProps {
  statusText: string;
  syncError: string | null;
  showError: boolean;
  /** 错误横幅右侧的下一步动作（重新登录 / 重试 / 重新加载） */
  errorActionLabel?: string;
  onErrorAction?: () => void;
  /** 手机顶栏同步状态点击进入 设置 › 同步（M197-01） */
  onSyncStatus?: () => void;
  /** 设置页等宽版面：与主内容列同宽对齐 */
  wide?: boolean;
  /** 标签页面包屑（参考 flomo）：主页图标 / 各级标签 */
  crumbs?: TopCrumb[];
  /** 无面包屑时的桌面端左侧页题（如首页「全部笔记」，参考 flomo） */
  title?: string;
  /** 页题尾部的下拉菜单入口（全部笔记菜单） */
  titleMenu?: ReactNode;
  /** 当前标签页面包屑尾部的「∨」菜单入口（置顶/排序/来源/多选/导出/删除） */
  crumbMenu?: ReactNode;
  /** 页面自带大标题（每日回顾/统计等独立页）：顶栏只保留桌面拖动区与移动端菜单入口，去掉搜索/同步状态 */
  minimal?: boolean;
  /** 页面自带导航（知识库页）：不再显示移动端主侧栏入口 */
  hideMenu?: boolean;
  onOpenSidebar: () => void;
  onHome: () => void;
  onCrumb?: (key: string) => void;
  onSearch: () => void;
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
export function TopBar({ statusText, syncError, showError, errorActionLabel, onErrorAction, onSyncStatus, wide = false, crumbs, title, titleMenu, crumbMenu, minimal = false, hideMenu = false, onOpenSidebar, onHome, onCrumb, onSearch }: TopBarProps) {
  const headerRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const sync = () => {
      document.documentElement.style.setProperty('--topbar-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    };
    sync();
    const onScroll = () => setScrolled(window.scrollY > 0.5);
    onScroll();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
    ro?.observe(el);
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', onScroll);
      document.documentElement.style.removeProperty('--topbar-h');
    };
  }, []);
  const dot = syncError && showError ? 'bg-[var(--danger)]' : statusText === COPY.syncDone ? 'bg-[var(--accent)]' : 'bg-[var(--ink-muted)] opacity-60';
  // M143-01：顶栏内宽 / 左右留白跟随版心令牌与桌面分档（styles/layout-responsive.css）
  const width = wide ? 'topbar-inner is-wide' : 'topbar-inner';
  const hasCrumbs = !!crumbs && crumbs.length > 0;
  const mod = modifierKeyLabel(typeof navigator === 'undefined' ? '' : navigator.platform);
  return (
    <header
      ref={headerRef}
      data-tauri-drag-region
      className={`topbar sticky top-0${minimal ? ' is-minimal' : ''}${scrolled ? ' is-scrolled' : ''}`}
    >
      <div data-tauri-drag-region className={`${width} flex items-center justify-between gap-3 py-2 md:pt-3.5 md:pb-0`}>
        <div className="flex min-w-0 items-center gap-1 md:hidden">
          {!hideMenu && (
            <button type="button" onClick={onOpenSidebar} aria-label={COPY.navOpen} className="icon-btn -ml-2">
              <IconMenu />
            </button>
          )}
          {!minimal && (hasCrumbs ? (
            <Crumbs crumbs={crumbs ?? []} onHome={onHome} onCrumb={onCrumb} crumbMenu={crumbMenu} className="md:hidden" />
          ) : (
            <button type="button" onClick={onHome} className="brand-word !text-[19px]">
              {COPY.appName}
              <span className="brand-dot">.</span>
            </button>
          ))}
        </div>
        {!minimal && (hasCrumbs ? (
          <Crumbs crumbs={crumbs ?? []} onHome={onHome} onCrumb={onCrumb} crumbMenu={crumbMenu} className="hidden md:flex" />
        ) : title ? (
          <div className="top-heading hidden items-center md:flex">
            <h1 className="top-title select-none">{title}</h1>
            {titleMenu}
          </div>
        ) : null)}
        {!minimal && (
          <div className="ml-auto flex min-h-[36px] items-center gap-2">
            <button
              type="button"
              onClick={onSearch}
              className="search-trigger hidden md:inline-flex"
            >
              <IconSearch size={14} />
              <span>{COPY.searchTitle}</span>
              <span className="kbd" aria-hidden="true">
                {mod}K
              </span>
            </button>
            {statusText &&
              (onSyncStatus ? (
                <button
                  type="button"
                  onClick={onSyncStatus}
                  aria-label={syncStatusHint(statusText)}
                  className="flex min-h-[var(--control-touch)] max-w-[340px] items-center gap-2 border-0 bg-transparent p-0 text-left text-[11.5px] tracking-[0.04em] text-[var(--ink-muted)] md:hidden"
                >
                  <span className={`h-[5px] w-[5px] shrink-0 rounded-full ${dot}`} aria-hidden="true" />
                  <span className="truncate">{statusText}</span>
                </button>
              ) : (
                <span
                  className="flex max-w-[340px] items-center gap-2 text-[11.5px] tracking-[0.04em] text-[var(--ink-muted)] md:hidden"
                  role="status"
                  aria-live="polite"
                >
                  <span className={`h-[5px] w-[5px] shrink-0 rounded-full ${dot}`} aria-hidden="true" />
                  <span className="truncate">{statusText}</span>
                </span>
              ))}
            <button type="button" onClick={onSearch} className="icon-btn -mr-2 md:hidden" aria-label={COPY.searchFieldLabel}>
              <IconSearch />
            </button>
          </div>
        )}
      </div>
      {!minimal && syncError && showError && (
        <div className="notice-banner">
          <div
            role="alert"
            className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-[var(--danger)]/45 bg-[var(--surface)] px-3.5 py-2 text-[12px] text-[var(--danger)] shadow-[var(--shadow-xs)]"
          >
            <span className="min-w-0 flex-1 leading-relaxed">{syncError}</span>
            {errorActionLabel && onErrorAction && (
              <button type="button" onClick={onErrorAction} className="btn btn-line btn-sm shrink-0">
                {errorActionLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
