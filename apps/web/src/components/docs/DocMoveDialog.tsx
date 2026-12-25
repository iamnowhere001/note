/** 「移动到…」对话框（M68-01 / 设计 §5.4）：选目标知识库 + 父文档（根目录/树内），不合法落点禁用并说明。 */
import { useId, useMemo, useState, type FormEvent } from 'react';
import { DOC_LIMITS } from '@note/core';
import type { DocsStore, LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { visibleKbs } from '../../domain/docs/kbView.ts';
import { ancestorsOf, normalizeDocTree, subtreeHeight } from '../../domain/docs/tree.ts';
import { precheckMove } from '../../domain/docs/treeActions.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import { DialogShell } from '../ui/DialogShell.tsx';

interface Props {
  store: DocsStore;
  doc: LocalDoc;
  kbs: readonly LocalKb[];
  docs: readonly LocalDoc[];
  actions: DocsActions;
  onClose: () => void;
}

const REJECT_COPY: Record<string, string> = {
  missing: DOCS_COPY.docsMoveRejectMissing,
  'target-missing': DOCS_COPY.docsMoveRejectMissing,
  'cross-kb': DOCS_COPY.docsMoveRejectMissing,
  self: DOCS_COPY.docsMoveRejectSelf,
  descendant: DOCS_COPY.docsMoveRejectDescendant,
  depth: DOCS_COPY.docsMoveRejectDepth,
};

export function DocMoveDialog({ store, doc, kbs, docs, actions, onClose }: Props) {
  const kbSelectId = useId();
  const parentSelectId = useId();
  const errorId = useId();
  const visible = useMemo(() => visibleKbs(kbs), [kbs]);
  const [kbId, setKbId] = useState(doc.kbId);
  const [parentId, setParentId] = useState<string | null>(doc.parentId);
  const [error, setError] = useState<string | null>(null);

  const preferredKb = kbId !== doc.kbId;

  const parentOptions = useMemo(() => {
    const tree = normalizeDocTree(docs, kbId);
    const blocked = new Set<string>([doc.id]);
    if (kbId === doc.kbId) {
      for (const a of ancestorsOf(docs, doc.id)) blocked.add(a.id);
      descendantsOf(docs, doc.id, blocked);
    }
    // 逐项调用 precheckMove 会对每个候选重复克隆全库文档并重建索引（O(N²)）：
    // 候选已限定为同库未删且排除自身/祖先/后代，剩余唯一拒绝条件是深度上限，改用一次索引判定
    const depthOf = depthLookup(docs);
    const height = subtreeHeight(docs, doc.id);
    return tree.flat
      .filter((n) => !blocked.has(n.doc.id))
      .map((n) => {
        const title = n.doc.title.trim().length > 0 ? n.doc.title : DOCS_COPY.docsUnnamed;
        return {
          id: n.doc.id,
          label: `${'　'.repeat(Math.min(n.depth - 1, 7))}${title}`,
          disabled: depthOf(n.doc.id) + height > DOC_LIMITS.treeDepth,
        };
      });
  }, [docs, doc.id, kbId]);

  // 当目标知识库变化后，旧的父级可能不合法：不合法就回落到根目录
  const parentReason = precheckMove(store, doc.id, kbId, parentId);
  const samePlace = kbId === doc.kbId && parentId === doc.parentId;
  const canMove = parentReason === null && !samePlace;

  const rootReason = preferredKb ? null : precheckMove(store, doc.id, kbId, null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canMove) return;
    const out = actions.moveDocTo(doc.id, kbId, parentId);
    if (!out.ok) {
      setError(REJECT_COPY[out.reason] ?? DOCS_COPY.docsMoveRejectMissing);
      return;
    }
    onClose();
  };

  return (
    <DialogShell title={DOCS_COPY.docsMoveTitle} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor={kbSelectId} className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
          {DOCS_COPY.docsMoveKbLabel}
          <select
            id={kbSelectId}
            className="field"
            value={kbId}
            onChange={(e) => {
              setKbId(e.target.value);
              setParentId(null);
              setError(null);
            }}
          >
            {visible.map((k) => (
              <option key={k.id} value={k.id}>
                {k.icon ? `${k.icon} ` : ''}
                {k.title}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={parentSelectId} className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
          {DOCS_COPY.docsMoveParentLabel}
          <select
            id={parentSelectId}
            className="field"
            value={parentId ?? ''}
            onChange={(e) => {
              setParentId(e.target.value === '' ? null : e.target.value);
              setError(null);
            }}
          >
            <option value="" disabled={rootReason !== null}>
              {DOCS_COPY.docsMoveRootOption}
            </option>
            {parentOptions.map((o) => (
              <option key={o.id} value={o.id} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {parentReason !== null && parentReason !== 'missing' ? (
          <p className="text-[12px] text-[var(--danger)]" role="alert">
            {REJECT_COPY[parentReason] ?? DOCS_COPY.docsMoveRejectMissing}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} className="text-[12px] text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="dialog-actions">
          <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
            {DOCS_COPY.docsCancel}
          </button>
          <button type="submit" className="btn btn-sm btn-primary" disabled={!canMove}>
            {DOCS_COPY.docsMoveConfirm}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

/** 与 tree.depthOf 同口径（沿 parentId 链计数、循环保护），建一次 byId 索引供所有候选复用 */
function depthLookup(docs: readonly LocalDoc[]): (docId: string) => number {
  const byId = new Map(docs.map((d) => [d.id, d]));
  const cache = new Map<string, number>();
  return (docId) => {
    const hit = cache.get(docId);
    if (hit !== undefined) return hit;
    let depth = 0;
    let cur = byId.get(docId);
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      depth += 1;
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    cache.set(docId, depth);
    return depth;
  };
}

function descendantsOf(docs: readonly LocalDoc[], rootId: string, out: Set<string>): void {
  for (const d of docs) {
    if (d.parentId === rootId && !out.has(d.id)) {
      out.add(d.id);
      descendantsOf(docs, d.id, out);
    }
  }
}
