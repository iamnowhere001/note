import { isSealed } from '@note/core';
import { COPY } from '../design/copy.ts';
import { formatUnlockDate } from '../domain/notes/capsules.ts';
import { MemoCard } from '../components/MemoCard.tsx';
import { IconLock } from '../components/Icon.tsx';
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
          {trashed.map((n) =>
            isSealed(n, now) ? (
              <li key={n.id} className="memo-item">
                <div className="flex items-center gap-2 text-[13.5px] text-[var(--ink)]">
                  <IconLock size={15} />
                  {COPY.trashCapsuleLocked}
                </div>
                <p className="mt-1.5 text-[12px] text-[var(--ink-muted)]">
                  {COPY.capsulesUnlockAt} {formatUnlockDate(n.unlockAt ?? 0)}
                </p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn btn-line" onClick={() => onRestore(n.id)}>
                    {COPY.restore}
                  </button>
                  {n.neverSynced && (
                    <button type="button" className="btn btn-line" onClick={() => onDeleteForever(n.id)}>
                      {COPY.deleteForever}
                    </button>
                  )}
                </div>
              </li>
            ) : (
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
            ),
          )}
        </ul>
      )}
    </div>
  );
}
