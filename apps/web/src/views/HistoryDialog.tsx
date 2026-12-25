import { useMemo } from 'react';
import type { NoteHistoryEntry } from '@note/sync';
import { COPY, historySavedAtLabel } from '../design/copy.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { IconHistory } from '../components/icons/Icon.tsx';
import { DialogShell } from '../components/ui/DialogShell.tsx';
import { RichContent } from '../components/rich/RichContent.tsx';
import '../styles/page.css';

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

  return (
    <DialogShell title={COPY.historyTitle} subtitle={COPY.historySub} onClose={onClose} panelClassName="dialog-panel-wide" closeLabel={COPY.historyClose}>
      <div className="history-list">
        <section aria-label={COPY.historyCurrent} className="history-card">
          <div className="history-card-head">
            <span className="history-card-label">{COPY.historyCurrent}</span>
          </div>
          <div className="history-body">
            <RichContent content={note.content} />
          </div>
        </section>

        {loading ? (
          <p className="empty-state">{COPY.historyLoading}</p>
        ) : sorted.length === 0 ? (
          <p className="empty-state">{COPY.historyEmpty}</p>
        ) : (
          sorted.map((entry) => (
            <section key={entry.id} aria-label={historySavedAtLabel(entry.savedAt)} className="history-card">
              <div className="history-card-head">
                <span className="history-card-time">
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
              <div className="history-body">
                <RichContent content={entry.content} />
              </div>
            </section>
          ))
        )}
      </div>
    </DialogShell>
  );
}
