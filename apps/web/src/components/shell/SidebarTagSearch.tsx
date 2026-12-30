/** 侧栏标签树的本机检索框：输入、清空与命中计数；开关与查询词由 Sidebar 持有（折叠分组时一并收起） */
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';
import { COPY, tagSearchCount } from '../../design/copy.ts';
import { IconClose, IconSearch } from '../icons/Icon.tsx';

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  /** 过滤结果条数；null 表示当前无过滤结果对象（不显示计数） */
  matchCount: number | null;
  onChange: (value: string) => void;
  onKeyDown: (e: ReactKeyboardEvent<HTMLInputElement>) => void;
}

export function SidebarTagSearch({ inputRef, query, matchCount, onChange, onKeyDown }: Props) {
  return (
    <>
      <div className="tag-search">
        <IconSearch size={13} className="tag-search-icon" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={COPY.tagSearchPlaceholder}
          aria-label={COPY.tagSearch}
          enterKeyHint="search"
          className="tag-search-input"
        />
        {query && (
          <button
            type="button"
            className="tag-search-clear"
            aria-label={COPY.tagSearchClear}
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
          >
            <IconClose size={11} />
          </button>
        )}
      </div>
      {matchCount !== null && (
        <p className="tag-search-meta" role="status">
          {matchCount > 0 ? tagSearchCount(matchCount) : COPY.tagSearchEmpty}
        </p>
      )}
    </>
  );
}
