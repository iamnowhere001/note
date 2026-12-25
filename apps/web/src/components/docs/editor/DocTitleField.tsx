/** 文档标题输入与编辑提示（M71-01 / M88-01）：随内容换行增高、超长粘贴不静默截断、保存/字数提示。 */
import { useLayoutEffect, useRef } from 'react';
import { DOC_LIMITS } from '@note/core';
import { DOCS_COPY } from '../../../design/docsCopy.ts';

interface Props {
  title: string;
  notice: string;
  fallbackHint: boolean;
  saveError: string;
  contentLength: number;
  onChange: (value: string) => void;
  onNotice: (message: string) => void;
  onEnter: () => void;
  onBlur: () => void;
}

export function DocTitleField({
  title,
  notice,
  fallbackHint,
  saveError,
  contentLength,
  onChange,
  onNotice,
  onEnter,
  onBlur,
}: Props) {
  const elRef = useRef<HTMLTextAreaElement>(null);

  // 标题输入框随内容换行增高：长标题（如书名）编辑时完整可见，不横向截断
  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  return (
    <>
      <textarea
        ref={elRef}
        className="docs-editor-title"
        rows={1}
        aria-label={DOCS_COPY.docsEditTitleLabel}
        placeholder={DOCS_COPY.docsTitlePlaceholder}
        maxLength={DOC_LIMITS.docTitle}
        value={title}
        onChange={(e) => onChange(e.target.value.replace(/\r?\n/g, ' '))}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text/plain');
          if (text.length === 0) return;
          const el = e.currentTarget;
          const start = el.selectionStart ?? title.length;
          const end = el.selectionEnd ?? title.length;
          const pasted = text.replace(/\r?\n/g, ' ');
          const next = title.slice(0, start) + pasted + title.slice(end);
          if (next.length > DOC_LIMITS.docTitle) {
            e.preventDefault();
            onNotice(DOCS_COPY.docsTitleTooLong(DOC_LIMITS.docTitle));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onEnter();
          }
        }}
        onBlur={onBlur}
      />
      {notice.length > 0 ? (
        <p className="docs-editor-hint docs-editor-title-notice" role="status">
          {notice}
        </p>
      ) : null}
      {fallbackHint ? (
        <p className="docs-editor-hint docs-editor-fallback" role="status">
          {DOCS_COPY.docsSourceFallbackHint}
        </p>
      ) : null}
      {saveError.length > 0 ? (
        <p className="docs-editor-hint docs-editor-save-error" role="alert">
          {saveError}
        </p>
      ) : contentLength >= DOC_LIMITS.docContentWarnAt ? (
        <p className="docs-editor-hint docs-editor-save-notice" role="status">
          {DOCS_COPY.docsContentNearLimit(contentLength)}
        </p>
      ) : null}
    </>
  );
}