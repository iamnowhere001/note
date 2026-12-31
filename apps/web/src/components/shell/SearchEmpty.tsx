/** 搜索零结果：一条说明 + 按当前查询给出的出路（去掉筛选条件 / 用关键词写一张 / 翻一张旧笺 / 清空）+ 标签与主题 chips */
import { COPY, searchRecoverWrite } from '../../design/copy.ts';
import type { SavedSearch } from '../../domain/search/savedSearches.ts';
import { searchRecovery } from '../../domain/search/searchRecovery.ts';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';
import { SearchSuggestions } from './SearchSuggestions.tsx';

interface Props {
  /** 生效中的查询（去抖后的原文），用于判断能否放宽为只搜关键词、能否写成一张 */
  query: string;
  /** 把查询改写成 next 并回到输入框 */
  onReplaceQuery: (next: string) => void;
  /** 用去掉语法片段后的纯文字写一张（由应用层关闭浮层并预填输入台） */
  onWrite: (text: string) => void;
  /** 约束内可翻的旧笺张数（0 时隐藏「翻一张旧笺」） */
  oldCount: number;
  /** 翻一张旧笺：由浮层在约束池里确定性抽一张并展示 */
  onPickOld: () => void;
  tags: TagCandidate[];
  topics: SavedSearch[];
}

export function SearchEmpty({ query, onReplaceQuery, onWrite, oldCount, onPickOld, tags, topics }: Props) {
  const recovery = searchRecovery(query);
  return (
    <div className="search-empty">
      <p className="search-empty-title" role="status">
        {COPY.searchEmpty}
      </p>
      <p className="search-empty-hint">{COPY.searchEmptyHint}</p>
      <div className="search-empty-actions" role="group" aria-label={COPY.searchRecoverActionsLabel}>
        {recovery.relaxQuery !== null && (
          <button type="button" className="btn btn-line btn-sm" onClick={() => onReplaceQuery(recovery.relaxQuery ?? '')}>
            {COPY.searchRecoverRelax}
          </button>
        )}
        {recovery.writeText !== null && (
          <button
            type="button"
            className="btn btn-primary btn-sm search-empty-write"
            title={searchRecoverWrite(recovery.writeText)}
            onClick={() => onWrite(recovery.writeText ?? '')}
          >
            <span className="search-empty-write-label">{searchRecoverWrite(recovery.writeText)}</span>
          </button>
        )}
        {oldCount > 0 && (
          <button type="button" className="btn btn-line btn-sm" onClick={onPickOld}>
            {COPY.searchRecoverOld}
          </button>
        )}
        <button
          type="button"
          className={`btn btn-sm ${recovery.writeText === null ? 'btn-line' : 'btn-text'}`}
          onClick={() => onReplaceQuery('')}
        >
          {COPY.searchRecoverClear}
        </button>
      </div>
      <SearchSuggestions tags={tags} topics={topics} onPick={onReplaceQuery} />
    </div>
  );
}
