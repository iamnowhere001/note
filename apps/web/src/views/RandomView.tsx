import { useCallback, useMemo, useState } from 'react';
import { COPY, randomHeroText } from '../design/copy.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import { IconChevron, IconShuffle } from '../components/Icon.tsx';
import { filterReviewScope, pickRandom, tagCounts, type NoteView } from '../domain/notes/view.ts';
import type { NoteActions } from '../types.ts';
import '../styles/views.css';

const RECENT_KEY = 'note.random.recent';

/** 最近展示过的 20 条 ID（跨视图保留，避免短期重复） */
function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string').slice(-20);
  } catch {
    return [];
  }
}

function saveRecent(ids: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(-20)));
  } catch {
    // 忽略持久化失败
  }
}

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  onBack: () => void;
}

/** 随机漫步（v3.0 §3.7）：单张旧卡片居中，记住最近 20 条避免短期重复，不做加权推荐 */
export function RandomView({ notes, now, onBack, ...actions }: Props) {
  const [scopeTag, setScopeTag] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const pool = useMemo(() => filterReviewScope(notes, scopeTag), [notes, scopeTag]);

  const remember = useCallback((ids: string[]) => {
    const next = ids.slice(-20);
    setRecent(next);
    saveRecent(next);
  }, []);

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
          remember([...recent, alt.id]);
          return;
        }
      }
      setCurrentId(picked.id);
      remember([...recent, picked.id]);
    },
    [pool, recent, remember],
  );

  const current = pool.find((n) => n.id === currentId) ?? null;

  const changeScope = (value: string) => {
    const tag = value || null;
    setScopeTag(tag);
    const list = filterReviewScope(notes, tag);
    const picked = pickRandom(list, []);
    setCurrentId(picked?.id ?? null);
    remember(picked ? [picked.id] : []);
  };

  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">
            {COPY.randomTitle} <span className="text-[var(--ink-muted)]">·</span>{' '}
            <span className="text-[var(--accent)]">{scopeTag ? `#${scopeTag}` : COPY.randomAll}</span>
          </h1>
        </div>
        <div className="page-head-actions">
          <div className="select-wrap">
            <select
              aria-label={COPY.randomScopeLabel}
              value={scopeTag ?? ''}
              onChange={(e) => changeScope(e.target.value)}
              className="field field-select !min-h-[36px] !min-w-[128px] !w-auto !text-[13px]"
            >
              <option value="">{COPY.randomAll}</option>
              {tags.map((t) => (
                <option key={t.key} value={t.key}>
                  #{t.name}
                </option>
              ))}
            </select>
            <IconChevron className="select-chevron" />
          </div>
        </div>
      </div>

      {pool.length === 0 ? (
        <p className="empty-state">{COPY.randomEmpty}</p>
      ) : current === null ? (
        <div className="panel random-hero">
          <span className="random-hero-mark" aria-hidden="true">
            <IconShuffle size={22} />
          </span>
          <p className="random-hero-text">{randomHeroText(pool.length)}</p>
          <button type="button" onClick={() => next()} className="btn btn-primary">
            {COPY.randomStart}
          </button>
        </div>
      ) : (
        <div key={current.id} className="animate-in pt-4">
          <div className="mx-auto max-w-[680px]">
            <ul className="memo-list">
              <MemoCard note={current} now={now} {...actions} />
            </ul>
          </div>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button type="button" onClick={() => next(pool, current.id)} className="btn btn-primary">
              {COPY.randomNext}
            </button>
            <button type="button" onClick={onBack} className="btn btn-line">
              {COPY.randomBack}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
