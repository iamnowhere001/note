/** 知识库批量导出选择对话框（M102-01）：未删文档按树前序列出，默认全选，可逐篇勾选后打包为 ZIP。 */
import { useMemo, useState, type CSSProperties } from 'react';
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { kbExportEntries } from '../../domain/docs/export.ts';
import { DialogShell } from '../ui/DialogShell.tsx';

interface Props {
  kb: LocalKb;
  docs: readonly LocalDoc[];
  onClose: () => void;
  onExport: (ids: string[]) => void;
}

export function KbExportDialog({ kb, docs, onClose, onExport }: Props) {
  const entries = useMemo(() => kbExportEntries(docs, kb.id), [docs, kb.id]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(entries.map((e) => e.id)));
  const allSelected = entries.length > 0 && selected.size === entries.length;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(entries.map((e) => e.id)));
  };

  const confirm = () => {
    if (selected.size === 0) return;
    onExport(entries.filter((e) => selected.has(e.id)).map((e) => e.id));
    onClose();
  };

  return (
    <DialogShell
      title={DOCS_COPY.docsKbExportTitle}
      subtitle={DOCS_COPY.docsKbExportHint}
      onClose={onClose}
      panelClassName="docs-export-panel"
    >
      {entries.length === 0 ? (
        <p className="docs-export-empty">{DOCS_COPY.docsKbExportEmpty}</p>
      ) : (
        <>
          <div className="docs-export-bulk">
            <span className="docs-export-count">{DOCS_COPY.docsKbExportCount(selected.size, entries.length)}</span>
            <button type="button" className="docs-export-toggle" onClick={toggleAll}>
              {allSelected ? DOCS_COPY.docsKbExportClearSelection : DOCS_COPY.docsKbExportSelectAll}
            </button>
          </div>
          <ul className="docs-export-list" aria-label={DOCS_COPY.docsKbExportListLabel}>
            {entries.map((entry) => {
              const active = selected.has(entry.id);
              return (
                <li key={entry.id}>
                  <label
                    className="docs-export-row"
                    style={{ '--docs-export-depth': entry.depth - 1 } as CSSProperties}
                  >
                    <input
                      type="checkbox"
                      className="docs-export-check"
                      checked={active}
                      onChange={() => toggle(entry.id)}
                    />
                    <span className="docs-export-name">{entry.title}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
          {DOCS_COPY.docsCancel}
        </button>
        <button type="button" className="btn btn-sm btn-primary" disabled={selected.size === 0} onClick={confirm}>
          {DOCS_COPY.docsKbExportConfirm(selected.size)}
        </button>
      </div>
    </DialogShell>
  );
}