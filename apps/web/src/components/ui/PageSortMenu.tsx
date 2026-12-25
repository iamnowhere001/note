import { COPY } from '../../design/copy.ts';
import type { TagSort } from '../../domain/tags/tagView.ts';
import { IconSort } from '../icons/Icon.tsx';
import { MenuItem, MenuSubTrigger, MenuSubmenuPanel } from './Menu.tsx';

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
    <MenuSubTrigger
      id="sort"
      expanded={expanded}
      onActivate={onActivate}
      onHover={onHover}
      icon={<IconSort size={15} className="tag-menu-icon" />}
    >
      <span className="tag-menu-labels">
        <span>{COPY.tagPageSort}</span>
        <span className="tag-menu-cur">{SORT_LABELS[sort]}</span>
      </span>
    </MenuSubTrigger>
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
    <MenuSubmenuPanel
      id="sort"
      ariaLabel={COPY.tagPageSort}
      compact={compact}
      pos={pos}
      width={width}
      floatingClassName="tag-menu tag-page-menu-sub"
    >
      {SORT_OPTIONS.map((s) => (
        <MenuItem
          key={s}
          className="tag-menu-item"
          radio
          checked={sort === s}
          checkIcon
          labelClassName="min-w-0 flex-1 truncate"
          onClick={() => onSelect(s)}
        >
          {SORT_LABELS[s]}
        </MenuItem>
      ))}
    </MenuSubmenuPanel>
  );
}