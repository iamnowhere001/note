/** 「全部笔记」下的分类子项（无标签 / 有图片 / 有链接），右侧展示各分类笔记数 */
import { categoryLabel } from '../../design/copy.ts';
import type { NoteCategory } from '../../domain/notes/categoryFilter.ts';
import { categoryHash } from '../../app/router.ts';
import { IconImage, IconLink, IconTag } from '../icons/Icon.tsx';

const CATEGORY_KEYS: readonly NoteCategory[] = ['untagged', 'has-image', 'has-link'];

function categoryIcon(category: NoteCategory): typeof IconTag {
  if (category === 'has-image') return IconImage;
  if (category === 'has-link') return IconLink;
  return IconTag;
}

interface Props {
  counts: Record<NoteCategory, number>;
  activeCategory: NoteCategory | null;
  onSelect: (route: string) => void;
}

export function CategoryNav({ counts, activeCategory, onSelect }: Props) {
  return (
    <ul id="nav-category-list" className="nav-children">
      {CATEGORY_KEYS.map((key) => {
        const active = activeCategory === key;
        const Icon = categoryIcon(key);
        return (
          <li key={key} className="tag-node">
            <div className={`tag-row${active ? ' is-active' : ''}`}>
              <button
                type="button"
                onClick={() => onSelect(categoryHash(key))}
                aria-current={active ? 'page' : undefined}
                className="tag-item"
              >
                <span className="tag-item-label">
                  <span className="tag-lead">
                    <Icon size={13} />
                  </span>
                  <span className="tag-name">{categoryLabel(key)}</span>
                </span>
                <span className="tag-row-meta">
                  <span className={`tag-count tabular${counts[key] === 0 ? ' is-zero' : ''}`}>{counts[key]}</span>
                </span>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}