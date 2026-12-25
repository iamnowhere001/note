/** 文档顶栏（M68-01 拆出 / M79-01 语雀两行重排）：第一行 知识库图标 › 名称（+ 祖先路径）；第二行 文档图标 + 标题 + 置顶 / 历史 / 编辑 / 更多。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import type { DocIcon } from '@note/core';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { IconChevron, IconEdit, IconHistory, IconPin } from '../Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocIconPicker } from './DocIconPicker.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';

interface Props {
  kb: LocalKb;
  doc: LocalDoc;
  ancestors: readonly LocalDoc[];
  displayTitle: string;
  unnamed: boolean;
  historyOpen: boolean;
  /** 编辑态由 DocEditor 自带标题输入与工具条，这里只保留第一行面包屑 */
  editing: boolean;
  moveItems: DocsMenuItem[];
  onNavigate: (hash: string) => void;
  onTogglePin: () => void;
  onOpenHistory: () => void;
  onEdit: () => void;
  onSetIcon: (icon: DocIcon | null) => void;
}

export function DocToolbar({
  kb,
  doc,
  ancestors,
  displayTitle,
  unnamed,
  historyOpen,
  editing,
  moveItems,
  onNavigate,
  onTogglePin,
  onOpenHistory,
  onEdit,
  onSetIcon,
}: Props) {
  const crumbs = ancestors.length > 2 ? [ancestors[0]!, ancestors[ancestors.length - 1]!] : ancestors;
  return (
    <div className="docs-toolbar">
      <nav className="docs-toolbar-crumb" aria-label={DOCS_COPY.docsBreadcrumbLabel}>
        <a
          className="docs-crumb-kb"
          href={docsKbHash(kb.id)}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(docsKbHash(kb.id));
          }}
        >
          <PresetIcon icon={kb.icon ?? '📘'} size={22} />
          <IconChevron size={11} className="docs-crumb-chevron" />
          <span className="docs-crumb-kb-name">{kb.title}</span>
        </a>
        {crumbs.map((c, i) => (
          <span key={c.id} className="docs-crumb-seg">
            <IconChevron size={11} className="docs-crumb-chevron" />
            {ancestors.length > 2 && i === 1 ? (
              <span className="docs-crumb-more" title={ancestors.map((a) => a.title).join(' / ')} aria-hidden="true">
                …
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
      </nav>
      {!editing ? (
        <div className="docs-title-row">
          <DocIconPicker icon={doc.icon} onChange={onSetIcon} />
          <h1 className={unnamed ? 'docs-title is-unnamed' : 'docs-title'}>{displayTitle}</h1>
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
      ) : null}
    </div>
  );
}
