/** 文档顶栏（M68-01 拆出 / M79-01 语雀两行重排 / M87-01 顶栏收口 / M88-02 编辑态操作）：左侧知识库与祖先路径面包屑，右侧阅读 / 编辑两套操作。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash, docsKbHash } from '../../app/router.ts';
import { IconChevron, IconEdit, IconHistory, IconPin } from '../Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';
import { IconFind, IconSource, IconWysiwyg } from './editor/EditorIcons.tsx';

interface Props {
  kb: LocalKb;
  doc: LocalDoc;
  ancestors: readonly LocalDoc[];
  historyOpen: boolean;
  /** 编辑态由 DocEditor 自带标题输入，这里承接完成编辑 / 模式切换 / 查找 / 更多 */
  editing: boolean;
  editorMode?: 'wysiwyg' | 'source';
  moveItems: DocsMenuItem[];
  onNavigate: (hash: string) => void;
  onTogglePin: () => void;
  onOpenHistory: () => void;
  onEdit: () => void;
  onFinishEdit?: () => void;
  onSetEditorMode?: (mode: 'wysiwyg' | 'source') => void;
  onEditorFind?: () => void;
}

export function DocToolbar({
  kb,
  doc,
  ancestors,
  historyOpen,
  editing,
  editorMode = 'wysiwyg',
  moveItems,
  onNavigate,
  onTogglePin,
  onOpenHistory,
  onEdit,
  onFinishEdit,
  onSetEditorMode,
  onEditorFind,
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
          <PresetIcon icon={kb.icon ?? '📘'} size={20} />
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
      {editing ? (
        <div className="docs-toolbar-actions docs-toolbar-actions-edit">
          <span className="docs-mode-toggle" role="group" aria-label={DOCS_COPY.docsEditorModeLabel}>
            <button
              type="button"
              className={`docs-icon-btn${editorMode === 'wysiwyg' ? ' is-active' : ''}`}
              aria-label={DOCS_COPY.docsWysiwygMode}
              aria-pressed={editorMode === 'wysiwyg'}
              title={DOCS_COPY.docsWysiwygMode}
              onClick={() => onSetEditorMode?.('wysiwyg')}
            >
              <IconWysiwyg />
            </button>
            <button
              type="button"
              className={`docs-icon-btn${editorMode === 'source' ? ' is-active' : ''}`}
              aria-label={DOCS_COPY.docsSourceMode}
              aria-pressed={editorMode === 'source'}
              title={DOCS_COPY.docsSourceMode}
              onClick={() => onSetEditorMode?.('source')}
            >
              <IconSource />
            </button>
          </span>
          <button
            type="button"
            className="docs-icon-btn"
            aria-label={DOCS_COPY.docsFindPlaceholder}
            title={DOCS_COPY.docsFindPlaceholder}
            onClick={onEditorFind}
          >
            <IconFind />
          </button>
          <button type="button" className="docs-edit-btn docs-finish-btn" aria-label={DOCS_COPY.docsFinishEdit} title={DOCS_COPY.docsFinishEdit} onClick={onFinishEdit}>
            {DOCS_COPY.docsFinishEdit}
          </button>
          <DocsMenu items={moveItems} label={DOCS_COPY.docsMoreMenu} menuLabel={DOCS_COPY.docsMoreMenu} />
        </div>
      ) : (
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
      )}
    </div>
  );
}
