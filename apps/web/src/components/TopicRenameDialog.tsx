import { useEffect, useRef, useState, type FormEvent } from 'react';
import { COPY } from '../design/copy.ts';
import type { SavedSearch } from '../domain/search/savedSearches.ts';
import type { TopicMutationResult } from '../types.ts';
import { IconClose } from './Icon.tsx';

interface Props {
  topic: SavedSearch;
  onClose: () => void;
  onSubmit: (id: string, name: string) => TopicMutationResult;
}

/** 重命名主题弹窗：沿用标签弹窗的遮罩 / Esc / 焦点归还；校验失败就地提示 */
export function TopicRenameDialog({ topic, onClose, onSubmit }: Props) {
  const [name, setName] = useState(topic.name);
  const [error, setError] = useState<string | null>(null);
  const composingRef = useRef(false);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = onSubmit(topic.id, name);
    if (!res.ok) setError(res.message);
  };

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel pop-in">
        <div className="dialog-head">
          <h2 id="topic-dialog-title" className="dialog-title">
            {COPY.topicRenameTitle}
          </h2>
          <button type="button" className="icon-btn dialog-close" aria-label={COPY.close} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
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
                if (e.key === 'Enter' && (composingRef.current || e.nativeEvent.isComposing)) e.preventDefault();
              }}
              aria-label={COPY.topicNameLabel}
              autoFocus
              className="field"
            />
          </label>
          {error && (
            <p className="text-[12px] text-[var(--danger)]" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" onClick={onClose} className="btn btn-line btn-sm">
              {COPY.cancel}
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              {COPY.topicRenameConfirm}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
