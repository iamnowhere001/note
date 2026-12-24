/** 知识库首页（M68-01 / 优化方案 P0-2、P0-3）：知识库头（置顶/编辑/更多/统计 ⓘ）+ 最近编辑 ≤3 + 可折叠整库目录 + 空态。 */
import { memo, useMemo, useState } from 'react';
import type { DocsStore, LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { dirRows, kbStats, recentDocs } from '../../domain/docs/kbView.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { readDocsHomeCollapsed, writeDocsHomeCollapsed } from '../../domain/docs/prefs.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import { IconEdit, IconInfo, IconPin, IconTrash } from '../Icon.tsx';
import { DocsKbDialog, type KbInfoInput } from './DocsKbDialog.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { KbDirList } from './KbDirList.tsx';

interface Props {
  store: DocsStore;
  kb: LocalKb;
  docs: readonly LocalDoc[];
  actions: DocsActions;
  onNavigate: (hash: string) => void;
}

function KbHomeInner({ store, kb, docs, actions, onNavigate }: Props) {
  const [dialog, setDialog] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(readDocsHomeCollapsed(store, kb.id)));
  const stats = useMemo(() => kbStats(docs, kb.id), [docs, kb.id]);
  const recent = useMemo(() => recentDocs(docs, kb.id, 3), [docs, kb.id]);
  const rows = useMemo(() => dirRows(docs, kb.id, collapsed), [docs, kb.id, collapsed]);
  const empty = stats.docCount === 0;

  const submit = (input: KbInfoInput) => {
    actions.saveKbInfo(kb.id, input);
    setDialog(false);
  };

  const toggleGroup = (docId: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      writeDocsHomeCollapsed(store, kb.id, [...next]);
      return next;
    });
  };

  const kbMenu: DocsMenuItem[] = [
    { key: 'delete', label: DOCS_COPY.docsDelete, icon: <IconTrash size={15} />, danger: true, onSelect: () => setConfirmOpen(true) },
  ];

  return (
    <div className="docs-kb-home">
      <header className="docs-kb-home-head">
        <span className="docs-kb-home-icon" aria-hidden="true">
          {kb.icon ?? '📘'}
        </span>
        <div className="docs-kb-home-title-wrap">
          <h1 className="docs-kb-home-title">{kb.title}</h1>
          <span
            className="docs-kb-stats-wrap"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setInfoOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && infoOpen) {
                e.preventDefault();
                setInfoOpen(false);
              }
            }}
          >
            <p className="docs-kb-home-stats">{DOCS_COPY.docsKbHomeStats(stats.docCount, stats.wordCount)}</p>
            <button
              type="button"
              className="docs-kb-info-btn"
              aria-label={DOCS_COPY.docsKbWordsInfoLabel}
              aria-expanded={infoOpen}
              aria-describedby={infoOpen ? 'docs-kb-words-info' : undefined}
              onClick={() => setInfoOpen((v) => !v)}
            >
              <IconInfo size={13} />
            </button>
            {infoOpen ? (
              <span role="tooltip" id="docs-kb-words-info" className="docs-kb-info-pop">
                {DOCS_COPY.docsKbWordsInfo}
              </span>
            ) : null}
          </span>
          {kb.description.length > 0 ? <p className="docs-kb-home-desc">{kb.description}</p> : null}
        </div>
        <div className="docs-kb-home-actions">
          <button
            type="button"
            className={`docs-icon-btn${kb.pinned ? ' is-active' : ''}`}
            aria-label={kb.pinned ? DOCS_COPY.docsUnpin : DOCS_COPY.docsPin}
            aria-pressed={kb.pinned}
            title={kb.pinned ? DOCS_COPY.docsUnpin : DOCS_COPY.docsPin}
            onClick={() => actions.pinKb(kb.id, !kb.pinned)}
          >
            <IconPin size={16} />
          </button>
          <button
            type="button"
            className="docs-icon-btn"
            aria-label={DOCS_COPY.docsKbEdit}
            title={DOCS_COPY.docsKbEdit}
            onClick={() => setDialog(true)}
          >
            <IconEdit size={16} />
          </button>
          <DocsMenu items={kbMenu} label={DOCS_COPY.docsKbActions} menuLabel={DOCS_COPY.docsKbActions} />
        </div>
      </header>

      {confirmOpen ? (
        <div className="docs-kb-delete-confirm" role="alertdialog" aria-label={DOCS_COPY.docsKbDeleteConfirm(stats.docCount)}>
          <p>{DOCS_COPY.docsKbDeleteConfirm(stats.docCount)}</p>
          <div className="docs-inline-confirm-actions">
            <button type="button" className="btn btn-line btn-sm" autoFocus onClick={() => setConfirmOpen(false)}>
              {DOCS_COPY.docsCancel}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                setConfirmOpen(false);
                actions.deleteKb(kb);
                onNavigate('#/docs');
              }}
            >
              {DOCS_COPY.docsConfirmDelete}
            </button>
          </div>
        </div>
      ) : null}

      {empty ? (
        <div className="docs-empty">
          <div className="docs-empty-title">{DOCS_COPY.docsKbHomeEmpty}</div>
          <p>{DOCS_COPY.docsKbHomeEmptyHint}</p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              const doc = actions.createDocIn(kb.id, null);
              onNavigate(docsDocHash(kb.id, doc.id));
            }}
          >
            {DOCS_COPY.docsNewDoc}
          </button>
        </div>
      ) : (
        <div className="docs-kb-sheet">
          {recent.length > 0 ? (
            <section className="docs-kb-recent" aria-label={DOCS_COPY.docsKbRecentGroup}>
              <h2 className="docs-section-title">{DOCS_COPY.docsKbRecentGroup}</h2>
              <ul className="docs-kb-recent-list">
                {recent.map((doc) => {
                  const title = doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed;
                  const href = docsDocHash(kb.id, doc.id);
                  return (
                    <li key={doc.id}>
                      <a
                        href={href}
                        className="docs-kb-recent-item"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(href);
                        }}
                      >
                        <span className="docs-kb-recent-title">{title}</span>
                        <span className="docs-kb-toc-dots" aria-hidden="true" />
                        <span className="docs-kb-recent-meta">{formatDocTime(doc.updatedAt)}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          <section className="docs-kb-dir" aria-label={DOCS_COPY.docsKbNavToc}>
            <KbDirList kbId={kb.id} rows={rows} collapsed={collapsed} onToggle={toggleGroup} onNavigate={onNavigate} />
          </section>
        </div>
      )}

      {dialog ? (
        <DocsKbDialog
          mode="edit"
          initial={{ title: kb.title, description: kb.description, icon: kb.icon }}
          onClose={() => setDialog(false)}
          onSubmit={submit}
        />
      ) : null}
    </div>
  );
}

export const KbHome = memo(KbHomeInner);
