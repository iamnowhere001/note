import { COPY } from '../design/copy.ts';
import { IconArrowLeft } from '../components/icons/Icon.tsx';
import { MemoList } from '../components/notes/MemoList.tsx';
import type { OnThisDayGroup } from '../domain/notes/onThisDay.ts';
import type { NoteActions } from '../types.ts';
import '../styles/page.css';

interface Props extends NoteActions {
  groups: OnThisDayGroup[];
  now: number;
  onBack: () => void;
}

/** 那年今日（M6-07）：往年同月同日写下的笔记，按年份分组 */
export function OnThisDayView({ groups, now, onBack, ...actions }: Props) {
  const timeline = groups.flatMap((g) => g.notes);
  const dayGroups = groups.map((g) => ({ key: String(g.year), label: g.label, notes: g.notes }));
  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.onThisDayTitle}</h1>
          <p className="page-sub">{COPY.onThisDaySub}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-text btn-sm" onClick={onBack}>
            <IconArrowLeft size={14} />
            {COPY.onThisDayBack}
          </button>
        </div>
      </div>
      {groups.length === 0 ? (
        <p className="empty-state">{COPY.onThisDayEmpty}</p>
      ) : (
        <MemoList pinned={[]} timeline={timeline} groups={dayGroups} now={now} annotationEntry="none" {...actions} />
      )}
    </div>
  );
}
