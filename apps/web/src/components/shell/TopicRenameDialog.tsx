import { useRef, useState, type FormEvent } from 'react';
import { COPY } from '../../design/copy.ts';
import type { SavedSearch } from '../../domain/search/savedSearches.ts';
import type { TopicMutationResult } from '../../types.ts';
import { DialogShell } from '../ui/DialogShell.tsx';

interface Props {
  topic: SavedSearch;
  onClose: () => void;
  onSubmit: (id: string, name: string) => TopicMutationResult;
}

/** 重命名主题弹窗：复用 DialogShell（遮罩 / Esc / 焦点圈定与归还）；校验失败就地提示 */
export function TopicRenameDialog({ topic, onClose, onSubmit }: Props) {
  const [name, setName] = useState(topic.name);
  const [error, setError] = useState<string | null>(null);
  const composingRef = useRef(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = onSubmit(topic.id, name);
    if (!res.ok) setError(res.message);
  };

  return (
    <DialogShell title={COPY.topicRenameTitle} onClose={onClose}>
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
    </DialogShell>
  );
}
