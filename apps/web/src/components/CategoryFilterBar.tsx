import { COPY, categoryFilterSummary, categoryLabel } from '../design/copy.ts';
import type { NoteCategory } from '../domain/notes/categoryFilter.ts';
import { IconClose, IconImage, IconLink, IconTag } from './Icon.tsx';

interface Props {
  category: NoteCategory;
  count: number;
  onClear: () => void;
}

/** 分类筛选对应的图标（侧栏子项与筛选条共用） */
export function categoryIcon(category: NoteCategory): typeof IconTag {
  if (category === 'has-image') return IconImage;
  if (category === 'has-link') return IconLink;
  return IconTag;
}

/** 主列顶部的分类筛选条：分类 + 命中条数，右侧提供清除入口（顶栏主页图标同样可清除） */
export function CategoryFilterBar({ category, count, onClear }: Props) {
  const Icon = categoryIcon(category);
  return (
    <div className="date-filter" role="region" aria-label={COPY.categoryFilterLabel}>
      <span className="date-filter-icon" aria-hidden="true">
        <Icon size={15} />
      </span>
      <span className="date-filter-text">{categoryFilterSummary(categoryLabel(category), count)}</span>
      <button type="button" className="date-filter-clear" onClick={onClear}>
        <IconClose size={12} />
        {COPY.categoryFilterClear}
      </button>
    </div>
  );
}