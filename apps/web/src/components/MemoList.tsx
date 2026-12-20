import { COPY } from '../design/copy.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { MemoCard } from './MemoCard.tsx';
import { IconPin } from './Icon.tsx';

interface ListProps {
  pinned: NoteView[];
  timeline: NoteView[];
  groups: Array<{ key: string; label: string; notes: NoteView[] }>;
  now: number;
  onPin: (id: string) => void;
  onEdit: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  onTag: (name: string) => void;
  readOnly?: boolean;
  /** 刚创建的卡片：短暂亮起一圈暖金「墨迹未干」光环 */
  freshId?: string | null;
}

export function MemoList({ pinned, timeline, groups, now, onPin, onEdit, onDelete, onTag, readOnly = false, freshId = null }: ListProps) {
  const shared = { now, onPin, onEdit, onDelete, onTag, readOnly };
  return (
    <div className="pb-6">
      {pinned.length > 0 && (
        <section aria-label={COPY.pinnedTitle}>
          <h2 className="section-head">
            <IconPin size={13} className="text-[var(--accent)]" />
            {COPY.pinnedTitle}
          </h2>
          <ul className="memo-list">
            {pinned.map((n) => (
              <MemoCard key={n.id} note={n} fresh={n.id === freshId} {...shared} />
            ))}
          </ul>
        </section>
      )}
      {timeline.length === 0 && pinned.length === 0 ? (
        <p className="empty-state" />
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h2 className="day-head">{g.label}</h2>
            <ul className="memo-list">
              {g.notes.map((n) => (
                <MemoCard key={n.id} note={n} fresh={n.id === freshId} {...shared} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
