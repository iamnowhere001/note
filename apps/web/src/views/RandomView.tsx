import { useCallback, useMemo, useState } from 'react';
import { COPY } from '../copy.ts';
import { MemoCard } from '../components/MemoList.tsx';
import { filterReviewScope, pickRandom, tagCounts, type NoteView } from '../view.ts';
import type { NoteActions } from '../types.ts';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  onBack: () => void;
}

/** 随机漫步（v3.0 §3.7）：单张旧卡片居中，记住最近 20 条避免短期重复，不做加权推荐 */
export function RandomView({ notes, now, onBack, ...actions }: Props) {
  const [scopeTag, setScopeTag] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const pool = useMemo(() => filterReviewScope(notes, scopeTag), [notes, scopeTag]);

  const next = useCallback(
    (poolOverride?: NoteView[], keepId?: string | null) => {
      const list = poolOverride ?? pool;
      const picked = pickRandom(list, recent);
      if (!picked) {
        setCurrentId(null);
        return;
      }
      if (picked.id === keepId && list.length > 1) {
        const others = list.filter((n) => n.id !== keepId);
        const alt = pickRandom(others, recent);
        if (alt) {
          setCurrentId(alt.id);
          setRecent((r) => [...r, alt.id].slice(-20));
          return;
        }
      }
      setCurrentId(picked.id);
      setRecent((r) => [...r, picked.id].slice(-20));
    },
    [pool, recent],
  );

  const current = pool.find((n) => n.id === currentId) ?? null;

  const changeScope = (value: string) => {
    const tag = value || null;
    setScopeTag(tag);
    const list = filterReviewScope(notes, tag);
    setRecent([]);
    const picked = pickRandom(list, []);
    setCurrentId(picked?.id ?? null);
    if (picked) setRecent([picked.id]);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-6 pb-2">
        <h1 className="text-[20px] font-semibold text-[var(--ink)]">
          {COPY.randomTitle} · {scopeTag ? `#${scopeTag}` : '全部'}
        </h1>
        <select
          aria-label="限定标签"
          value={scopeTag ?? ''}
          onChange={(e) => changeScope(e.target.value)}
          className="min-h-[36px] rounded-[10px] border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[13px] text-[var(--ink)]"
        >
          <option value="">全部</option>
          {tags.map((t) => (
            <option key={t.key} value={t.key}>
              #{t.name}
            </option>
          ))}
        </select>
      </div>

      {pool.length === 0 ? (
        <p className="py-12 text-[15px] text-[var(--ink-muted)]">{COPY.randomEmpty}</p>
      ) : current === null ? (
        <div className="py-12">
          <p className="text-[15px] text-[var(--ink-muted)]">从 {pool.length} 张卡片里随机翻一张旧卡片。</p>
          <button
            type="button"
            onClick={() => next()}
            className="mt-4 min-h-[40px] rounded-[10px] border border-[var(--accent)] bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--bg)] hover:bg-[var(--accent-hover)]"
          >
            开始漫步
          </button>
        </div>
      ) : (
        <div key={current.id} className="animate-in py-4">
          <div className="mx-auto max-w-[680px] rounded-[14px] border border-[var(--line)] px-5">
            <ul>
              <MemoCard note={current} now={now} {...actions} />
            </ul>
          </div>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => next(pool, current.id)}
              className="min-h-[40px] rounded-[10px] border border-[var(--accent)] bg-[var(--accent)] px-5 text-[14px] font-medium text-[var(--bg)] hover:bg-[var(--accent-hover)]"
            >
              {COPY.randomNext}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] rounded-[10px] border border-[var(--line-strong)] px-4 text-[14px] text-[var(--ink)] hover:bg-[var(--accent-soft)]"
            >
              {COPY.randomBack}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
