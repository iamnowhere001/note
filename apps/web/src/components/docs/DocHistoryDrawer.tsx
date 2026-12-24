/** 本机版本历史抽屉（M68-05）：右侧（窄屏底部）列出条目，支持选中看差异、重命名与删除。 */
import { useMemo, useState } from 'react';
import type { DocHistoryEntry } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { historyDeltas, previewLine } from '../../domain/docs/historyDiff.ts';

interface Props {
  entries: readonly DocHistoryEntry[];
  loading: boolean;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onRename: (id: number, name: string | null) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}

export function DocHistoryDrawer({ entries, loading, selectedId, onSelect, onRename, onDelete, onClose }: Props) {
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const deltas = useMemo(() => historyDeltas(entries), [entries]);
  const labelOf = (entry: DocHistoryEntry): string => entry.name ?? formatDocTime(entry.savedAt);

  const beginRename = (entry: DocHistoryEntry) => {
    setRenamingId(entry.id);
    setRenameValue(entry.name ?? '');
  };
  const commitRename = (id: number) => {
    const next = renameValue.trim();
    onRename(id, next.length > 0 ? next : null);
    setRenamingId(null);
  };

  return (
    <aside className="docs-history-drawer" role="dialog" aria-label={DOCS_COPY.docsHistoryTitle}>
      <div className="docs-history-head">
        <h2 className="docs-history-title">{DOCS_COPY.docsHistoryTitle}</h2>
        <button type="button" className="docs-history-close" aria-label={DOCS_COPY.docsHistoryClose} onClick={onClose}>
          ×
        </button>
      </div>
      {loading ? (
        <p className="docs-history-empty" role="status">
          {DOCS_COPY.docsHistoryLoading}
        </p>
      ) : entries.length === 0 ? (
        <p className="docs-history-empty">{DOCS_COPY.docsHistoryEmpty}</p>
      ) : (
        <ul className="docs-history-list">
          {entries.map((entry, idx) => {
            const label = labelOf(entry);
            const delta = deltas[idx] ?? { added: 0, removed: 0 };
            return (
              <li key={entry.id} className={`docs-history-item${selectedId === entry.id ? ' is-selected' : ''}`}>
                <button
                  type="button"
                  className="docs-history-row"
                  aria-pressed={selectedId === entry.id}
                  onClick={() => onSelect(entry.id)}
                >
                  <span className="docs-history-name">{label}</span>
                  <span className="docs-history-meta">
                    <span>{formatDocTime(entry.savedAt)}</span>
                    <span className="docs-history-delta">{DOCS_COPY.docsHistoryDelta(delta.added, delta.removed)}</span>
                  </span>
                  <span className="docs-history-preview">{previewLine(entry.content) || DOCS_COPY.docsHistoryEmptyPreview}</span>
                </button>
                <div className="docs-history-item-actions">
                  {renamingId === entry.id ? (
                    <form
                      className="docs-history-rename"
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(entry.id);
                      }}
                    >
                      <input
                        className="docs-history-input"
                        aria-label={DOCS_COPY.docsHistoryRenameLabel}
                        value={renameValue}
                        autoFocus
                        maxLength={40}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setRenamingId(null);
                          }
                        }}
                      />
                      <button type="submit" className="docs-history-mini">
                        {DOCS_COPY.docsHistorySaveName}
                      </button>
                      <button type="button" className="docs-history-mini" onClick={() => setRenamingId(null)}>
                        {DOCS_COPY.docsHistoryCancel}
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="docs-history-mini"
                        aria-label={DOCS_COPY.docsHistoryRenameAria(label)}
                        onClick={() => beginRename(entry)}
                      >
                        {DOCS_COPY.docsHistoryRename}
                      </button>
                      <button
                        type="button"
                        className="docs-history-mini"
                        aria-label={DOCS_COPY.docsHistoryDeleteAria(label)}
                        onClick={() => {
                          if (selectedId === entry.id) onSelect(null);
                          onDelete(entry.id);
                        }}
                      >
                        {DOCS_COPY.docsHistoryDelete}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
