import { COPY } from '../../design/copy.ts';
import { IconChevron, IconSearch } from '../icons/Icon.tsx';

interface Props {
  /** 标签总数；为 0 时不显示搜索与排序入口 */
  total: number;
  /** 全部标签树是否展开 */
  open: boolean;
  onToggle: () => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  onOpenSort: () => void;
  /** 受控列表元素 id；列表未渲染时传 undefined，避免 aria-controls 指向不存在的节点 */
  controls?: string;
}

/** 侧栏「全部标签」栏：整行可点切换展开/收起，右侧放搜索与排序入口 */
export function TagAllBar({ total, open, onToggle, searchOpen, onToggleSearch, onOpenSort, controls }: Props) {
  return (
    <div className="side-head tag-all-head">
      <button
        type="button"
        className="tag-all-toggle"
        aria-expanded={open}
        aria-controls={controls}
        title={open ? COPY.tagCollapse : COPY.tagExpand}
        onClick={onToggle}
      >
        <span>{COPY.allTagsTitle}</span>
        <IconChevron size={13} className={`tag-all-caret${open ? ' is-open' : ''}`} />
      </button>
      {total > 0 && (
        <div className="side-tools">
          <button
            type="button"
            className={`side-tool${searchOpen ? ' is-active' : ''}`}
            aria-label={COPY.tagSearch}
            aria-expanded={searchOpen}
            title={COPY.tagSearch}
            onClick={onToggleSearch}
          >
            <IconSearch size={13} />
          </button>
          <button
            type="button"
            className="side-tool side-tool-text"
            aria-label={COPY.tagSortTitle}
            title={COPY.tagSortTitle}
            disabled={total < 2}
            onClick={onOpenSort}
          >
            {COPY.tagSort}
          </button>
        </div>
      )}
    </div>
  );
}