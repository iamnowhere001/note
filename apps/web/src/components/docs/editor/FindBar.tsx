/** 查找/替换浮条（M68-02）：所见即所得模式下的查找、上下跳转、单条与全部替换。 */
import { useEffect, useRef } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';

interface Props {
  replaceOpen: boolean;
  query: string;
  replacement: string;
  total: number;
  index: number;
  titleHit: boolean;
  message: string;
  onChangeQuery: (v: string) => void;
  onChangeReplacement: (v: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
  onToggleReplace: () => void;
}

export function FindBar({
  replaceOpen,
  query,
  replacement,
  total,
  index,
  titleHit,
  message,
  onChangeQuery,
  onChangeReplacement,
  onPrev,
  onNext,
  onReplaceOne,
  onReplaceAll,
  onClose,
  onToggleReplace,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, [replaceOpen]);

  const countText = query.length === 0 ? DOCS_COPY.docsFindEmpty : total === 0 ? DOCS_COPY.docsFindNoMatch : DOCS_COPY.docsFindCount(index, total);

  return (
    <div className="docs-find-bar" role="search" aria-label={DOCS_COPY.docsFindPlaceholder}>
      <div className="docs-find-row">
        <input
          ref={inputRef}
          className="docs-find-input"
          type="text"
          aria-label={DOCS_COPY.docsFindPlaceholder}
          placeholder={DOCS_COPY.docsFindPlaceholder}
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) onPrev();
              else onNext();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }
          }}
        />
        <span className="docs-find-count" role="status" aria-live="polite">
          {countText}
          {titleHit ? ` · ${DOCS_COPY.docsFindTitleHit}` : ''}
        </span>
        <button type="button" className="docs-icon-btn" aria-label={DOCS_COPY.docsFindPrev} title={DOCS_COPY.docsFindPrev} onClick={onPrev}>
          ↑
        </button>
        <button type="button" className="docs-icon-btn" aria-label={DOCS_COPY.docsFindNext} title={DOCS_COPY.docsFindNext} onClick={onNext}>
          ↓
        </button>
        <button
          type="button"
          className="docs-icon-btn"
          aria-label={DOCS_COPY.docsReplaceOne}
          title={DOCS_COPY.docsReplaceOne}
          aria-pressed={replaceOpen}
          onClick={onToggleReplace}
        >
          ⇄
        </button>
        <button type="button" className="docs-icon-btn" aria-label={DOCS_COPY.docsFindClose} title={DOCS_COPY.docsFindClose} onClick={onClose}>
          ×
        </button>
      </div>
      {replaceOpen ? (
        <div className="docs-find-row">
          <input
            className="docs-find-input"
            type="text"
            aria-label={DOCS_COPY.docsReplacePlaceholder}
            placeholder={DOCS_COPY.docsReplacePlaceholder}
            value={replacement}
            onChange={(e) => onChangeReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onReplaceOne();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              }
            }}
          />
          <button type="button" className="docs-find-btn" onClick={onReplaceOne}>
            {DOCS_COPY.docsReplaceOne}
          </button>
          <button type="button" className="docs-find-btn" onClick={onReplaceAll}>
            {DOCS_COPY.docsReplaceAll}
          </button>
        </div>
      ) : null}
      {message.length > 0 ? (
        <div className="docs-find-msg" role="status">
          {message}
        </div>
      ) : null}
    </div>
  );
}
