import { COPY } from '../copy.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import type { LocalNote } from '@note/sync';
import type { NoteActions } from '../types.ts';

interface Props extends Pick<NoteActions, 'onTag'> {
  notes: LocalNote[];
  now: number;
  onRestore: (id: string) => void;
  onDeleteForever: (id: string) => void;
}

export function TrashView({ notes, now, onRestore, onDeleteForever, onTag }: Props) {
  const trashed = notes
    .filter((n) => n.deletedAt !== null)
    .sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.navTrash}</h1>
          <p className="page-sub">{COPY.trashSub}</p>
        </div>
      </div>
      {trashed.length === 0 ? (
        <p className="empty-state">{COPY.trashEmpty}</p>
      ) : (
        <ul className="memo-list mt-3 animate-in">
          {trashed.map((n) => (
            <MemoCard
              key={n.id}
              note={n}
              now={now}
              trashMode
              onPin={() => undefined}
              onEdit={() => undefined}
              onDelete={() => undefined}
              onTag={onTag}
              onRestore={onRestore}
              onDeleteForever={n.neverSynced ? onDeleteForever : undefined}
            />
          ))}
        </ul>
      )}
    </div>
  );
}