import { useEffect, useMemo, useState } from 'react';
import { COPY, reviewSubtitle } from '../design/copy.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import { ReviewScopeControls } from '../components/ReviewPrefsPanel.tsx';
import {
  bumpReviewSalt,
  markReviewDone,
  readReviewPrefs,
  readReviewSalt,
  recordReviewed,
  subscribeReviewPrefs,
  writeReviewPrefs,
  type ReviewPrefs,
} from '../domain/review/reviewPrefs.ts';
import { pickReviewIds } from '../domain/review/reviewRhythm.ts';
import { dateKey, filterReviewScope, tagCounts, type NoteView } from '../domain/notes/view.ts';
import type { NoteActions } from '../types.ts';

interface Props extends NoteActions {
  notes: NoteView[];
  now: number;
  userKey: string;
  onLocate: (id: string) => void;
}

/** 每日回顾（v3.0 §3.6 / ADR-0009）：确定性选卡 + 按日持久化本地盐「换一批」，无 AI、无分享 */
export function ReviewView({ notes, now, userKey, onLocate, ...actions }: Props) {
  const date = dateKey(now);
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [salt, setSalt] = useState(() => readReviewSalt(date));
  const [panelOpen, setPanelOpen] = useState(false);
  const tags = useMemo(() => tagCounts(notes), [notes]);

  useEffect(() => {
    setSalt(readReviewSalt(date));
  }, [date]);

  // 设置以弹窗形式打开时本页不会卸载：订阅偏好变更，关闭设置后立即按新偏好选卡
  useEffect(() => subscribeReviewPrefs(() => setPrefs(readReviewPrefs())), []);

  const updatePrefs = (next: ReviewPrefs) => {
    setPrefs(next);
    writeReviewPrefs(next);
  };

  const candidates = useMemo(() => filterReviewScope(notes, prefs.scopeTag), [notes, prefs.scopeTag]);
  const chosen = useMemo(() => {
    const ids = pickReviewIds(
      candidates.map((n) => ({ id: n.id, createdAt: n.createdAt })),
      {
        now,
        minAgeDays: prefs.minAgeDays,
        count: prefs.count,
        userId: userKey,
        salt,
        date,
      },
      prefs,
    );
    const byId = new Map(candidates.map((n) => [n.id, n]));
    return ids.map((id) => byId.get(id)).filter((n): n is NoteView => n !== undefined);
  }, [candidates, now, prefs.minAgeDays, prefs.count, prefs.rhythm, salt, userKey, date]);

  // 看到即已回顾（M7-02 节律只认今天之前的记录，当天写入不会改变当天选卡）
  const chosenKey = chosen.map((n) => n.id).join(',');
  useEffect(() => {
    if (chosenKey.length === 0) return;
    const ids = chosenKey.split(',');
    recordReviewed(date, ids);
    markReviewDone(date);
  }, [date, chosenKey]);

  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.reviewTitle}</h1>
          <p className="page-sub tabular">
            {date} · {reviewSubtitle(prefs.minAgeDays, prefs.count)}
            {prefs.scopeTag ? ` · #${prefs.scopeTag}` : ''}
          </p>
        </div>
      </div>

      {panelOpen && (
        <div className="panel panel-pad mb-4 animate-in">
          <ReviewScopeControls prefs={prefs} tags={tags} onChange={updatePrefs} idPrefix="review-inline" />
        </div>
      )}

      {chosen.length === 0 ? (
        <p className="empty-state">{COPY.reviewEmpty}</p>
      ) : (
        <ul className="memo-list animate-in">
          {chosen.map((n) => (
            <MemoCard key={n.id} note={n} now={now} onLocate={onLocate} {...actions} />
          ))}
        </ul>
      )}

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3 border-t border-[var(--line-hair)] pt-7">
        {chosen.length > 0 && (
          <button
            type="button"
            onClick={() => setSalt(bumpReviewSalt(date))}
            className="btn btn-primary btn-sm"
          >
            {COPY.reviewShuffle}
          </button>
        )}
        <button
          type="button"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((v) => !v)}
          className="btn btn-line btn-sm"
        >
          {COPY.reviewScope}
        </button>
      </div>
    </div>
  );
}
