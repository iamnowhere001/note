import { COPY } from '../../design/copy.ts';
import type { TagSort } from '../../domain/tags/tagView.ts';
import { IconCheck, IconChevron, IconSort } from '../Icon.tsx';

export const SORT_LABELS: Record<TagSort, string> = {
  'created-desc': COPY.tagSortCreatedDesc,
  'created-asc': COPY.tagSortCreatedAsc,
  'updated-desc': COPY.tagSortUpdatedDesc,
  'updated-asc': COPY.tagSortUpdatedAsc,
};

const SORT_OPTIONS: readonly TagSort[] = ['created-desc', 'created-asc', 'updated-desc', 'updated-asc'];

interface TriggerProps {
  sort: TagSort;
  expanded: boolean;
  onActivate: (trigger: HTMLButtonElement) => void;
  onHover: (trigger: HTMLButtonElement) => void;
}

/** 标签页 / 全部笔记页题菜单共用的「排序方式」触发项（含当前排序摘要与右侧子菜单箭头） */
export function SortMenuTrigger({ sort, expanded, onActivate, onHover }: TriggerProps) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={expanded}
      data-subtrigger="sort"
      className="tag-menu-item tag-menu-trigger"
      onClick={(e) => onActivate(e.currentTarget)}
      onMouseEnter={(e) => onHover(e.currentTarget)}
    >
      <IconSort size={15} className="tag-menu-icon" />
      <span className="tag-menu-labels">
        <span>{COPY.tagPageSort}</span>
        <span className="tag-menu-cur">{SORT_LABELS[sort]}</span>
      </span>
      <IconChevron size={12} className="tag-menu-chevron" />
    </button>
  );
}

interface SubmenuProps {
  sort: TagSort;
  compact: boolean;
  pos: { left: number; top: number } | null;
  width: number;
  onSelect: (sort: TagSort) => void;
}

/** 排序子菜单：窄屏内联展开，桌面端由 useMenuPopover 定位浮在主菜单右侧 */
export function SortMenuSubmenu({ sort, compact, pos, width, onSelect }: SubmenuProps) {
  return (
    <div
      role="menu"
      aria-label={COPY.tagPageSort}
      data-submenu="sort"
      className={`tag-menu${compact ? ' tag-menu-sub-inline' : ' tag-page-menu-sub'}`}
      style={compact ? undefined : pos ? { left: pos.left, top: pos.top, width } : undefined}
    >
      {SORT_OPTIONS.map((s) => (
        <button
          key={s}
          type="button"
          role="menuitemradio"
          aria-checked={sort === s}
          className="tag-menu-item"
          onClick={() => onSelect(s)}
        >
          <span className="min-w-0 flex-1 truncate">{SORT_LABELS[s]}</span>
          {sort === s && <IconCheck size={14} className="tag-menu-check" />}
        </button>
      ))}
    </div>
  );
}
