import { useEffect, useMemo, useState } from 'react';
import { COPY, topicSummary } from '../design/copy.ts';
import { BACK_TIMELINE_LABEL } from '../design/viewLazyCopy.ts';
import { IconArrowLeft, IconBook } from '../components/icons/Icon.tsx';
import { MemoList } from '../components/notes/MemoList.tsx';
import type { SavedSearch } from '../domain/search/savedSearches.ts';
import { searchTokenLabel } from '../domain/search/searchCompletion.ts';
import { groupByDay, splitPinned, type NoteView } from '../domain/notes/view.ts';
import '../styles/page.css';

interface Props {
  topicId: string | null;
  topics: SavedSearch[];
  search: (query: string) => Promise<Array<{ note: NoteView; score: number }>>;
  now: number;
  onTag: (name: string) => void;
  onBack: () => void;
}

const noop = () => {};

/** 主题视图：保存的搜索的只读查询结果，不移动也不改写任何笔记 */
export function TopicView({ topicId, topics, search, now, onTag, onBack }: Props) {
  const topic = useMemo(
    () => (topicId === null ? null : (topics.find((t) => t.id === topicId) ?? null)),
    [topicId, topics],
  );
  const query = topic?.query ?? null;
  const [hits, setHits] = useState<NoteView[] | null>(null);

  useEffect(() => {
    if (query === null) {
      setHits(null);
      return;
    }
    let cancelled = false;
    setHits(null);
    search(query)
      .then((res) => {
        if (!cancelled) setHits(res.map((h) => h.note));
      })
      .catch(() => {
        if (!cancelled) setHits([]);
      });
    return () => {
      cancelled = true;
    };
  }, [query, search]);

  const { pinned, timeline } = useMemo(() => splitPinned(hits ?? []), [hits]);
  const groups = useMemo(() => groupByDay(timeline, now), [timeline, now]);

  if (!topic) {
    return (
      <div className="pb-10">
        <div className="page-head">
          <div className="page-head-main">
            <h1 className="page-title">{COPY.topicsTitle}</h1>
          </div>
          <div className="page-head-actions">
            <button type="button" onClick={onBack} className="btn btn-text btn-sm">
              <IconArrowLeft size={14} />
              {BACK_TIMELINE_LABEL}
            </button>
          </div>
        </div>
        <p className="empty-state">{COPY.topicMissing}</p>
      </div>
    );
  }

  const tokens = topic.query.split(/\s+/u).filter((t) => t.length > 0);

  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title truncate">
            <span className="topic-title-icon" aria-hidden="true">
              <IconBook size={18} />
            </span>
            {topic.name}
          </h1>
          <p className="page-sub">{topicSummary(hits?.length ?? 0)}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" onClick={onBack} className="btn btn-text btn-sm">
            <IconArrowLeft size={14} />
            {BACK_TIMELINE_LABEL}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" aria-label={COPY.topicQueryLabel}>
        {tokens.map((t, i) => (
          <span key={`${t}-${i}`} className="chip">
            {searchTokenLabel(t)}
          </span>
        ))}
      </div>

      <div className="mt-5">
        {hits === null ? null : hits.length === 0 ? (
          <p className="empty-state">{COPY.topicEmpty}</p>
        ) : (
          <MemoList
            pinned={pinned}
            timeline={timeline}
            groups={groups}
            now={now}
            onPin={noop}
            onEdit={noop}
            onDelete={noop}
            onTag={onTag}
            readOnly
          />
        )}
      </div>
    </div>
  );
}
