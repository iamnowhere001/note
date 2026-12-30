/** 侧栏「全部标签」块（M174-03 从 Sidebar 抽出，守住新文件 400 行上限）：置顶标签、全部标签条、本机检索与标签树 */
import { useMemo, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { COPY } from '../../design/copy.ts';
import type { TagMenuAction } from '../../types.ts';
import type { TagNode } from '../../domain/notes/view.ts';
import { pinnedTagList } from '../../domain/notes/view.ts';
import { countTagTree, filterTagTree, firstMatchedTag } from '../../domain/tags/tagFilter.ts';
import { SidebarTagSearch } from './SidebarTagSearch.tsx';
import { TagAllBar } from '../tags/TagAllBar.tsx';
import { TagPinned } from '../tags/TagPinned.tsx';
import { TagTree } from '../tags/TagTree.tsx';

interface Props {
  tagTree: TagNode[];
  activeTag: string | null;
  allOpen: boolean;
  searchOpen: boolean;
  query: string;
  searchRef: RefObject<HTMLInputElement | null>;
  onQuery: (query: string) => void;
  onToggleAll: () => void;
  onToggleSearch: () => void;
  onCloseSearch: () => void;
  onOpenSort: () => void;
  onSelectTag: (key: string) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
}

export function SidebarTags({
  tagTree,
  activeTag,
  allOpen,
  searchOpen,
  query,
  searchRef,
  onQuery,
  onToggleAll,
  onToggleSearch,
  onCloseSearch,
  onOpenSort,
  onSelectTag,
  onTagAction,
}: Props) {
  const tagTotal = useMemo(() => countTagTree(tagTree), [tagTree]);
  const pinnedList = useMemo(() => pinnedTagList(tagTree), [tagTree]);
  const filter = useMemo(() => filterTagTree(tagTree, query), [tagTree, query]);
  // 标签列表实际渲染条件（供 aria-controls 与列表渲染共用，避免指向不存在的节点）
  const tagListShown = tagTree.length > 0 && (allOpen || !!filter) && !(filter && filter.count === 0);
  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (query) onQuery('');
      else onCloseSearch();
    } else if (e.key === 'Enter' && filter && filter.count > 0) {
      const first = firstMatchedTag(filter);
      if (first) onSelectTag(first);
    }
  };
  return (
    <div className="mt-3 px-1.5">
      {/* 置顶标签单独一块：没有置顶或正在搜索时不显示 */}
      {!filter && (
        <TagPinned nodes={pinnedList} activeTag={activeTag} onSelect={onSelectTag} onTagAction={onTagAction} />
      )}
      <TagAllBar
        total={tagTotal}
        open={allOpen || !!filter}
        onToggle={onToggleAll}
        searchOpen={searchOpen}
        onToggleSearch={onToggleSearch}
        onOpenSort={onOpenSort}
        controls={tagListShown ? 'tag-all-list' : undefined}
      />
      {searchOpen && tagTree.length > 0 && (
        <SidebarTagSearch
          inputRef={searchRef}
          query={query}
          matchCount={filter ? filter.count : null}
          onChange={onQuery}
          onKeyDown={onSearchKey}
        />
      )}
      {tagTree.length === 0 ? (
        <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--ink-muted-strong)]">{COPY.sideTagsHint}</p>
      ) : tagListShown ? (
        <div id="tag-all-list" className="mt-2">
          <TagTree
            nodes={filter ? filter.nodes : tagTree}
            activeTag={activeTag}
            query={filter ? query : undefined}
            matched={filter?.matched}
            onSelect={onSelectTag}
            onTagAction={onTagAction}
          />
        </div>
      ) : null}
    </div>
  );
}
