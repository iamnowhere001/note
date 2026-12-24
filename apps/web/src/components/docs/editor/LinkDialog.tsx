/** 链接浮层（M68-02）：编辑态 ⌘K 打开，校验 URL 白名单后设置/移除链接。 */
import { useEffect, useRef, useState } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { classifyLink } from '../../../domain/docs/markdown.ts';

interface Props {
  onApply: (href: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function LinkDialog({ onApply, onRemove, onClose }: Props) {
  const [href, setHref] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = () => {
    const value = href.trim();
    if (classifyLink(value).kind === 'invalid') {
      setError(DOCS_COPY.docsLinkInvalid);
      return;
    }
    onApply(value);
  };

  return (
    <div
      className="docs-link-dialog"
      role="dialog"
      aria-modal="false"
      aria-label={DOCS_COPY.docsInsertLink}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      }}
    >
      <label className="docs-link-label">
        <span>{DOCS_COPY.docsLinkTitle}</span>
        <input
          ref={inputRef}
          className="docs-link-input"
          type="text"
          aria-label={DOCS_COPY.docsLinkTitle}
          placeholder={DOCS_COPY.docsLinkUrlPlaceholder}
          value={href}
          onChange={(e) => {
            setHref(e.target.value);
            setError('');
          }}
        />
      </label>
      {error.length > 0 ? (
        <p className="docs-link-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="docs-link-actions">
        <button type="button" className="btn" onClick={submit}>
          {DOCS_COPY.docsLinkApply}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onRemove}>
          {DOCS_COPY.docsLinkRemove}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {DOCS_COPY.docsLinkCancel}
        </button>
      </div>
    </div>
  );
}
