import { useEffect, useMemo, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { parseQuery, type NoteView } from '../../domain/notes/view.ts';
import { applySearchCompletion, detectSearchCompletion, searchTokenLabel, type SearchCompletionOption } from '../../domain/search/searchCompletion.ts';
import {
  clearRecentSearches,
  readSearchPrefs,
  removeRecentSearch,
  sortSearchHits,
  withRecentSearch,
  withSearchSort,
  writeSearchPrefs,
  type SearchPrefs,
  type SearchSort,
} from '../../domain/search/searchPrefs.ts';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';
import type { TopicMutationResult } from '../../types.ts';
import { IconSearch } from '../icons/Icon.tsx';
import { CompletionList } from '../ui/CompletionList.tsx';
import { useDialogA11y } from '../ui/useDialogA11y.ts';
import { SearchCloseButton } from './SearchCloseButton.tsx';
import { SearchDocsGroup, type DocSearchHitView } from './SearchDocsGroup.tsx';
import { SearchNoteResults } from './SearchNoteResults.tsx';
import { useDocSearch } from './useDocSearch.ts';
import { SearchEmpty } from './SearchEmpty.tsx';
import { SearchRecentList } from './SearchRecentList.tsx';
import { SearchSaveForm } from './SearchSaveForm.tsx';

interface Props {
  open: boolean;
  /** 本地搜索实现：sqlite 走 Worker 内 FTS + 精确后过滤，localStorage 回退走暴力匹配 */
  search: (query: string) => Promise<Array<{ note: NoteView; score: number }>>;
  /** 文档搜索（ADR-0050）：documents 分组；带卡片筛选语法时返回空 */
  searchDocs?: (query: string) => Promise<DocSearchHitView[]>;
  /** 点击文档结果：关闭浮层并打开对应知识库文档 */
  onOpenDoc?: (kbId: string, docId: string) => void;
  initialQuery: string;
  /** 标签补全候选 */
  tags?: TagCandidate[];
  /** 把当前查询存为主题 */
  onSaveSearch: (name: string, query: string) => TopicMutationResult;
  onClose: () => void;
  onOpenNote: (id: string) => void;
  /** 零结果时「用关键词写一张」：关闭搜索，由应用层把纯文字预填进首页输入台 */
  onCreateFromQuery: (text: string) => void;
}

export function SearchOverlay({ open, search, searchDocs, onOpenDoc, initialQuery, tags = [], onSaveSearch, onClose, onOpenNote, onCreateFromQuery }: Props) {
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
  const overlayRef = useRef<HTMLDivElement>(null);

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

  // Esc 关闭、Tab 圈定在弹层内、锁背景滚动、关闭时归还焦点（输入框聚焦由上面的 effect 负责）
  useDialogA11y(overlayRef, { active: open, onEscape: onClose, initialFocus: 'none' });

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

  const docHits = useDocSearch(open, debounced, searchDocs);
  const sortedHits = useMemo(() => sortSearchHits(hits, prefs.sort), [hits, prefs.sort]);
  const resultCount = Math.min(sortedHits.length, 60);
  /** 改写查询并把光标放回输入框末尾；rememberIt 只给「最近搜索」芯片用，恢复动作不记忆 */
  const replaceQuery = (next: string, rememberIt = false) => {
    setSaveOpen(false);
    setQuery(next);
    setCaret(next.length);
    if (rememberIt) remember(next);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(next.length, next.length);
    });
  };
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
      ref={overlayRef}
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
                    const docHit = docHits[0];
                    if (docHit && onOpenDoc) {
                      remember(query);
                      onClose();
                      onOpenDoc(docHit.kb.id, docHit.doc.id);
                      return;
                    }
                    if (query.trim()) remember(query);
                  }
                }}
                placeholder={COPY.searchPlaceholder}
                role="combobox"
                aria-label={COPY.searchFieldLabel}
                aria-autocomplete="list"
                aria-expanded={showCompletion}
                aria-controls={showCompletion ? 'search-completion-listbox' : undefined}
                className="search-input"
              />
              {showCompletion && completion && (
                <CompletionList
                  id="search-completion-listbox"
                  label={COPY.searchCompletionLabel}
                  className="popover"
                  style={{ width: '100%', maxWidth: '100%' }}
                  options={completion.options}
                  activeIndex={activeIndex}
                  optionKey={(opt, i) => `${opt.insert}-${i}`}
                  metaClassName="shrink-0 text-[11.5px] text-[var(--ink-muted)]"
                  onPick={acceptCompletion}
                  onHover={setActiveIndex}
                />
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
          <SearchCloseButton onClose={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto px-2.5 py-2.5">
          {tokens.length === 0 ? (
            <div className="px-3.5 py-2">
              <SearchRecentList
                prefs={prefs}
                onPick={(q) => replaceQuery(q, true)}
                onRemove={(q) => updatePrefs(removeRecentSearch(prefs, q))}
                onClear={() => updatePrefs(clearRecentSearches(prefs))}
              />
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
          ) : hits.length === 0 && docHits.length === 0 ? (
            <SearchEmpty
              query={debounced}
              onReplaceQuery={replaceQuery}
              onWrite={(text) => {
                onClose();
                onCreateFromQuery(text);
              }}
            />
          ) : (
            <>
              <SearchDocsGroup
                hits={docHits}
                terms={parsed.terms}
                onOpen={(kbId, docId) => {
                  remember(debounced);
                  onClose();
                  onOpenDoc?.(kbId, docId);
                }}
              />
              {hits.length > 0 && (
                <SearchNoteResults
                  hits={sortedHits}
                  activeResult={activeResult}
                  listRef={resultListRef}
                  terms={parsed.terms}
                  tag={parsed.tag}
                  sort={prefs.sort}
                  sortOptions={sortOptions}
                  onSort={(mode) => updatePrefs(withSearchSort(prefs, mode))}
                  onHover={setResultIndex}
                  onOpen={(noteId) => {
                    remember(debounced);
                    onClose();
                    onOpenNote(noteId);
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
