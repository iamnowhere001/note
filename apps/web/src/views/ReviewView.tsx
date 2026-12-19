import { useMemo, useState } from 'react';
import { selectDailyReview } from '@note/core';
import { COPY } from '../copy.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import { dateKey, filterReviewScope, tagCounts, type NoteView } from '../view.ts';
import type { NoteActions } from '../types.ts';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
}

/** 每日回顾（v3.0 §3.6）：确定性选卡 + 本地盐「换一批」，无 AI、无分享 */
export function ReviewView({ notes, now, userKey, ...actions }: Props) {
  const [salt, setSalt] = useState(0);
  const [scopeTag, setScopeTag] = useState<string | null>(null);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const candidates = useMemo(() => filterReviewScope(notes, scopeTag), [notes, scopeTag]);
  const chosen = useMemo(() => {
    const ids = selectDailyReview(
      candidates.map((n) => ({ id: n.id, createdAt: n.createdAt })),
      { now, minAgeDays: 7, count: 5, salt: `${userKey}:${salt}`, date: dateKey(now) },
    );
    const byId = new Map(candidates.map((n) => [n.id, n]));
    return ids.map((id) => byId.get(id)).filter((n): n is NoteView => n !== undefined);
  }, [candidates, now, salt, userKey]);

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-8 pb-3">
        <div>
          <h1 className="page-title">{COPY.reviewTitle}</h1>
          <p className="page-sub tabular">{dateKey(now)} · 7 天前的卡片里挑 5 张</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="review-scope">
            {COPY.reviewScope}
          </label>
          <select
            id="review-scope"
            value={scopeTag ?? ''}
            onChange={(e) => {
              setScopeTag(e.target.value || null);
              setSalt(0);
            }}
            className="field h-[36px] min-h-[36px] w-auto py-0 text-[13px]"
          >
            <option value="">全部</option>
            {tags.map((t) => (
              <option key={t.key} value={t.key}>
                #{t.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => setSalt((s) => s + 1)} className="btn btn-line btn-sm">
            {COPY.reviewShuffle}
          </button>
        </div>
      </div>
      {chosen.length === 0 ? (
        <p className="empty-state">{COPY.reviewEmpty}</p>
      ) : (
        <ul className="memo-list animate-in">
          {chosen.map((n) => (
            <MemoCard key={n.id} note={n} now={now} {...actions} />
          ))}
        </ul>
      )}
    </div>
  );
}