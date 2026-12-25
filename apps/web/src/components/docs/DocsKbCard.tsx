/** 知识库总览卡片（M91-01）：标题头 + 描述/最近一篇线索 + 发丝线底栏（文档数与相对时间）；操作只走「…」菜单。 */
import type { LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsKbHash } from '../../app/router.ts';
import { docFreshness, type DocFreshness, type KbOverviewSummary } from '../../domain/docs/kbView.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { IconEdit, IconPin, IconTrash } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';

interface Props {
  kb: LocalKb;
  summary: KbOverviewSummary;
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

export function kbFreshnessLabel(f: DocFreshness): string {
  switch (f.unit) {
    case 'now':
      return DOCS_COPY.docsTimeJustNow;
    case 'minute':
      return DOCS_COPY.docsTimeMinutesAgo(f.count);
    case 'hour':
      return DOCS_COPY.docsTimeHoursAgo(f.count);
    case 'day':
      return DOCS_COPY.docsTimeDaysAgo(f.count);
    case 'date':
      return f.label;
  }
}

export function DocsKbCard({
  kb,
  summary,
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
}: Props) {
  const items: DocsMenuItem[] = [
    { key: 'pin', label: kb.pinned ? DOCS_COPY.docsUnpin : DOCS_COPY.docsPin, icon: <IconPin size={15} />, onSelect: onTogglePin },
    { key: 'edit', label: DOCS_COPY.docsEditInfo, icon: <IconEdit size={15} />, onSelect: onEdit },
    { key: 'up', label: DOCS_COPY.docsMoveUp, disabled: !canMoveUp, onSelect: () => onMove(-1) },
    { key: 'down', label: DOCS_COPY.docsMoveDown, disabled: !canMoveDown, onSelect: () => onMove(1) },
    { key: 'delete', label: DOCS_COPY.docsDelete, icon: <IconTrash size={15} />, danger: true, onSelect: onAskDelete },
  ];
  const latestTitle = summary.docCount > 0 ? summary.latestTitle?.trim() || DOCS_COPY.docsUnnamed : null;
  const updatedLabel = summary.updatedAt === null ? null : kbFreshnessLabel(docFreshness(summary.updatedAt, Date.now()));
  const metaLabel =
    summary.updatedAt === null ? DOCS_COPY.docsKbDocCount(summary.docCount) : DOCS_COPY.docsKbUpdatedAt(formatDocTime(summary.updatedAt));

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
        href={docsKbHash(kb.id)}
        className="docs-kb-card-link"
        onClick={(e) => {
          e.preventDefault();
          onOpen();
        }}
      >
        <span className="docs-kb-card-head">
          <span className={`docs-kb-card-icon${kb.icon ? ' has-preset' : ''}`} aria-hidden="true">
            {kb.icon ? <PresetIcon icon={kb.icon} size={34} /> : (kb.title.slice(0, 1) || '·')}
          </span>
          <span className="docs-kb-card-name">{kb.title}</span>
          {kb.pinned ? <span className="docs-kb-badge">{DOCS_COPY.docsPinnedBadge}</span> : null}
        </span>
        <span className="docs-kb-card-summary">
          {kb.description.length > 0 ? <span className="docs-kb-card-desc">{kb.description}</span> : null}
          {latestTitle !== null ? (
            <span className="docs-kb-card-latest" title={latestTitle}>
              <span className="docs-kb-card-latest-label">{DOCS_COPY.docsLatestLabel}</span>
              <span className="docs-kb-card-latest-title">{latestTitle}</span>
            </span>
          ) : null}
          {summary.docCount === 0 ? <span className="docs-kb-card-empty-hint">{DOCS_COPY.docsKbFirstDocHint}</span> : null}
        </span>
        <span className="docs-kb-card-meta" title={summary.updatedAt === null ? undefined : metaLabel}>
          <span className="docs-kb-card-count">{DOCS_COPY.docsKbDocCount(summary.docCount)}</span>
          {updatedLabel !== null ? <span className="docs-kb-card-time">{updatedLabel}</span> : null}
        </span>
      </a>
      <DocsMenu items={items} label={DOCS_COPY.docsMenuLabel(kb.title)} menuLabel={DOCS_COPY.docsMore} />
      {confirming ? (
        <div
          className="docs-inline-confirm"
          role="alertdialog"
          aria-label={DOCS_COPY.docsKbDeleteConfirm(summary.docCount)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onCancelDelete();
            }
          }}
        >
          <p>{DOCS_COPY.docsKbDeleteConfirm(summary.docCount)}</p>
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
