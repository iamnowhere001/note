/** 链接浮层（M68-02 / M88-01）：编辑态 ⌘K 打开，预填当前链接、校验 URL 白名单后设置/移除；Esc/外点关闭。 */
import { useEffect, useRef, useState } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { classifyLink } from '../../../domain/docs/markdown.ts';

interface Props {
  /** 光标位于已有链接时预填，便于修改或移除 */
  initialHref?: string;
  onApply: (href: string) => void;
  onRemove: () => void;
  /** refocus=false 用于点击外部关闭：焦点留给用户刚点的位置 */
  onClose: (refocus?: boolean) => void;
}

export function LinkDialog({ initialHref = '', onApply, onRemove, onClose }: Props) {
  const [href, setHref] = useState(initialHref);
  const [error, setError] = useState('');
  const [hasExisting] = useState(initialHref.trim().length > 0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, []);

  // 点击浮层外关闭（编辑器选区保持不变）
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t && boxRef.current?.contains(t)) return;
      closeRef.current(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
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
      ref={boxRef}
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
        <button type="button" className="btn btn-ghost" disabled={!hasExisting} onClick={onRemove}>
          {DOCS_COPY.docsLinkRemove}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onClose()}>
          {DOCS_COPY.docsLinkCancel}
        </button>
      </div>
    </div>
  );
}