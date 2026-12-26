/** 知识库首页（M68-01 / 优化方案 P0-2、P0-3）：知识库头（置顶/编辑/更多/统计 ⓘ）+ 可折叠整库目录 + 空态。 */
import { memo, useMemo, useState } from 'react';
import type { DocsStore, LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { dirRows, kbStats } from '../../domain/docs/kbView.ts';
import { readDocsHomeCollapsed, writeDocsHomeCollapsed } from '../../domain/docs/prefs.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import { IconDownload, IconEdit, IconInfo, IconPin, IconTrash } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocsKbDialog, type KbInfoInput } from './DocsKbDialog.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { KbDirList } from './KbDirList.tsx';
import { KbExportDialog } from './KbExportDialog.tsx';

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
  const [exportOpen, setExportOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(readDocsHomeCollapsed(store, kb.id)));
  const stats = useMemo(() => kbStats(docs, kb.id), [docs, kb.id]);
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
    {
      key: 'export',
      label: DOCS_COPY.docsExportKb,
      icon: <IconDownload size={15} />,
      disabled: empty,
      onSelect: () => setExportOpen(true),
    },
    { key: 'delete', label: DOCS_COPY.docsDelete, icon: <IconTrash size={15} />, danger: true, onSelect: () => setConfirmOpen(true) },
  ];

  return (
    <div className="docs-kb-home">
      <article className="docs-kb-sheet">
        <header className="docs-kb-home-head">
          <span className="docs-kb-home-icon" aria-hidden="true">
            <PresetIcon icon={kb.icon ?? '📘'} size={48} />
            <span className="sr-only">{kb.icon ?? '📘'}</span>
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
          <section className="docs-kb-dir" aria-label={DOCS_COPY.docsKbNavToc}>
            <KbDirList kbId={kb.id} rows={rows} collapsed={collapsed} onToggle={toggleGroup} onNavigate={onNavigate} />
          </section>
        )}
      </article>

      {exportOpen ? (
        <KbExportDialog
          kb={kb}
          docs={docs}
          onClose={() => setExportOpen(false)}
          onExport={(ids) => actions.exportKbDocs(kb.id, ids)}
        />
      ) : null}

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
