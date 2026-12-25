/** 知识库总览（M68-01 / 设计 §3.1 + 优化方案 P0-1）：常用紧凑入口条（可折叠）+ 全部知识库卡片；网格/列表切换、拖拽排序、菜单与内联删除确认。 */
import { useEffect, useMemo, useState } from 'react';
import type { LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { continueReadingTarget, kbStats, overviewGroups } from '../../domain/docs/kbView.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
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
import { IconArrowRight, IconEdit, IconPin, IconTrash } from '../Icon.tsx';
import { IconPlus } from '../IconDocs.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocsKbDialog, type KbInfoInput } from './DocsKbDialog.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { KbPinnedItem } from './DocsPinnedStrip.tsx';

interface Props {
  store: WebNoteStore;
  snap: DocsSnapshot;
  actions: DocsActions;
  onNavigate: (hash: string) => void;
}

interface CardProps {
  kb: LocalKb;
  docCount: number;
  updatedAt: number | null;
  viewMode: 'grid' | 'list';
  canMoveUp: boolean;
  canMoveDown: boolean;
  confirming: boolean;
  dragging: boolean;
  dropTarget: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onTogglePin: () => void;
  onMove: (delta: -1 | 1) => void;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
}

function KbCard({
  kb,
  docCount,
  updatedAt,
  viewMode,
  canMoveUp,
  canMoveDown,
  confirming,
  dragging,
  dropTarget,
  onOpen,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  onTogglePin,
  onMove,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onDrop,
}: CardProps) {
  const href = docsKbHash(kb.id);
  const items: DocsMenuItem[] = [
    {
      key: 'pin',
      label: kb.pinned ? DOCS_COPY.docsUnpin : DOCS_COPY.docsPin,
      icon: <IconPin size={15} />,
      onSelect: onTogglePin,
    },
    { key: 'edit', label: DOCS_COPY.docsEditInfo, icon: <IconEdit size={15} />, onSelect: onEdit },
    { key: 'up', label: DOCS_COPY.docsMoveUp, disabled: !canMoveUp, onSelect: () => onMove(-1) },
    { key: 'down', label: DOCS_COPY.docsMoveDown, disabled: !canMoveDown, onSelect: () => onMove(1) },
    { key: 'delete', label: DOCS_COPY.docsDelete, icon: <IconTrash size={15} />, danger: true, onSelect: onAskDelete },
  ];
  return (
    <article
      className={`docs-kb-card is-${viewMode}${dragging ? ' is-dragging' : ''}${dropTarget ? ' is-drop-target' : ''}`}
      draggable={!confirming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', kb.id);
        onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDragEnter={onDragEnter}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
    >
      <a
        href={href}
        className="docs-kb-card-link"
        onClick={(e) => {
          e.preventDefault();
          onOpen();
        }}
      >
        <span className={`docs-kb-card-icon${kb.icon ? ' has-preset' : ''}`} aria-hidden="true">
          {kb.icon ? <PresetIcon icon={kb.icon} size={36} /> : (kb.title.slice(0, 1) || '·')}
        </span>
        <span className="docs-kb-card-body">
          <span className="docs-kb-card-name">
            {kb.title}
            {kb.pinned ? <span className="docs-kb-badge">{DOCS_COPY.docsPinnedBadge}</span> : null}
          </span>
          {kb.description.length > 0 ? <span className="docs-kb-card-desc">{kb.description}</span> : null}
          <span className="docs-kb-card-meta">
            <span>{DOCS_COPY.docsKbDocCount(docCount)}</span>
            <span className="docs-meta-sep" aria-hidden="true">
              ·
            </span>
            <span>{updatedAt === null ? DOCS_COPY.docsKbNoUpdate : DOCS_COPY.docsKbUpdatedAt(formatDocTime(updatedAt))}</span>
          </span>
        </span>
      </a>
      <DocsMenu items={items} label={DOCS_COPY.docsMenuLabel(kb.title)} menuLabel={DOCS_COPY.docsMore} />
      {confirming ? (
        <div className="docs-inline-confirm" role="alertdialog" aria-label={DOCS_COPY.docsKbDeleteConfirm(docCount)}>
          <p>{DOCS_COPY.docsKbDeleteConfirm(docCount)}</p>
          <div className="docs-inline-confirm-actions">
            <button type="button" className="btn btn-line btn-sm" autoFocus onClick={onCancelDelete}>
              {DOCS_COPY.docsCancel}
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={onConfirmDelete}>
              {DOCS_COPY.docsConfirmDelete}
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function DocsOverview({ store, snap, actions, onNavigate }: Props) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => (readDocsViewMode(store) === 'list' ? 'list' : 'grid'));
  const [pinnedCollapsed, setPinnedCollapsed] = useState(() => readDocsPinnedCollapsed(store));
  const [dialog, setDialog] = useState<null | { mode: 'create' } | { mode: 'edit'; kb: LocalKb }>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const groups = useMemo(() => overviewGroups(snap.kbs), [snap.kbs]);
  const statsByKb = useMemo(
    () => new Map(groups.all.map((k) => [k.id, kbStats(snap.docs, k.id)])),
    [groups.all, snap.docs],
  );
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

  const renderCard = (kb: LocalKb) => {
    const stats = statsByKb.get(kb.id);
    return (
      <KbCard
        key={`all-${kb.id}`}
        kb={kb}
        docCount={stats?.docCount ?? 0}
        updatedAt={stats?.updatedAt ?? null}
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
  };

  const pinnedOpen = !pinnedCollapsed;
  const continueHref = continueTarget ? docsDocHash(continueTarget.kb.id, continueTarget.doc.id) : '';

  return (
    <div className="docs-overview">
      <header className="docs-overview-head">
        <div>
          <h1 className="docs-overview-title">{DOCS_COPY.docsOverviewTitle}</h1>
          <p className="docs-overview-sub">{DOCS_COPY.docsOverviewSub}</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog({ mode: 'create' })}>
          <IconPlus size={14} />
          {DOCS_COPY.docsNewKb}
        </button>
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
          <span className="docs-continue-label">{DOCS_COPY.docsKbContinueReadingLabel}</span>
          <span className="docs-continue-title">{continueTarget.doc.title.trim() || DOCS_COPY.docsUnnamed}</span>
          <span className="docs-continue-sep" aria-hidden="true">
            ·
          </span>
          <span className="docs-continue-kb">{continueTarget.kb.title}</span>
          <IconArrowRight size={13} className="docs-continue-arrow" />
        </a>
      ) : null}

      {empty ? (
        <div className="docs-empty">
          <div className="docs-empty-title">{DOCS_COPY.docsKbEmptyTitle}</div>
          <p>{DOCS_COPY.docsKbEmptyBody}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDialog({ mode: 'create' })}>
            {DOCS_COPY.docsNewKb}
          </button>
        </div>
      ) : (
        <>
          {groups.pinned.length > 0 ? (
            <section className="docs-section" aria-label={DOCS_COPY.docsPinnedGroup}>
              <div className="docs-section-head">
                <h2 className="docs-section-title">{DOCS_COPY.docsPinnedGroup}</h2>
                <button
                  type="button"
                  className="docs-section-toggle"
                  aria-expanded={pinnedOpen}
                  aria-controls="docs-pinned-strip"
                  onClick={togglePinned}
                >
                  {DOCS_COPY.docsKbPinnedToggle(pinnedCollapsed)}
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
              <h2 className="docs-section-title">{DOCS_COPY.docsAllGroup}</h2>
              <div className="docs-view-toggle" role="group" aria-label={DOCS_COPY.docsViewToggleLabel}>
                <button
                  type="button"
                  className={`docs-view-btn${viewMode === 'grid' ? ' is-active' : ''}`}
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => switchMode('grid')}
                >
                  {DOCS_COPY.docsViewGrid}
                </button>
                <button
                  type="button"
                  className={`docs-view-btn${viewMode === 'list' ? ' is-active' : ''}`}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => switchMode('list')}
                >
                  {DOCS_COPY.docsViewList}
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