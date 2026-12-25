import { useRef, useState, type FormEvent } from 'react';
import { COPY } from '../../design/copy.ts';
import type { TopicMutationResult } from '../../types.ts';

interface Props {
  query: string;
  onSave: (name: string) => TopicMutationResult;
  onCancel: () => void;
}

/** 搜索浮层内的「存为主题」表单：校验失败就地提示，不关闭浮层 */
export function SearchSaveForm({ query, onSave, onCancel }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const composingRef = useRef(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = onSave(name);
    if (!res.ok) setError(res.message);
  };

  return (
    <form
      onSubmit={submit}
      className="mt-2.5 flex flex-col gap-2 rounded-[12px] border border-[var(--line-hair)] bg-[var(--panel)] p-3"
      aria-label={COPY.topicSaveTitle}
    >
      <label className="flex flex-col gap-1.5 text-[12px] text-[var(--ink-muted)]">
        {COPY.topicNameLabel}
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              if (composingRef.current || e.nativeEvent.isComposing) return;
              e.preventDefault();
              e.stopPropagation();
              onCancel();
            } else if (e.key === 'Enter' && (composingRef.current || e.nativeEvent.isComposing)) {
              e.preventDefault();
            }
          }}
          autoFocus
          className="field"
          placeholder={COPY.topicNamePlaceholder}
          aria-label={COPY.topicNameLabel}
        />
      </label>
      {error && (
        <p className="text-[12px] text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11.5px] tracking-[0.02em] text-[var(--ink-muted)]" title={query}>
          {query}
        </span>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" className="btn btn-line btn-sm" onClick={onCancel}>
            {COPY.cancel}
          </button>
          <button type="submit" className="btn btn-primary btn-sm">
            {COPY.topicSaveConfirm}
          </button>
        </div>
      </div>
    </form>
  );
}
