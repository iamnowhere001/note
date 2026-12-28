/** 链接弹层（M153-01）：⌘K 与选区浮条共用「文本 + 链接」双字段，锚定在链接 / 选区下方（放不下翻到上方、夹在视口内）；Esc / 外点关闭。 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { placeLinkDialog, validateLinkDraft } from '../../../domain/docs/linkEdit.ts';
import type { LinkAnchor } from './linkTarget.ts';

export interface LinkDialogProps {
  initialText: string;
  initialHref: string;
  /** 内链文字随目标文档 / 跨块选区不可改，只允许改链接 */
  readOnlyText: boolean;
  anchor?: LinkAnchor | null;
  onApply: (value: { text: string; href: string }) => void;
  /** refocus=false 用于点击外部关闭：焦点留给用户刚点的位置 */
  onClose: (refocus?: boolean) => void;
}

export function LinkDialog({ initialText, initialHref, readOnlyText, anchor, onApply, onClose }: LinkDialogProps) {
  const [text, setText] = useState(initialText);
  const [href, setHref] = useState(initialHref);
  const [error, setError] = useState('');
  const [placement, setPlacement] = useState<{ left: number; top: number } | null>(null);
  const textRef = useRef<HTMLInputElement>(null);
  const hrefRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const baseId = useId();
  const textId = `${baseId}-text`;
  const hrefId = `${baseId}-href`;

  useLayoutEffect(() => {
    const place = () => {
      const el = boxRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const point = anchor ?? { left: 16, top: 96, bottom: 96 };
      const anchorRect = { left: point.left, top: point.top, bottom: point.bottom, width: 0, height: point.bottom - point.top };
      setPlacement(
        placeLinkDialog(anchorRect, { width: rect.width || 416, height: rect.height || 120 }, { width: window.innerWidth, height: window.innerHeight }),
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor]);

  useEffect(() => {
    const target = initialHref.trim().length === 0 || readOnlyText ? hrefRef.current : textRef.current;
    target?.focus({ preventScroll: true });
    target?.select();
    // 只在打开时决定初始焦点
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 点击弹层外关闭（编辑器选区保持不变）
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
    const res = validateLinkDraft({ text, href });
    if (!res.ok) {
      setError(DOCS_COPY.docsLinkInvalid);
      return;
    }
    onApply({ text: res.text, href: res.href });
  };

  return (
    <div
      ref={boxRef}
      className={`docs-link-dialog${placement ? '' : ' is-placing'}`}
      style={placement ?? undefined}
      role="dialog"
      aria-modal="false"
      aria-label={DOCS_COPY.docsLinkDialogLabel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          submit();
        }
      }}
    >
      <div className="docs-link-grid">
        <label className="docs-link-label" htmlFor={textId}>
          {DOCS_COPY.docsLinkTextLabel}
        </label>
        <input
          id={textId}
          ref={textRef}
          className="docs-link-input"
          type="text"
          aria-label={DOCS_COPY.docsLinkTextLabel}
          placeholder={DOCS_COPY.docsLinkTextPlaceholder}
          value={text}
          readOnly={readOnlyText}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
        />
        <button type="button" className="btn btn-primary docs-link-submit" onClick={submit}>
          {DOCS_COPY.docsLinkApply}
        </button>
        <label className="docs-link-label" htmlFor={hrefId}>
          {DOCS_COPY.docsLinkTitle}
        </label>
        <input
          id={hrefId}
          ref={hrefRef}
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
      </div>
      {readOnlyText ? <p className="docs-link-hint">{DOCS_COPY.docsLinkTextLocked}</p> : null}
      {error.length > 0 ? (
        <p className="docs-link-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}