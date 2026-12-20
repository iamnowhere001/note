import { useEffect, useMemo } from 'react';
import type { NoteHistoryEntry } from '@note/sync';
import { COPY, historySavedAtLabel } from '../design/copy.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { IconClose, IconHistory } from '../components/Icon.tsx';
import { RichContent } from '../components/rich/RichContent.tsx';

interface Props {
  note: NoteView;
  entries: NoteHistoryEntry[];
  loading: boolean;
  onRestore: (content: string) => void;
  onClose: () => void;
}

/** 版本历史弹窗（M6-07）：展示本机保存的旧版本，可一键恢复为其中任一版 */
export function HistoryDialog({ note, entries, loading, onRestore, onClose }: Props) {
  const sorted = useMemo(() => [...entries].sort((a, b) => b.savedAt - a.savedAt || b.id - a.id), [entries]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel pop-in" style={{ maxWidth: 560 }}>
        <div className="dialog-head">
          <div>
            <h2 id="history-dialog-title" className="dialog-title">
              {COPY.historyTitle}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">{COPY.historySub}</p>
          </div>
          <button type="button" className="icon-btn dialog-close" aria-label={COPY.historyClose} onClick={onClose}>
            <IconClose size={16} />
          </button>
        </div>

        <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto">
          <section aria-label={COPY.historyCurrent} className="rounded-[12px] border border-[var(--line-hair)] p-3">
            <div className="mb-1 flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--ink)]">{COPY.historyCurrent}</span>
            </div>
            <div className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
              <RichContent content={note.content} />
            </div>
          </section>

          {loading ? (
            <p className="empty-state">{COPY.historyLoading}</p>
          ) : sorted.length === 0 ? (
            <p className="empty-state">{COPY.historyEmpty}</p>
          ) : (
            sorted.map((entry) => (
              <section key={entry.id} aria-label={historySavedAtLabel(entry.savedAt)} className="rounded-[12px] border border-[var(--line-hair)] p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <IconHistory size={13} />
                    {historySavedAtLabel(entry.savedAt)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-line btn-sm"
                    onClick={() => onRestore(entry.content)}
                    disabled={entry.content === note.content}
                  >
                    {COPY.historyRestore}
                  </button>
                </div>
                <div className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
                  <RichContent content={entry.content} />
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
