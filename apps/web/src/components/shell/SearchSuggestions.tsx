/** 搜索空态 / 零结果的「从标签 / 主题里找」chips（M173-03 / 提案 E）：点一下用标签或保存的查询重搜 */
import { COPY, searchTagChip } from '../../design/copy.ts';
import { searchFallbackTags, searchFallbackTopics } from '../../domain/search/searchRecovery.ts';
import type { SavedSearch } from '../../domain/search/savedSearches.ts';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';

interface Props {
  tags: TagCandidate[];
  topics: SavedSearch[];
  onPick: (query: string) => void;
}

export function SearchSuggestions({ tags, topics, onPick }: Props) {
  const fallbackTags = searchFallbackTags(tags);
  const fallbackTopics = searchFallbackTopics(topics);
  if (fallbackTags.length === 0 && fallbackTopics.length === 0) return null;
  return (
    <div className="search-suggest">
      {fallbackTags.length > 0 && (
        <div className="search-suggest-row" role="group" aria-label={COPY.searchRecoverTags}>
          <span className="search-suggest-label">{COPY.searchRecoverTags}</span>
          {fallbackTags.map((t) => (
            <button
              key={t.key}
              type="button"
              className="search-suggest-chip"
              onClick={() => onPick(searchTagChip(t.name))}
            >
              {searchTagChip(t.name)}
            </button>
          ))}
        </div>
      )}
      {fallbackTopics.length > 0 && (
        <div className="search-suggest-row" role="group" aria-label={COPY.searchRecoverTopics}>
          <span className="search-suggest-label">{COPY.searchRecoverTopics}</span>
          {fallbackTopics.map((t) => (
            <button
              key={t.id}
              type="button"
              className="search-suggest-chip"
              title={t.query}
              onClick={() => onPick(t.query)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
