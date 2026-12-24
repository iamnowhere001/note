/** 文档顶栏（M68-01 拆出 / 优化方案 P0-5）：面包屑 + 置顶 / 历史版本 / 编辑 / 更多菜单。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { IconEdit, IconHistory, IconPin } from '../Icon.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';

interface Props {
  kb: LocalKb;
  doc: LocalDoc;
  ancestors: readonly LocalDoc[];
  displayTitle: string;
  historyOpen: boolean;
  moveItems: DocsMenuItem[];
  onNavigate: (hash: string) => void;
  onTogglePin: () => void;
  onOpenHistory: () => void;
  onEdit: () => void;
}

export function DocToolbar({
  kb,
  doc,
  ancestors,
  displayTitle,
  historyOpen,
  moveItems,
  onNavigate,
  onTogglePin,
  onOpenHistory,
  onEdit,
}: Props) {
  const crumbs = ancestors.length > 2 ? [ancestors[0]!, ancestors[ancestors.length - 1]!] : ancestors;
  return (
    <div className="docs-toolbar">
      <nav className="docs-toolbar-crumb" aria-label={DOCS_COPY.docsBreadcrumbLabel}>
        <a
          href={docsKbHash(kb.id)}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(docsKbHash(kb.id));
          }}
        >
          {kb.title}
        </a>
        {crumbs.map((c, i) => (
          <span key={c.id} className="docs-crumb-seg">
            <span className="docs-crumb-sep" aria-hidden="true">
              /
            </span>
            {ancestors.length > 2 && i === 0 ? (
              <span className="docs-crumb-ellipsis" title={ancestors.map((a) => a.title).join(' / ')}>
                …/
              </span>
            ) : null}
            <a
              href={docsDocHash(kb.id, c.id)}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(docsDocHash(kb.id, c.id));
              }}
            >
              {c.title.trim().length > 0 ? c.title : DOCS_COPY.docsUnnamed}
            </a>
          </span>
        ))}
        <span className="docs-crumb-sep" aria-hidden="true">
          /
        </span>
        <span className="docs-crumb-current" aria-current="page">
          {displayTitle}
        </span>
      </nav>
      <div className="docs-toolbar-actions">
        <button
          type="button"
          className={`docs-icon-btn${doc.pinned ? ' is-active' : ''}`}
          aria-label={doc.pinned ? DOCS_COPY.docsUnpinDoc : DOCS_COPY.docsPinDoc}
          aria-pressed={doc.pinned}
          title={doc.pinned ? DOCS_COPY.docsUnpinDoc : DOCS_COPY.docsPinDoc}
          onClick={onTogglePin}
        >
          <IconPin size={16} />
        </button>
        <button
          type="button"
          className={`docs-icon-btn${historyOpen ? ' is-active' : ''}`}
          aria-label={DOCS_COPY.docsHistoryTitle}
          aria-haspopup="dialog"
          aria-expanded={historyOpen}
          title={DOCS_COPY.docsHistoryTitle}
          onClick={onOpenHistory}
        >
          <IconHistory size={16} />
        </button>
        <button
          type="button"
          className="docs-edit-btn"
          aria-label={DOCS_COPY.docsEdit}
          title={DOCS_COPY.docsEdit}
          onClick={onEdit}
        >
          <IconEdit size={14} />
          <span>{DOCS_COPY.docsEdit}</span>
        </button>
        <DocsMenu items={moveItems} label={DOCS_COPY.docsMoreMenu} menuLabel={DOCS_COPY.docsMoreMenu} />
      </div>
    </div>
  );
}