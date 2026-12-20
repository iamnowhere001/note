import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { LocalNote } from '@note/sync';
import { tagNameKey } from '@note/core';
import {
  COPY,
  tagDeleteEmptyWarning,
  tagDeleteHint,
  tagDeleteIncludeChildren,
  tagMovePreview,
  tagRenamePreview,
} from '../design/copy.ts';
import { planTagDelete, planTagMove, type TagDeletePlan, type TagMovePlan } from '../domain/tags/tagActions.ts';
import { normalizeTagIcon, TAG_ICON_PRESETS } from '../domain/tags/tagMeta.ts';
import { normalizeTagTarget, planTagRename } from '../domain/tags/tagRename.ts';
import type { TagDialogRequest, TagEditPayload } from '../types.ts';
import { findTagNode, type TagNode } from '../domain/notes/view.ts';
import { IconClose } from './Icon.tsx';

interface Props {
  request: TagDialogRequest | null;
  nodes: TagNode[];
  notes: LocalNote[];
  onClose: () => void;
  onEditSubmit: (payload: TagEditPayload) => void;
  onMoveSubmit: (plan: TagMovePlan) => void;
  onDeleteSubmit: (plan: TagDeletePlan) => void;
}

function DialogShell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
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

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tag-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-panel pop-in">
        <div className="dialog-head">
          <h2 id="tag-dialog-title" className="dialog-title">
            {title}
          </h2>
          <button type="button" className="icon-btn dialog-close" aria-label={COPY.close} onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function DialogActions({
  confirmLabel,
  canConfirm,
  danger = false,
  onCancel,
}: {
  confirmLabel: string;
  canConfirm: boolean;
  danger?: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="dialog-actions">
      <button type="button" onClick={onCancel} className="btn btn-line btn-sm">
        {COPY.cancel}
      </button>
      <button type="submit" disabled={!canConfirm} className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`}>
        {confirmLabel}
      </button>
    </div>
  );
}

function EditBody({
  node,
  notes,
  onCancel,
  onSubmit,
}: {
  node: TagNode;
  notes: LocalNote[];
  onCancel: () => void;
  onSubmit: (payload: TagEditPayload) => void;
}) {
  const [name, setName] = useState(node.name);
  const [icon, setIcon] = useState(node.icon ?? '');
  const trimmedIcon = icon.trim();
  const iconValue = trimmedIcon.length === 0 ? null : normalizeTagIcon(trimmedIcon);
  const iconInvalid = trimmedIcon.length > 0 && iconValue === null;
  const target = normalizeTagTarget(name);
  const sameName = target.length > 0 && tagNameKey(target) === node.key;
  const nameChanged = !sameName && target.length > 0;
  const result = nameChanged ? planTagRename(notes, node.key, name) : null;
  const plan = result?.ok ? result.plan : null;
  const nameError =
    target.length === 0
      ? COPY.tagRenameInvalid
      : result && !result.ok
        ? result.error === 'same'
          ? COPY.tagRenameSame
          : COPY.tagRenameInvalid
        : null;
  const iconChanged = (iconValue ?? null) !== (node.icon ?? null);
  const canSave = !iconInvalid && nameError === null && (nameChanged ? plan !== null && plan.changes.length > 0 : iconChanged);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSubmit({ key: node.key, plan: nameChanged ? plan : null, icon: iconValue });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5">
      <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
        {COPY.tagNameLabel}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label={COPY.tagNameLabel}
          autoFocus
          className="field"
        />
      </label>
      <p className="text-[12px] text-[var(--ink-muted)]">{COPY.tagRenameScopeHint}</p>
      {nameError && (
        <p className="text-[12px] text-[var(--danger)]" role="alert">
          {nameError}
        </p>
      )}
      {nameChanged && plan && (
        <p className="text-[13px] text-[var(--ink)]">
          {plan.changes.length === 0 ? COPY.tagRenameNoChange : tagRenamePreview(plan.changes.length, plan.mergeIntoExisting)}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <span className="text-[12.5px] text-[var(--ink-muted)]">{COPY.tagIconLabel}</span>
        <div className="icon-grid" role="group" aria-label={COPY.tagIconLabel}>
          <button
            type="button"
            className="icon-option"
            aria-pressed={trimmedIcon.length === 0}
            aria-label={COPY.tagIconNone}
            title={COPY.tagIconNone}
            onClick={() => setIcon('')}
          >
            #
          </button>
          {TAG_ICON_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="icon-option"
              aria-pressed={icon === preset}
              aria-label={preset}
              onClick={() => setIcon(preset)}
            >
              {preset}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
          {COPY.tagIconCustomLabel}
          <input
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            placeholder={COPY.tagIconCustomPlaceholder}
            aria-label={COPY.tagIconCustomLabel}
            className="field"
          />
        </label>
        {iconInvalid && (
          <p className="text-[12px] text-[var(--danger)]" role="alert">
            {COPY.tagIconInvalid}
          </p>
        )}
      </div>

      <DialogActions confirmLabel={COPY.tagEditConfirm} canConfirm={canSave} onCancel={onCancel} />
    </form>
  );
}

function flattenNodes(nodes: TagNode[], out: TagNode[] = []): TagNode[] {
  for (const node of nodes) {
    out.push(node);
    flattenNodes(node.children, out);
  }
  return out;
}

function MoveBody({
  node,
  nodes,
  notes,
  onCancel,
  onSubmit,
}: {
  node: TagNode;
  nodes: TagNode[];
  notes: LocalNote[];
  onCancel: () => void;
  onSubmit: (plan: TagMovePlan) => void;
}) {
  const [dest, setDest] = useState('');
  const options = useMemo(
    () => flattenNodes(nodes).filter((n) => n.key !== node.key && !n.key.startsWith(`${node.key}/`)),
    [nodes, node.key],
  );
  const result = dest === '' ? null : planTagMove(notes, node.key, dest === '__root__' ? null : dest);
  const plan = result?.ok ? result.plan : null;
  const error = result && !result.ok ? (result.error === 'same' ? COPY.tagMoveSame : COPY.tagMoveInvalid) : null;
  const canConfirm = plan !== null && plan.changes.length > 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (plan && canConfirm) onSubmit(plan);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5">
      <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
        {COPY.tagMoveTargetLabel}
        <select value={dest} onChange={(e) => setDest(e.target.value)} aria-label={COPY.tagMoveTargetLabel} className="field" autoFocus>
          <option value="" disabled>
            {COPY.tagMovePlaceholder}
          </option>
          <option value="__root__">{COPY.tagMoveRoot}</option>
          {options.map((n) => (
            <option key={n.key} value={n.key}>
              {n.icon ? `${n.icon} ` : '# '}
              {n.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="text-[12px] text-[var(--danger)]" role="alert">
          {error}
        </p>
      )}
      {plan && (
        <p className="text-[13px] text-[var(--ink)]">
          {plan.changes.length === 0 ? COPY.tagMoveNoChange : tagMovePreview(plan.changes.length, plan.movedTagCount)}
        </p>
      )}
      {plan && plan.mergeIntoExisting && plan.changes.length > 0 && (
        <p className="text-[12px] text-[var(--ink-muted)]">{COPY.tagMoveMergeHint}</p>
      )}
      <DialogActions confirmLabel={COPY.tagMoveConfirm} canConfirm={canConfirm} onCancel={onCancel} />
    </form>
  );
}

function countDescendants(node: TagNode): number {
  let total = 0;
  for (const child of node.children) total += 1 + countDescendants(child);
  return total;
}

function DeleteBody({
  node,
  notes,
  onCancel,
  onSubmit,
}: {
  node: TagNode;
  notes: LocalNote[];
  onCancel: () => void;
  onSubmit: (plan: TagDeletePlan) => void;
}) {
  const [includeChildren, setIncludeChildren] = useState(false);
  const plan = useMemo(() => planTagDelete(notes, node.key, includeChildren), [notes, node.key, includeChildren]);
  const descendants = countDescendants(node);
  const canConfirm = plan.changes.length > 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canConfirm) onSubmit(plan);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5">
      {plan.changes.length > 0 ? (
        <p className="text-[13.5px] leading-relaxed text-[var(--ink)]">{tagDeleteHint(node.name, plan.changes.length)}</p>
      ) : (
        <p className="text-[13px] text-[var(--ink-muted)]">{COPY.tagDeleteNoChange}</p>
      )}
      {descendants > 0 && (
        <label className="check-row">
          <input
            type="checkbox"
            checked={includeChildren}
            onChange={(e) => setIncludeChildren(e.target.checked)}
          />
          <span>{tagDeleteIncludeChildren(descendants)}</span>
        </label>
      )}
      {plan.emptied > 0 && (
        <p className="text-[12px] text-[var(--danger)]" role="alert">
          {tagDeleteEmptyWarning(plan.emptied)}
        </p>
      )}
      <DialogActions confirmLabel={COPY.tagDeleteConfirm} canConfirm={canConfirm} danger onCancel={onCancel} />
    </form>
  );
}

/** 标签操作对话框：编辑名称/图标、移动到…、删除标签；同一时刻只显示一个 */
export function TagDialog({ request, nodes, notes, onClose, onEditSubmit, onMoveSubmit, onDeleteSubmit }: Props) {
  if (!request) return null;
  const node = findTagNode(nodes, request.key);
  if (!node) return null;
  const title =
    request.kind === 'edit' ? COPY.tagEditTitle : request.kind === 'move' ? COPY.tagMoveTitle : COPY.tagDeleteTitle;
  return (
    <DialogShell key={`${request.kind}:${request.key}`} title={title} onClose={onClose}>
      {request.kind === 'edit' && <EditBody node={node} notes={notes} onCancel={onClose} onSubmit={onEditSubmit} />}
      {request.kind === 'move' && (
        <MoveBody node={node} nodes={nodes} notes={notes} onCancel={onClose} onSubmit={onMoveSubmit} />
      )}
      {request.kind === 'delete' && <DeleteBody node={node} notes={notes} onCancel={onClose} onSubmit={onDeleteSubmit} />}
    </DialogShell>
  );
}
