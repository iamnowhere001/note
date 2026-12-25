/** 卡片 / 文档选择器（M88-04）：搜索本机 notes / docs（最多 8 条），↑↓ 选择、Enter 插入、Esc / 外点关闭。 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LocalDoc, LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { refInsertMarkdown, searchRefOptions, type RefPickerKind } from '../../../domain/docs/refPicker.ts';

interface Props {
  kind: RefPickerKind;
  notes: readonly LocalNote[];
  docs: readonly LocalDoc[];
  onPick: (markdown: string) => void;
  onClose: (returnFocus?: boolean) => void;
}

function copyOf(kind: RefPickerKind) {
  if (kind === 'doc-link') {
    return { label: DOCS_COPY.docsRefPickerDocLabel, placeholder: DOCS_COPY.docsRefPickerDocPlaceholder, empty: DOCS_COPY.docsRefPickerDocEmpty };
  }
  const label = kind === 'note-embed' ? DOCS_COPY.docsRefPickerNoteEmbedLabel : DOCS_COPY.docsRefPickerNoteRefLabel;
  return { label, placeholder: DOCS_COPY.docsRefPickerNotePlaceholder, empty: DOCS_COPY.docsRefPickerNoteEmpty };
}

export function DocRefPicker({ kind, notes, docs, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const copy = copyOf(kind);
  const options = useMemo(() => searchRefOptions(kind, notes, docs, query), [kind, notes, docs, query]);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, [kind]);

  useEffect(() => {
    setActive(0);
  }, [query, kind]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t && boxRef.current?.contains(t)) return;
      closeRef.current(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);

  const pickAt = (index: number) => {
    const option = options[index];
    if (!option) return;
    onPick(refInsertMarkdown(kind, option));
  };

  return (
    <div
      ref={boxRef}
      className="docs-ref-picker"
      role="dialog"
      aria-modal="false"
      aria-label={copy.label}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose(true);
        } else if (e.key === 'ArrowDown' && options.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setActive((prev) => (prev + 1) % options.length);
        } else if (e.key === 'ArrowUp' && options.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setActive((prev) => (prev - 1 + options.length) % options.length);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          pickAt(active);
        }
      }}
    >
      <div className="docs-ref-picker-head">
        <input
          ref={inputRef}
          className="docs-ref-picker-input"
          type="search"
          aria-label={copy.label}
          placeholder={copy.placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="docs-icon-btn" aria-label={DOCS_COPY.docsDismiss} title={DOCS_COPY.docsDismiss} onClick={() => onClose(true)}>
          ×
        </button>
      </div>
      {options.length > 0 ? (
        <div className="docs-ref-picker-list" role="listbox" aria-label={copy.label}>
          {options.map((option, i) => (
            <button
              key={option.id}
              type="button"
              role="option"
              aria-selected={i === active}
              className={`docs-ref-picker-item${i === active ? ' is-active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pickAt(i)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : (
        <p className="docs-ref-picker-empty" role="status">
          {copy.empty}
        </p>
      )}
    </div>
  );
}
