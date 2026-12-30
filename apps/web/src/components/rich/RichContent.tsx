import { Fragment, memo, type MouseEvent, type ReactNode } from 'react';
import { parseRich, type InlineNode } from '../../domain/rich/richText.ts';
import { COPY } from '../../design/copy.ts';
import { useDocDirectory, type DocDirectory } from './DocDirectory.tsx';

const URL_RE = /https?:\/\/[^\s<>"'）】]+/g;

/** 正文里的 http(s) 链接变为安全外链（仅 http/https） */
function linkify(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  URL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_RE.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const href = m[0];
    out.push(
      <a
        key={`${keyPrefix}-l${i}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 hover:decoration-[var(--accent)]"
      >
        {href}
      </a>,
    );
    last = m.index + href.length;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function openNote(id: string, e: MouseEvent) {
  e.stopPropagation();
  window.location.hash = `#/note/${encodeURIComponent(id)}`;
}

function openDoc(id: string, e: MouseEvent) {
  e.stopPropagation();
  window.location.hash = `#/doc/${encodeURIComponent(id)}`;
}

function renderInline(nodes: InlineNode[], prefix: string, docDir: DocDirectory | null): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${prefix}-${i}`;
    if (node.kind === 'text') return <Fragment key={key}>{linkify(node.text, key)}</Fragment>;
    if (node.kind === 'mention') {
      if (node.target === 'doc') {
        const label = node.label.length > 0 ? node.label : COPY.docMentionUntitled;
        if (docDir !== null && !docDir.has(node.id)) {
          return (
            <span key={key} className="rich-mention-missing" title={COPY.docMentionMissing}>
              {label}
            </span>
          );
        }
        return (
          <button
            key={key}
            type="button"
            className="rich-mention rich-mention--doc"
            data-doc-id={node.id}
            title={COPY.docMentionOpen}
            onClick={(e) => openDoc(node.id, e)}
          >
            {label}
          </button>
        );
      }
      return (
        <button
          key={key}
          type="button"
          className="rich-mention"
          data-mention-id={node.id}
          title={COPY.mentionOpen}
          onClick={(e) => openNote(node.id, e)}
        >
          @{node.label.length > 0 ? node.label : COPY.mentionUntitled}
        </button>
      );
    }
    const children = renderInline(node.children, key, docDir);
    if (node.mark === 'bold') return <strong key={key}>{children}</strong>;
    if (node.mark === 'underline') return <u key={key}>{children}</u>;
    return <s key={key}>{children}</s>;
  });
}

/** 笔记正文富文本渲染：加粗 / 下划线 / 删除线 / 无序与有序列表 / `---` 分割线 / @提及 / 安全链接 */
function RichContentInner({ content, className }: { content: string; className?: string }) {
  const docDir = useDocDirectory();
  const blocks = parseRich(content);
  if (blocks.length === 0) return null;
  return (
    <div className={className ? `rich-content ${className}` : 'rich-content'}>
      {blocks.map((block, bi) => {
        if (block.kind === 'flow') {
          return (
            <span key={bi} className="rich-flow">
              {block.lines.map((line, li) => (
                <Fragment key={li}>
                  {li > 0 && <br />}
                  {renderInline(line, `${bi}-${li}`, docDir)}
                </Fragment>
              ))}
            </span>
          );
        }
        if (block.kind === 'divider') return <hr key={bi} className="rich-divider" />;
        const items = block.items.map((item, ii) => <li key={ii}>{renderInline(item, `${bi}-${ii}`, docDir)}</li>);
        return block.ordered ? (
          <ol key={bi} className="rich-list" start={block.start}>
            {items}
          </ol>
        ) : (
          <ul key={bi} className="rich-list">
            {items}
          </ul>
        );
      })}
    </div>
  );
}

export const RichContent = memo(RichContentInner);
