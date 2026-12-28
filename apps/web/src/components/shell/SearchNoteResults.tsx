/** 搜索浮层笔记结果：结果数、排序切换与命中列表。 */
import type { RefObject } from 'react';
import { COPY, searchResultSummary } from '../../design/copy.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import type { SearchSort } from '../../domain/search/searchPrefs.ts';
import { Highlighted } from './SearchHighlighted.tsx';

interface Props {
  hits: Array<{ note: NoteView; score: number }>;
  activeResult: number;
  listRef: RefObject<HTMLUListElement | null>;
  terms: string[];
  tag: string | null;
  sort: SearchSort;
  sortOptions: Array<{ mode: SearchSort; label: string }>;
  onSort: (mode: SearchSort) => void;
  onHover: (index: number) => void;
  onOpen: (noteId: string) => void;
}

export function SearchNoteResults({ hits, activeResult, listRef, terms, tag, sort, sortOptions, onSort, onHover, onOpen }: Props) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-3.5 pb-1.5">
        <p className="text-[11px] tracking-[0.12em] text-[var(--ink-muted)]" role="status">
          {searchResultSummary(hits.length, tag)}
        </p>
        <div className="seg shrink-0" role="group" aria-label={COPY.searchSortLabel}>
          {sortOptions.map((o) => (
            <button key={o.mode} type="button" className="seg-btn" aria-pressed={sort === o.mode} onClick={() => onSort(o.mode)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <ul ref={listRef} id="search-result-list">
        {hits.slice(0, 60).map(({ note }, i) => (
          <li key={note.id}>
            <button
              type="button"
              onMouseEnter={() => onHover(i)}
              onClick={() => onOpen(note.id)}
              className={`result-item memo-content${i === activeResult ? ' is-active' : ''}`}
            >
              <span className="line-clamp-3">
                <Highlighted content={note.content} terms={terms} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
