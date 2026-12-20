import { useEffect, useMemo, useRef, useState } from 'react';
import { COPY, searchResultSummary } from '../design/copy.ts';
import { parseQuery, type NoteView } from '../domain/notes/view.ts';
import { applySearchCompletion, detectSearchCompletion, searchTokenLabel, type SearchCompletionOption } from '../domain/search/searchCompletion.ts';
import {
  clearRecentSearches,
  readSearchPrefs,
  sortSearchHits,
  withRecentSearch,
  withSearchSort,
  writeSearchPrefs,
  type SearchPrefs,
  type SearchSort,
} from '../domain/search/searchPrefs.ts';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import type { TopicMutationResult } from '../types.ts';
import { IconSearch } from './Icon.tsx';
import { Highlighted } from './SearchHighlighted.tsx';
import { SearchSaveForm } from './SearchSaveForm.tsx';

interface Props {
  open: boolean;
  /** 本地搜索实现：sqlite 走 Worker 内 FTS + 精确后过滤，localStorage 回退走暴力匹配 */
  search: (query: string) => Promise<Array<{ note: NoteView; score: number }>>;
  initialQuery: string;
  /** 标签补全候选 */
  tags?: TagCandidate[];
  /** 把当前查询存为主题 */
  onSaveSearch: (name: string, query: string) => TopicMutationResult;
  onClose: () => void;
  onOpenNote: (id: string) => void;
}

export function SearchOverlay({ open, search, initialQuery, tags = [], onSaveSearch, onClose, onOpenNote }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [prefs, setPrefs] = useState<SearchPrefs>(readSearchPrefs);
  const [caret, setCaret] = useState(initialQuery.length);
  const [composing, setComposing] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [resultIndex, setResultIndex] = useState(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultListRef = useRef<HTMLUListElement>(null);

  const updatePrefs = (next: SearchPrefs) => {
    setPrefs(next);
    writeSearchPrefs(next);
  };

  const remember = (q: string) => {
    const next = withRecentSearch(prefs, q);
    if (next !== prefs) updatePrefs(next);
  };

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setDebounced(initialQuery);
      setCaret(initialQuery.length);
      setComposing(false);
      setDismissed(null);
      setSaveOpen(false);
      setPrefs(readSearchPrefs());
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open, initialQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 120);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setResultIndex(0);
  }, [debounced, prefs.sort]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const parsed = parseQuery(debounced);
  const [hits, setHits] = useState<Array<{ note: NoteView; score: number }>>([]);
  useEffect(() => {
    if (!open) return;
    if (!debounced.trim()) {
      setHits([]);
      return;
    }
    let cancelled = false;
    search(debounced)
      .then((res) => {
        if (!cancelled) setHits(res);
      })
      .catch(() => {
        if (!cancelled) setHits([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, debounced, search]);

  const sortedHits = useMemo(() => sortSearchHits(hits, prefs.sort), [hits, prefs.sort]);
  const resultCount = Math.min(sortedHits.length, 60);
  const activeResult = resultCount > 0 ? Math.min(resultIndex, resultCount - 1) : -1;

  useEffect(() => {
    if (!open || activeResult < 0) return;
    resultListRef.current?.querySelector<HTMLElement>('.result-item.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [open, activeResult, debounced]);

  const completion = useMemo(
    () => (composing ? null : detectSearchCompletion(query, caret, tags)),
    [composing, query, caret, tags],
  );
  const completionId = completion
    ? `${completion.start}:${completion.end}:${completion.options.map((o) => o.insert).join('|')}`
    : '';
  const showCompletion = completion !== null && dismissed !== completionId;
  useEffect(() => {
    setActiveIndex(0);
  }, [completionId]);

  const syncCaret = (el: HTMLInputElement) => setCaret(el.selectionStart ?? el.value.length);

  const acceptCompletion = (option: SearchCompletionOption) => {
    if (!completion) return;
    const res = applySearchCompletion(query, completion, option);
    setQuery(res.value);
    setCaret(res.caret);
    setDismissed(null);
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.caret, res.caret);
    });
  };

  if (!open) return null;

  const tokens = debounced.trim().split(/\s+/u).filter((t) => t.length > 0);
  const sortOptions: Array<{ mode: SearchSort; label: string }> = [
    { mode: 'relevance', label: COPY.searchSortRelevance },
    { mode: 'time', label: COPY.searchSortTime },
  ];

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-label={COPY.searchTitle}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="overlay-panel pop-in">
        <div className="flex items-start gap-3 border-b border-[var(--line-hair)] px-5 pt-4 pb-3.5">
          <IconSearch size={18} className="mt-1.5 shrink-0 text-[var(--ink-muted)]" />
          <div className="min-w-0 flex-1">
            <div className="relative">
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSaveOpen(false);
                  syncCaret(e.target);
                }}
                onSelect={(e) => syncCaret(e.currentTarget)}
                onClick={(e) => syncCaret(e.currentTarget)}
                onKeyUp={(e) => {
                  if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) syncCaret(e.currentTarget);
                }}
                onBlur={() => {
                  if (completion) setDismissed(completionId);
                }}
                onCompositionStart={() => setComposing(true)}
                onCompositionEnd={(e) => {
                  setComposing(false);
                  syncCaret(e.currentTarget);
                }}
                onKeyDown={(e) => {
                  if (composing || e.nativeEvent.isComposing) return;
                  if (showCompletion && completion) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveIndex((i) => (i + 1) % completion.options.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveIndex((i) => (i - 1 + completion.options.length) % completion.options.length);
                      return;
                    }
                    if (e.key === 'Enter' || e.key === 'Tab') {
                      e.preventDefault();
                      const opt = completion.options[activeIndex] ?? completion.options[0];
                      if (opt) acceptCompletion(opt);
                      return;
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      setDismissed(completionId);
                      return;
                    }
                  }
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    if (resultCount > 0) {
                      e.preventDefault();
                      setResultIndex((i) => {
                        const cur = Math.min(i, resultCount - 1);
                        return e.key === 'ArrowDown' ? (cur + 1) % resultCount : (cur - 1 + resultCount) % resultCount;
                      });
                      return;
                    }
                  }
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (resultCount > 0) {
                      const hit = sortedHits[activeResult];
                      if (hit) {
                        remember(query);
                        onClose();
                        onOpenNote(hit.note.id);
                      }
                      return;
                    }
                    if (query.trim()) remember(query);
                  }
                }}
                placeholder={COPY.searchPlaceholder}
                aria-label={COPY.searchFieldLabel}
                aria-autocomplete="list"
                aria-expanded={showCompletion}
                aria-controls={showCompletion ? 'search-completion-listbox' : resultCount > 0 ? 'search-result-list' : undefined}
                className="search-input"
              />
              {showCompletion && completion && (
                <ul
                  id="search-completion-listbox"
                  role="listbox"
                  aria-label={COPY.searchCompletionLabel}
                  className="popover"
                  style={{ width: '100%', maxWidth: '100%' }}
                >
                  {completion.options.map((opt, i) => (
                    <li
                      key={`${opt.insert}-${i}`}
                      role="option"
                      aria-selected={i === activeIndex}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        acceptCompletion(opt);
                      }}
                      onMouseEnter={() => setActiveIndex(i)}
                      className={`popover-option ${i === activeIndex ? 'is-active' : ''}`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="shrink-0 text-[11.5px] text-[var(--ink-muted)]">{opt.meta}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {tokens.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {tokens.map((t, i) => (
                  <button
                    key={`${t}-${i}`}
                    type="button"
                    onClick={() => {
                      setSaveOpen(false);
                      setQuery(tokens.filter((_, j) => j !== i).join(' '));
                    }}
                    className="chip cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
                    title={COPY.searchRemoveCondition}
                  >
                    {searchTokenLabel(t)} ×
                  </button>
                ))}
                {!saveOpen && (
                  <button type="button" onClick={() => setSaveOpen(true)} className="btn btn-text btn-sm ml-auto">
                    {COPY.topicSave}
                  </button>
                )}
              </div>
            )}
            {saveOpen && tokens.length > 0 && (
              <SearchSaveForm
                query={debounced.trim()}
                onSave={(name) => {
                  const res = onSaveSearch(name, debounced.trim());
                  if (res.ok) onClose();
                  return res;
                }}
                onCancel={() => setSaveOpen(false)}
              />
            )}
          </div>
          <button type="button" onClick={onClose} className="kbd search-esc mt-0.5 cursor-pointer" aria-label={COPY.close}>
            Esc
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-2.5 py-2.5">
          {tokens.length === 0 ? (
            <div className="px-3.5 py-2">
              {prefs.recent.length > 0 && (
                <section aria-label={COPY.searchRecent} className="mb-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="side-label !px-0">{COPY.searchRecent}</p>
                    <button
                      type="button"
                      onClick={() => updatePrefs(clearRecentSearches(prefs))}
                      className="btn btn-text btn-sm"
                    >
                      {COPY.searchClearRecent}
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {prefs.recent.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setSaveOpen(false);
                          setQuery(q);
                          setCaret(q.length);
                          remember(q);
                          window.requestAnimationFrame(() => {
                            inputRef.current?.focus();
                            inputRef.current?.setSelectionRange(q.length, q.length);
                          });
                        }}
                        className="chip cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </section>
              )}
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
          ) : hits.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] leading-relaxed text-[var(--ink-muted)]" role="status">
              {COPY.searchEmpty}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 px-3.5 pb-1.5">
                <p className="text-[11px] tracking-[0.12em] text-[var(--ink-muted)]" role="status">
                  {searchResultSummary(hits.length, parsed.tag)}
                </p>
                <div className="seg shrink-0" role="group" aria-label={COPY.searchSortLabel}>
                  {sortOptions.map((o) => (
                    <button
                      key={o.mode}
                      type="button"
                      className="seg-btn"
                      aria-pressed={prefs.sort === o.mode}
                      onClick={() => updatePrefs(withSearchSort(prefs, o.mode))}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <ul ref={resultListRef} id="search-result-list">
                {sortedHits.slice(0, 60).map(({ note }, i) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setResultIndex(i)}
                      onClick={() => {
                        remember(debounced);
                        onClose();
                        onOpenNote(note.id);
                      }}
                      className={`result-item memo-content${i === activeResult ? ' is-active' : ''}`}
                    >
                      <span className="line-clamp-3">
                        <Highlighted content={note.content} terms={parsed.terms} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
