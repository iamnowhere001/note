/** 新建 / 编辑知识库对话框（M68-01）：名称必填（≤120）、描述可选（≤500）、常用 emoji 图标可选。 */
import { useId, useState, type FormEvent } from 'react';
import { DOC_LIMITS } from '@note/core';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { DialogShell } from '../DialogShell.tsx';

export const KB_ICON_PRESETS = ['📘', '📗', '📙', '📓', '🗂️', '📝', '🧠', '💡', '🧪', '🧭', '📌', '🗒️'] as const;

export interface KbInfoInput {
  title: string;
  description: string;
  icon: string | null;
}

interface Props {
  mode: 'create' | 'edit';
  initial?: KbInfoInput;
  onClose: () => void;
  onSubmit: (input: KbInfoInput) => void;
}

export function DocsKbDialog({ mode, initial, onClose, onSubmit }: Props) {
  const nameId = useId();
  const descId = useId();
  const errorId = useId();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [icon, setIcon] = useState<string | null>(initial?.icon ?? null);
  const trimmed = title.trim();
  const nameInvalid = trimmed.length === 0;
  const descInvalid = description.length > DOC_LIMITS.kbDescription;
  const nameTooLong = trimmed.length > DOC_LIMITS.kbTitle;
  const canSave = !nameInvalid && !nameTooLong && !descInvalid;
  const error = nameInvalid && title.length > 0
    ? DOCS_COPY.docsKbNameRequired
    : nameTooLong
      ? DOCS_COPY.docsKbNameTooLong(DOC_LIMITS.kbTitle)
      : descInvalid
        ? DOCS_COPY.docsKbDescTooLong(DOC_LIMITS.kbDescription)
        : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSubmit({ title: trimmed, description: description.trim(), icon });
  };

  return (
    <DialogShell title={mode === 'create' ? DOCS_COPY.docsKbCreateTitle : DOCS_COPY.docsKbEditTitle} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]" htmlFor={nameId}>
          {DOCS_COPY.docsKbNameLabel}
          <input
            id={nameId}
            autoFocus
            value={title}
            maxLength={DOC_LIMITS.kbTitle + 10}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={DOCS_COPY.docsKbNamePlaceholder}
            className="field"
            aria-invalid={nameTooLong || undefined}
            aria-describedby={error ? errorId : undefined}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]" htmlFor={descId}>
          {DOCS_COPY.docsKbDescLabel}
          <textarea
            id={descId}
            value={description}
            rows={2}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={DOCS_COPY.docsKbDescPlaceholder}
            className="field resize-none"
            aria-invalid={descInvalid || undefined}
          />
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-[12.5px] text-[var(--ink-muted)]">{DOCS_COPY.docsKbIconLabel}</span>
          <div className="icon-grid" role="group" aria-label={DOCS_COPY.docsKbIconLabel}>
            <button
              type="button"
              className="icon-option"
              aria-pressed={icon === null}
              aria-label={DOCS_COPY.docsKbIconNone}
              title={DOCS_COPY.docsKbIconNone}
              onClick={() => setIcon(null)}
            >
              —
            </button>
            {KB_ICON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="icon-option"
                aria-pressed={icon === preset}
                aria-label={preset}
                title={preset}
                onClick={() => setIcon(preset)}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p id={errorId} className="text-[12px] text-[var(--danger)]" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={onClose} className="btn btn-line btn-sm">
            {DOCS_COPY.docsCancel}
          </button>
          <button type="submit" disabled={!canSave} className="btn btn-sm btn-primary">
            {mode === 'create' ? DOCS_COPY.docsCreate : DOCS_COPY.docsSave}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}