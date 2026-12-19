import { useEffect, useMemo, useRef, useState } from 'react';
import { highlightRanges } from '@note/core';
import { COPY } from '../copy.ts';
import { parseQuery, type NoteView } from '../view.ts';

interface Props {
  open: boolean;
  /** 本地搜索实现：sqlite 走 Worker 内 FTS + 精确后过滤，localStorage 回退走暴力匹配 */
  search: (query: string) => Promise<Array<{ note: NoteView; score: number }>>;
  initialQuery: string;
  onClose: () => void;
  onOpenNote: (id: string) => void;
}

function Highlighted({ content, terms }: { content: string; terms: string[] }) {
  const query = terms.join(' ');
  const ranges = useMemo(() => highlightRanges(content, query), [content, query]);
  if (ranges.length === 0) return <>{content}</>;
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.start > pos) out.push(content.slice(pos, r.start));
    out.push(
      <mark key={i} className="rounded-[3px] bg-[var(--highlight)] px-[1px] text-[var(--ink)]">
        {content.slice(r.start, r.end)}
      </mark>,
    );
    pos = r.end;
  });
  if (pos < content.length) out.push(content.slice(pos));
  return <>{out}</>;
}

function chipLabel(tok: string): string {
  if (tok.startsWith('#')) return `标签：${tok}`;
  if (tok === 'has:image') return '仅有图片';
  if (tok === 'is:pinned') return '置顶';
  if (tok.startsWith('after:')) return `晚于 ${tok.slice(6)}`;
  if (tok.startsWith('before:')) return `早于 ${tok.slice(7)}`;
  return `含「${tok}」`;
}

export function SearchOverlay({ open, search, initialQuery, onClose, onOpenNote }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setDebounced(initialQuery);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open, initialQuery]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 120);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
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
  if (!open) return null;

  const tokens = debounced.trim().split(/\s+/u).filter((t) => t.length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label={COPY.searchTitle}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[70vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[16px] border border-[var(--line-strong)] bg-[var(--surface)] shadow-[var(--shadow-overlay)]">
        <div className="border-b border-[var(--line)] px-4 pt-3 pb-2">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={COPY.searchPlaceholder}
            aria-label="搜索"
            className="w-full bg-transparent py-1 text-[17px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]/70 focus-visible:outline-none"
          />
          {tokens.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1.5 pb-1">
              {tokens.map((t, i) => (
                <button
                  key={`${t}-${i}`}
                  type="button"
                  onClick={() => setQuery(tokens.filter((_, j) => j !== i).join(' '))}
                  className="rounded-[8px] bg-[var(--accent-soft)] px-2 text-[12px] text-[var(--accent)]"
                  title="移除这个条件"
                >
                  {chipLabel(t)} ×
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="overflow-y-auto px-2 py-2">
          {tokens.length === 0 ? (
            <p className="px-3 py-6 text-[14px] text-[var(--ink-muted)]">
              搜索只在本地进行，不会把关键词发给服务器。支持 <code>#标签</code>、<code>has:image</code>、
              <code>is:pinned</code>、<code>after:2026-01-01</code>。
            </p>
          ) : hits.length === 0 ? (
            <p className="px-3 py-6 text-[14px] text-[var(--ink-muted)]" role="status">
              {COPY.searchEmpty}
            </p>
          ) : (
            <>
              <p className="px-3 pb-1 text-[12px] text-[var(--ink-muted)]" role="status">
                {hits.length} 条结果 · 本地搜索
                {parsed.tag ? ` · 标签 ${parsed.tag}` : ''}
              </p>
              <ul>
                {hits.slice(0, 60).map(({ note }) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenNote(note.id);
                      }}
                      className="memo-content w-full rounded-[10px] px-3 py-2 text-left text-[14px] leading-[1.7] text-[var(--ink)] hover:bg-[var(--accent-soft)]/60"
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
