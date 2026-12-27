/** 最近搜索区（M125-01）：词条一键回填搜索框，旁边的移除键只删这一条；整批「清除记录」保留 */
import { COPY, searchRecentRemove } from '../../design/copy.ts';
import type { SearchPrefs } from '../../domain/search/searchPrefs.ts';
import { IconClose } from '../icons/Icon.tsx';

interface Props {
  prefs: SearchPrefs;
  /** 点词条：回填搜索框并记忆（与原有行为一致） */
  onPick: (query: string) => void;
  /** 点移除键：只删这一条最近搜索 */
  onRemove: (query: string) => void;
  /** 整批清除 */
  onClear: () => void;
}

export function SearchRecentList({ prefs, onPick, onRemove, onClear }: Props) {
  if (prefs.recent.length === 0) return null;
  return (
    <section aria-label={COPY.searchRecent} className="mb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="side-label !px-0">{COPY.searchRecent}</p>
        <button type="button" onClick={onClear} className="btn btn-text btn-sm">
          {COPY.searchClearRecent}
        </button>
      </div>
      <div className="search-recent-list mt-2 flex flex-wrap gap-1.5">
        {prefs.recent.map((q) => (
          <span key={q} className="search-recent-item">
            <button type="button" onClick={() => onPick(q)} className="search-recent-term">
              {q}
            </button>
            <button
              type="button"
              onClick={() => onRemove(q)}
              className="search-recent-remove"
              aria-label={searchRecentRemove(q)}
              title={searchRecentRemove(q)}
            >
              <IconClose size={12} />
            </button>
          </span>
        ))}
      </div>
    </section>
  );
}