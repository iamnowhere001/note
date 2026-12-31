/** 回收站「知识库与文档」分组（M68-01 / 设计 §9）：显示所属知识库、删除时间与到期倒计时；行内二次确认后恢复/彻底删除。 */
import { useEffect, useMemo, useRef } from 'react';
import { COPY, trashDaysLeftText } from '../../design/copy.ts';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { restoreDoc, restoreKb } from '../../domain/docs/localActions.ts';
import { purgeDoc, purgeKb } from '../../domain/docs/purgeActions.ts';
import { trashStatus } from '../../domain/notes/trash.ts';
import { useDocsSnapshot } from '../../hooks/useDocsStore.ts';
import { useInlineConfirm } from '../../hooks/useInlineConfirm.ts';
import type { WebNoteStore } from '../../store/web-store.ts';
import { IconBook, IconList } from '../icons/Icon.tsx';

interface Props {
  store: WebNoteStore;
  version: number;
  now: number;
  onRefresh?: () => void;
}

interface RowModel {
  key: string;
  kind: 'doc' | 'kb';
  id: string;
  title: string;
  meta: string;
  deletedAt: number;
}

export function TrashDocs({ store, version, now, onRefresh }: Props) {
  const snap = useDocsSnapshot(store, version);
  const { confirmId: confirm, request, cancel, close, bindTrigger } = useInlineConfirm();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirm !== null) cancelRef.current?.focus({ preventScroll: true });
  }, [confirm]);

  const rows = useMemo<RowModel[]>(() => {
    const kbById = new Map(snap.kbs.map((k) => [k.id, k]));
    const trashedKbs = snap.kbs.filter((k) => k.deletedAt !== null);
    const trashedKbIds = new Set(trashedKbs.map((k) => k.id));
    const out: RowModel[] = [];
    for (const kb of trashedKbs) {
      const count = snap.docs.filter((d) => d.kbId === kb.id).length;
      out.push({
        key: `kb:${kb.id}`,
        kind: 'kb',
        id: kb.id,
        title: kb.title,
        meta: DOCS_COPY.trashDocsKbCount(count),
        deletedAt: kb.deletedAt ?? 0,
      });
    }
    for (const doc of snap.docs) {
      if (doc.deletedAt === null || trashedKbIds.has(doc.kbId)) continue;
      const kb = kbById.get(doc.kbId);
      out.push({
        key: `doc:${doc.id}`,
        kind: 'doc',
        id: doc.id,
        title: doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed,
        meta: kb ? kb.title : DOCS_COPY.docsKbMissingTitle,
        deletedAt: doc.deletedAt,
      });
    }
    return out.sort((a, b) => b.deletedAt - a.deletedAt);
  }, [snap]);

  if (rows.length === 0) return null;

  const restore = (row: RowModel) => {
    if (row.kind === 'kb') restoreKb(store, row.id);
    else restoreDoc(store, row.id);
    onRefresh?.();
  };
  const purge = (row: RowModel) => {
    if (row.kind === 'kb') purgeKb(store, row.id);
    else purgeDoc(store, row.id);
    onRefresh?.();
  };

  return (
    <section className="trash-docs" aria-label={DOCS_COPY.trashDocsSection}>
      <div className="settings-group-head">
        <h2 className="settings-group-label">{DOCS_COPY.trashDocsSection}</h2>
      </div>
      <ul className="trash-docs-list">
        {rows.map((row) => {
          const status = trashStatus(row.deletedAt, now);
          const confirming = confirm === row.key;
          return (
            <li key={row.key} className="trash-docs-row">
              <span className={`trash-docs-kind is-${row.kind}`} aria-hidden="true">
                {row.kind === 'kb' ? <IconBook size={15} /> : <IconList size={15} />}
              </span>
              <div className="trash-docs-main">
                <span className="trash-docs-title">{row.title}</span>
                <span className="trash-docs-meta">
                  <span>{row.meta}</span>
                  <span className="docs-meta-sep" aria-hidden="true">
                    ·
                  </span>
                  <time dateTime={new Date(row.deletedAt).toISOString()}>{DOCS_COPY.trashDocsDeletedAt(formatDocTime(row.deletedAt))}</time>
                  {status ? (
                    <span className={`trash-expiry${!status.expired && status.daysLeft <= 1 ? ' is-soon' : ''}`}>
                      {status.expired ? COPY.trashExpired : trashDaysLeftText(status.daysLeft)}
                    </span>
                  ) : null}
                </span>
              </div>
              {!confirming ? (
                <div className="trash-docs-actions">
                  <button type="button" className="btn btn-line btn-sm" onClick={() => restore(row)}>
                    {row.kind === 'kb' ? DOCS_COPY.trashDocsRestoreKb : COPY.restore}
                  </button>
                  <button
                    ref={bindTrigger(row.key)}
                    type="button"
                    className="btn btn-line btn-sm docs-danger-text"
                    onClick={() => request(row.key)}
                  >
                    {row.kind === 'kb' ? DOCS_COPY.trashDocsDeleteForeverKb : COPY.deleteForever}
                  </button>
                </div>
              ) : (
                <div
                  className="trash-docs-confirm"
                  role="alert"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      cancel(row.key);
                    }
                  }}
                >
                  <span>
                    {row.kind === 'kb' ? DOCS_COPY.trashDocsConfirmKb(row.title) : COPY.confirmDeleteForever}
                  </span>
                  <span className="trash-docs-confirm-actions">
                    <button
                      ref={cancelRef}
                      type="button"
                      className="btn btn-line btn-sm"
                      onClick={() => cancel(row.key)}
                    >
                      {COPY.trashClearCancel}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => {
                        close();
                        purge(row);
                      }}
                    >
                      {COPY.confirmDeleteYes}
                    </button>
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}