import { COPY } from '../copy.ts';
import { MemoCard } from '../components/MemoList.tsx';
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
    <div>
      <h1 className="pt-6 pb-1 text-[20px] font-semibold text-[var(--ink)]">{COPY.navTrash}</h1>
      <p className="pb-4 text-[13px] text-[var(--ink-muted)]">
        删除的卡片在回收站保留 30 天，期间可以恢复；到期后由维护任务自动清理。
      </p>
      {trashed.length === 0 ? (
        <p className="py-10 text-[15px] text-[var(--ink-muted)]">{COPY.trashEmpty}</p>
      ) : (
        <ul>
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
