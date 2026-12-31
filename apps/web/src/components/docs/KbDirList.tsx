/** 知识库目录行组件（P0-2）：首页可折叠分组目录与 /toc 平铺目录共用；标题 …… 点线 …… 更新时间。 */
import type { CSSProperties } from 'react';
import type { LocalDoc } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsDocHash } from '../../app/router.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { IconChevron, IconPin } from '../icons/Icon.tsx';

export interface KbDirRow {
  doc: LocalDoc;
  indent: number;
  hasChildren: boolean;
}

interface Props {
  kbId: string;
  rows: readonly KbDirRow[];
  /** 仅首页传：提供折叠集合与切换回调；不传即平铺全展开（/toc） */
  collapsed?: ReadonlySet<string>;
  onToggle?: (docId: string) => void;
  onNavigate: (hash: string) => void;
}

export function KbDirList({ kbId, rows, collapsed, onToggle, onNavigate }: Props) {
  const collapsible = onToggle !== undefined;
  return (
    <ol className="docs-kb-toc-list docs-kb-dir-list">
      {rows.map(({ doc, indent, hasChildren }) => {
        const title = doc.title.trim().length > 0 ? doc.title : DOCS_COPY.docsUnnamed;
        const open = !(collapsed?.has(doc.id) ?? false);
        const href = docsDocHash(kbId, doc.id);
        return (
          <li
            key={doc.id}
            className="docs-kb-toc-row"
            data-depth={Math.min(indent, 3)}
            style={{ '--kb-indent': `${indent * 20}px` } as CSSProperties}
          >
            {collapsible && hasChildren ? (
              <button
                type="button"
                className="docs-kb-dir-caret"
                aria-label={open ? DOCS_COPY.docsKbDirCollapse(title) : DOCS_COPY.docsKbDirExpand(title)}
                aria-expanded={open}
                onClick={() => onToggle?.(doc.id)}
              >
                <IconChevron size={12} className={open ? 'is-open' : undefined} />
              </button>
            ) : collapsible ? (
              <span className="docs-kb-dir-caret is-spacer" aria-hidden="true" />
            ) : null}
            <a
              href={href}
              className="docs-kb-toc-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(href);
              }}
            >
              <span className="docs-kb-toc-name">
                {doc.pinned ? <span className="docs-kb-toc-pin" aria-hidden="true"><IconPin size={12} /></span> : null}
                {title}
              </span>
              <span className="docs-kb-toc-dots" aria-hidden="true" />
              <span className="docs-kb-toc-time">{formatDocTime(doc.updatedAt)}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}