import { useMemo, useState, type FormEvent } from 'react';
import { COPY, tagSelectTagHint } from '../../design/copy.ts';
import { filterTagCandidates, type TagCandidate } from '../../domain/tags/tagCompletion.ts';
import { normalizeTagTarget, parseComposerTagInput } from '../../domain/tags/tagRename.ts';
import { DialogShell } from '../ui/DialogShell.tsx';

interface Props {
  count: number;
  tags: TagCandidate[];
  onClose: () => void;
  onSubmit: (tagName: string) => void;
}

/** 多选「添加标签」对话框：输入新标签，或点已有标签直接追加到全部选中笔记 */
export function BatchTagDialog({ count, tags, onClose, onSubmit }: Props) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const prefix = normalizeTagTarget(value);
  const candidates = useMemo(() => filterTagCandidates(tags, prefix, 8), [tags, prefix]);
  const canSubmit = prefix.length > 0;

  const submitName = (raw: string) => {
    const parsed = parseComposerTagInput(raw);
    if (!parsed.ok) {
      setError(parsed.error === 'empty' ? COPY.tagSelectTagPlaceholder : COPY.tagRenameInvalid);
      return;
    }
    onSubmit(parsed.name);
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    submitName(value);
  };

  return (
    <DialogShell title={COPY.composerTagAdd} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <p className="text-[13px] text-[var(--ink-muted)]">{tagSelectTagHint(count)}</p>
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          aria-label={COPY.tagNameLabel}
          placeholder={COPY.tagSelectTagPlaceholder}
          autoFocus
          className="field"
        />
        {error && (
          <p className="text-[12px] text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
        {candidates.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] text-[var(--ink-muted)]">{COPY.tagSelectTagExisting}</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={COPY.tagSelectTagExisting}>
              {candidates.map((t) => (
                <button key={t.key} type="button" className="tag-chip" onClick={() => submitName(t.name)}>
                  <span className="text-[var(--accent)] opacity-80">#</span>
                  {t.name}
                  <span className="tabular text-[11px] text-[var(--ink-muted)]">{t.count}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose} className="btn btn-line btn-sm">
            {COPY.cancel}
          </button>
          <button type="submit" disabled={!canSubmit} className="btn btn-primary btn-sm">
            {COPY.tagSelectTagConfirm}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}
