/** 从卡片起文：选 1–8 张本机卡片作为素材带入文档（M172-01）。 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { CARD_STARTER_LIMIT } from '../../domain/docs/docBridge.ts';
import { summarizeCard } from '../../domain/docs/refPicker.ts';
import { DialogShell } from '../ui/DialogShell.tsx';
import '../../styles/docs/doc-bridge.css';

interface Props {
  notes: readonly LocalNote[];
  onConfirm: (cards: LocalNote[]) => void;
  onClose: () => void;
}

export function CardPickDialog({ notes, onConfirm, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchId = useId();

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const active = useMemo(
    () => notes.filter((n) => n.deletedAt === null).sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );
  const byId = useMemo(() => new Map(active.map((n) => [n.id, n])), [active]);
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () => (q.length === 0 ? active : active.filter((n) => n.content.toLowerCase().includes(q))),
    [active, q],
  );
  const atLimit = selected.length >= CARD_STARTER_LIMIT;
  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= CARD_STARTER_LIMIT) return prev;
      return [...prev, id];
    });
  };
  const picked = selected.map((id) => byId.get(id)).filter((n): n is LocalNote => n !== undefined);

  return (
    <DialogShell title={DOCS_COPY.docsCardPickTitle} onClose={onClose} panelClassName="docs-card-pick-panel">
      <div className="docs-card-pick">
        <p className="docs-card-pick-hint">{DOCS_COPY.docsCardPickHint}</p>
        <input
          ref={inputRef}
          id={searchId}
          className="field"
          type="search"
          aria-label={DOCS_COPY.docsCardPickSearch}
          placeholder={DOCS_COPY.docsCardPickPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {visible.length > 0 ? (
          <div className="docs-card-pick-list" role="group" aria-label={DOCS_COPY.docsCardPickTitle}>
            {visible.map((note) => {
              const on = selected.includes(note.id);
              const disabled = !on && atLimit;
              return (
                <label key={note.id} className={`docs-card-pick-row${on ? ' is-selected' : ''}`}>
                  <input type="checkbox" checked={on} disabled={disabled} onChange={() => toggle(note.id)} />
                  <span className="docs-card-pick-label">{summarizeCard(note.content, 72)}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <p className="docs-card-pick-empty" role="status">
            {DOCS_COPY.docsCardPickEmpty}
          </p>
        )}
        <div className="docs-card-pick-meta">
          <span>{atLimit ? DOCS_COPY.docsCardPickLimit(CARD_STARTER_LIMIT) : DOCS_COPY.docsCardPickCount(selected.length, CARD_STARTER_LIMIT)}</span>
          {selected.length > 0 ? (
            <button type="button" className="docs-card-pick-clear" onClick={() => setSelected([])}>
              {DOCS_COPY.docsCardPickClear}
            </button>
          ) : null}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
            {DOCS_COPY.docsCancel}
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={picked.length === 0} onClick={() => onConfirm(picked)}>
            {DOCS_COPY.docsCardPickConfirm(picked.length)}
          </button>
        </div>
      </div>
    </DialogShell>
  );
}
