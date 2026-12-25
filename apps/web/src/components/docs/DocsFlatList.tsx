/** 左栏「全部文档」平铺列表：当前知识库全部未删除文档按最近更新倒序排列，点击进入文档；支持库内搜索过滤。 */
import { memo, useMemo } from 'react';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { IconPin } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';

interface Props {
  kbId: string;
  docs: readonly LocalDoc[];
  currentDocId: string | null;
  query: string;
  onNavigate: (hash: string) => void;
}

function DocsFlatListInner({ kbId, docs, currentDocId, query, onNavigate }: Props) {
  const alive = useMemo(() => docs.filter((d) => d.kbId === kbId && d.deletedAt === null), [docs, kbId]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alive
      .filter((d) => q.length === 0 || (d.title || DOCS_COPY.docsUnnamed).toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
  }, [alive, query]);

  if (alive.length === 0) {
    return (
      <div className="docs-tree-empty">
        <p className="docs-tree-empty-title">{DOCS_COPY.docsTreeEmpty}</p>
        <p>{DOCS_COPY.docsTreeEmptyHint}</p>
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="docs-tree-empty" role="status">
        <p className="docs-tree-empty-title">{DOCS_COPY.docsKbSearchEmpty}</p>
      </div>
    );
  }

  return (
    <div className="docs-flat-list" role="list" aria-label={DOCS_COPY.docsAllDocs}>
      {rows.map((doc) => {
        const title = doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed;
        const current = doc.id === currentDocId;
        const href = docsDocHash(kbId, doc.id);
        return (
          <a
            key={doc.id}
            href={href}
            role="listitem"
            className={`docs-flat-row${current ? ' is-current' : ''}`}
            data-doc-row={doc.id}
            aria-current={current ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(href);
            }}
          >
            {doc.icon ? (
              <span className="docs-tree-icon" aria-hidden="true">
                <PresetIcon icon={doc.icon} size={16} />
                <span className="sr-only">{doc.icon}</span>
              </span>
            ) : null}
            {doc.pinned ? <IconPin size={12} className="docs-tree-pin" /> : null}
            <span className={`docs-flat-title${doc.title.trim().length === 0 ? ' is-unnamed' : ''}`} title={title}>
              {title}
            </span>
          </a>
        );
      })}
    </div>
  );
}

export const DocsFlatList = memo(DocsFlatListInner);