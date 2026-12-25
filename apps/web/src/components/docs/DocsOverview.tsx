/** 知识库总览（M68-01 / M75-01 / M91-01）：衬线刊头 + 书签式续读 + 常用紧凑区 + 自适应知识库网格 / 单纸页列表。 */
import { useEffect, useMemo, useState } from 'react';
import type { LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { continueReadingTarget, kbOverviewSummaries, overviewGroups, type KbOverviewSummary } from '../../domain/docs/kbView.ts';
import {
  readDocsLastRead,
  readDocsPinnedCollapsed,
  readDocsViewMode,
  writeDocsPinnedCollapsed,
  writeDocsViewMode,
} from '../../domain/docs/prefs.ts';
import type { DocsSnapshot } from '../../hooks/useDocsStore.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import type { WebNoteStore } from '../../store/web-store.ts';
import { IconArrowRight, IconBook, IconChevron } from '../icons/Icon.tsx';
import { IconGridView, IconListView, IconPlus } from '../icons/IconDocs.tsx';
import { DocsKbDialog, type KbInfoInput } from './DocsKbDialog.tsx';
import { DocsKbCard } from './DocsKbCard.tsx';
import { KbPinnedItem } from './DocsPinnedStrip.tsx';

interface Props {
  store: WebNoteStore;
  snap: DocsSnapshot;
  actions: DocsActions;
  onNavigate: (hash: string) => void;
}

const EMPTY_SUMMARY: KbOverviewSummary = { docCount: 0, updatedAt: null, latestDocId: null, latestTitle: null };

export function DocsOverview({ store, snap, actions, onNavigate }: Props) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => (readDocsViewMode(store) === 'list' ? 'list' : 'grid'));
  const [pinnedCollapsed, setPinnedCollapsed] = useState(() => readDocsPinnedCollapsed(store));
  const [dialog, setDialog] = useState<null | { mode: 'create' } | { mode: 'edit'; kb: LocalKb }>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const groups = useMemo(() => overviewGroups(snap.kbs), [snap.kbs]);
  const summaries = useMemo(() => kbOverviewSummaries(snap.docs), [snap.docs]);
  const allIds = useMemo(() => groups.all.map((k) => k.id), [groups.all]);
  const empty = groups.all.length === 0;
  const continueTarget = useMemo(
    () => continueReadingTarget(readDocsLastRead(store), snap.kbs, snap.docs),
    [store, snap.kbs, snap.docs],
  );

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  const switchMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    writeDocsViewMode(store, mode === 'list' ? 'list' : 'tree');
  };

  const togglePinned = () => {
    setPinnedCollapsed((prev) => {
      const next = !prev;
      writeDocsPinnedCollapsed(store, next);
      return next;
    });
  };

  const submitDialog = (input: KbInfoInput) => {
    if (dialog?.mode === 'edit') {
      actions.saveKbInfo(dialog.kb.id, input);
      setDialog(null);
      return;
    }
    const created = actions.createKbWithInfo(input);
    setDialog(null);
    onNavigate(docsKbHash(created.id));
  };

  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const next = allIds.filter((id) => id !== dragId);
    const at = next.indexOf(targetId);
    if (at < 0) return;
    next.splice(at, 0, dragId);
    actions.reorderKbs(next);
  };

  const renderCard = (kb: LocalKb) => (
    <DocsKbCard
      key={`all-${kb.id}`}
      kb={kb}
      summary={summaries.get(kb.id) ?? EMPTY_SUMMARY}
      viewMode={viewMode}
      canMoveUp={allIds.indexOf(kb.id) > 0}
      canMoveDown={allIds.indexOf(kb.id) < allIds.length - 1}
      confirming={confirmId === kb.id}
      dragging={dragId === kb.id}
      dropTarget={overId === kb.id && dragId !== null && dragId !== kb.id}
      onOpen={() => onNavigate(docsKbHash(kb.id))}
      onEdit={() => setDialog({ mode: 'edit', kb })}
      onAskDelete={() => setConfirmId(kb.id)}
      onCancelDelete={() => setConfirmId(null)}
      onConfirmDelete={() => {
        setConfirmId(null);
        actions.deleteKb(kb);
      }}
      onTogglePin={() => actions.pinKb(kb.id, !kb.pinned)}
      onMove={(delta) => actions.moveKb(kb.id, delta)}
      onDragStart={() => setDragId(kb.id)}
      onDragEnter={() => setOverId(kb.id)}
      onDragEnd={() => {
        setDragId(null);
        setOverId(null);
      }}
      onDrop={() => {
        dropOn(kb.id);
        setDragId(null);
        setOverId(null);
      }}
    />
  );

  const pinnedOpen = !pinnedCollapsed;
  const continueHref = continueTarget ? docsDocHash(continueTarget.kb.id, continueTarget.doc.id) : '';

  return (
    <div className="docs-overview">
      <header className="docs-overview-head">
        <h1 className="docs-overview-title">{DOCS_COPY.docsOverviewTitle}</h1>
        {!empty ? (
          <button type="button" className="btn btn-primary docs-overview-create" onClick={() => setDialog({ mode: 'create' })}>
            <IconPlus size={14} />
            {DOCS_COPY.docsNewKb}
          </button>
        ) : null}
      </header>

      {continueTarget ? (
        <a
          className="docs-continue"
          href={continueHref}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(continueHref);
          }}
        >
          <span className="docs-continue-icon" aria-hidden="true">
            <IconBook size={17} />
          </span>
          <span className="docs-continue-body">
            <span className="docs-continue-label">{DOCS_COPY.docsKbContinueReadingLabel}</span>
            <span className="docs-continue-title">{continueTarget.doc.title.trim() || DOCS_COPY.docsUnnamed}</span>
          </span>
          <span className="docs-continue-side">
            <span className="docs-continue-kb">{continueTarget.kb.title}</span>
            <IconArrowRight size={14} className="docs-continue-arrow" />
          </span>
        </a>
      ) : null}

      {empty ? (
        <div className="docs-empty">
          <span className="docs-empty-mark" aria-hidden="true">
            <IconBook size={22} />
          </span>
          <div className="docs-empty-title">{DOCS_COPY.docsKbEmptyTitle}</div>
          <p>{DOCS_COPY.docsKbEmptyBody}</p>
          <button type="button" className="btn btn-primary" onClick={() => setDialog({ mode: 'create' })}>
            <IconPlus size={14} />
            {DOCS_COPY.docsNewKb}
          </button>
        </div>
      ) : (
        <>
          {groups.pinned.length > 0 ? (
            <section className="docs-section docs-section-pinned" aria-label={DOCS_COPY.docsPinnedGroup}>
              <div className="docs-section-head">
                <h2 className="docs-section-title">{DOCS_COPY.docsPinnedGroup}</h2>
                <button
                  type="button"
                  className="docs-section-toggle"
                  aria-expanded={pinnedOpen}
                  aria-controls="docs-pinned-strip"
                  onClick={togglePinned}
                >
                  <IconChevron size={12} className={`docs-section-chevron${pinnedOpen ? ' is-open' : ''}`} />
                  <span>{DOCS_COPY.docsKbPinnedToggle(pinnedCollapsed)}</span>
                </button>
              </div>
              <div id="docs-pinned-strip" className="docs-kb-strip" hidden={!pinnedOpen}>
                {pinnedOpen
                  ? groups.pinned.map((kb) => (
                      <KbPinnedItem
                        key={`pin-${kb.id}`}
                        kb={kb}
                        canMoveUp={allIds.indexOf(kb.id) > 0}
                        canMoveDown={allIds.indexOf(kb.id) < allIds.length - 1}
                        onOpen={() => onNavigate(docsKbHash(kb.id))}
                        onEdit={() => setDialog({ mode: 'edit', kb })}
                        onAskDelete={() => setConfirmId(kb.id)}
                        onTogglePin={() => actions.pinKb(kb.id, !kb.pinned)}
                        onMove={(delta) => actions.moveKb(kb.id, delta)}
                      />
                    ))
                  : null}
              </div>
            </section>
          ) : null}
          <section className="docs-section" aria-label={DOCS_COPY.docsAllGroup}>
            <div className="docs-section-head">
              <div className="docs-section-heading">
                <h2 className="docs-section-title">{DOCS_COPY.docsAllGroup}</h2>
                <span className="docs-section-count" aria-hidden="true">
                  {groups.all.length}
                </span>
              </div>
              <div className="docs-view-toggle" role="group" aria-label={DOCS_COPY.docsViewToggleLabel}>
                <button
                  type="button"
                  className={`docs-view-btn${viewMode === 'grid' ? ' is-active' : ''}`}
                  aria-label={DOCS_COPY.docsViewGrid}
                  title={DOCS_COPY.docsViewGrid}
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => switchMode('grid')}
                >
                  <IconGridView size={15} />
                </button>
                <button
                  type="button"
                  className={`docs-view-btn${viewMode === 'list' ? ' is-active' : ''}`}
                  aria-label={DOCS_COPY.docsViewList}
                  title={DOCS_COPY.docsViewList}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => switchMode('list')}
                >
                  <IconListView size={15} />
                </button>
              </div>
            </div>
            <div className={`docs-kb-grid is-${viewMode}`}>{groups.all.map((kb) => renderCard(kb))}</div>
          </section>
        </>
      )}

      {dialog ? (
        <DocsKbDialog
          mode={dialog.mode}
          initial={
            dialog.mode === 'edit'
              ? { title: dialog.kb.title, description: dialog.kb.description, icon: dialog.kb.icon }
              : undefined
          }
          onClose={() => setDialog(null)}
          onSubmit={submitDialog}
        />
      ) : null}
    </div>
  );
}
