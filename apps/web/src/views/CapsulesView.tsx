import { COPY } from '../design/copy.ts';
import { formatUnlockDate } from '../domain/notes/capsules.ts';
import { IconArrowLeft, IconLock, IconTrash } from '../components/icons/Icon.tsx';
import type { NoteView } from '../domain/notes/view.ts';
import '../styles/page.css';

interface Props {
  notes: NoteView[];
  now: number;
  onDelete: (id: string) => void;
  onBack: () => void;
}

/** 时间胶囊管理页（M8-02）：列出封存中的胶囊，只显示解锁日期与删除入口，不泄露内容 */
export function CapsulesView({ notes, onDelete, onBack }: Props) {
  const sorted = [...notes].sort((a, b) => (a.unlockAt ?? 0) - (b.unlockAt ?? 0));
  return (
    <div className="pb-10">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">{COPY.capsulesTitle}</h1>
          <p className="page-sub">{COPY.capsulesSub}</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-text btn-sm" onClick={onBack}>
            <IconArrowLeft size={14} />
            {COPY.capsulesBack}
          </button>
        </div>
      </div>
      {sorted.length === 0 ? (
        <p className="empty-state">{COPY.capsulesEmpty}</p>
      ) : (
        <>
          <p className="mb-2 text-[12px] text-[var(--ink-muted)]">{COPY.capsulesManageHint}</p>
          <ul className="memo-list mt-3 animate-in">
            {sorted.map((n) => (
              <li key={n.id} className="memo-item">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[13.5px] text-[var(--ink)]">
                    <IconLock size={15} />
                    {COPY.trashCapsuleLocked}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={COPY.deleteNote}
                    title={COPY.deleteNote}
                    onClick={() => onDelete(n.id)}
                  >
                    <IconTrash size={15} />
                  </button>
                </div>
                <p className="mt-1.5 text-[12px] text-[var(--ink-muted)]">
                  {COPY.capsulesUnlockAt} {formatUnlockDate(n.unlockAt ?? 0)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
