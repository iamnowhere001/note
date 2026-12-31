/** 搜索空态（未输入查询）：最近搜索 + 标签 / 主题 chips + 本机搜索提示 */
import { COPY } from '../../design/copy.ts';
import type { SearchPrefs } from '../../domain/search/searchPrefs.ts';
import type { SavedSearch } from '../../domain/search/savedSearches.ts';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';
import { SearchRecentList } from './SearchRecentList.tsx';
import { SearchSuggestions } from './SearchSuggestions.tsx';

interface Props {
  prefs: SearchPrefs;
  tags: TagCandidate[];
  topics: SavedSearch[];
  onPick: (q: string) => void;
  onRemove: (q: string) => void;
  onClear: () => void;
}

export function SearchIdle({ prefs, tags, topics, onPick, onRemove, onClear }: Props) {
  return (
    <div className="px-3.5 py-2">
      <SearchRecentList prefs={prefs} onPick={onPick} onRemove={onRemove} onClear={onClear} />
      <SearchSuggestions tags={tags} topics={topics} onPick={onPick} />
      <div className="search-hint">
        <p>{COPY.searchLocalHint}</p>
        <p className="mt-1">{COPY.searchPinyinTip}</p>
        <p className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
          <span>{COPY.searchTipPrefix}</span>
          <code className="search-hint-key">{COPY.searchTagToken}</code>
          <code className="search-hint-key">has:image</code>
          <code className="search-hint-key">is:pinned</code>
          <code className="search-hint-key">after:2026-01-01</code>
        </p>
      </div>
    </div>
  );
}
