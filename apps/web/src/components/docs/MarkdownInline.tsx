/** 文档行内节点 → React（M67-01）：文本与属性全部走 React 节点，不生成 HTML 字符串。 */
import type { CSSProperties, ReactNode } from 'react';
import { classifyLink } from '../../domain/docs/markdown.ts';
import { markColorOf } from './remarkInlineMarks.ts';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import type { RenderCtx } from './context.ts';
import { DocImage } from './DocImage.tsx';
import type { MdNode } from './parse.ts';

interface InlineProps {
  node: MdNode;
  ctx: RenderCtx;
}

function LinkChildren({ node, ctx }: { node: MdNode; ctx: RenderCtx }): ReactNode {
  return <Inlines nodes={node.children ?? []} ctx={ctx} />;
}

function DocLink({ href, title, children, ctx }: { href: string; title?: string | null; children: ReactNode; ctx: RenderCtx }) {
  const info = classifyLink(href);
  if (info.kind === 'external') {
    return (
      <a className="docs-link" href={href} title={title ?? info.domain ?? undefined} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  if (info.kind === 'mailto') {
    return (
      <a className="docs-link" href={href} title={title && title.length > 0 ? title : undefined}>
        {children}
      </a>
    );
  }
  if (info.kind === 'note') {
    const missing = ctx.noteRefState?.(info.href) === 'missing';
    if (missing) {
      return (
        <span className="docs-note-ref is-missing" title={DOCS_COPY.noteRefDeleted}>
          {children}
          <span className="docs-note-ref-hint">{`（${DOCS_COPY.noteRefDeleted}）`}</span>
        </span>
      );
    }
    return (
      <a
        className="docs-note-ref"
        href={`#/note/${encodeURIComponent(info.href)}`}
        onClick={(e) => {
          if (!ctx.onOpenNote) return;
          e.preventDefault();
          ctx.onOpenNote(info.href);
        }}
      >
        {children}
      </a>
    );
  }
  if (info.kind === 'doc') {
    const resolved = ctx.resolveDocHref?.(info.href, info.slug) ?? null;
    if (resolved) {
      return (
        <a className="docs-doc-link" href={resolved} title={title ?? undefined}>
          {children}
        </a>
      );
    }
    return (
      <span className="docs-doc-link is-broken" title={DOCS_COPY.docLinkBroken}>
        {children}
      </span>
    );
  }
  // attachment: 链接与非法 scheme / 相对路径：只显示文本，不生成可点链接
  return <span className="docs-link-invalid">{children}</span>;
}

export function Inlines({ nodes, ctx }: { nodes: MdNode[]; ctx: RenderCtx }): ReactNode {
  return (
    <>
      {nodes.map((node, i) => (
        <Inline key={i} node={node} ctx={ctx} />
      ))}
    </>
  );
}

function Inline({ node, ctx }: InlineProps): ReactNode {
  switch (node.type) {
    case 'text':
      return node.value ?? '';
    case 'strong':
      return (
        <strong>
          <LinkChildren node={node} ctx={ctx} />
        </strong>
      );
    case 'emphasis':
      return (
        <em>
          <LinkChildren node={node} ctx={ctx} />
        </em>
      );
    case 'delete':
      return (
        <del>
          <LinkChildren node={node} ctx={ctx} />
        </del>
      );
    case 'inlineCode':
      return <code className="docs-inline-code">{node.value ?? ''}</code>;
    case 'break':
      return <br />;
    case 'inlineMath':
      return <code className="docs-math-inline">{node.value ?? ''}</code>;
    case 'underline':
      return (
        <u className="docs-underline">
          <LinkChildren node={node} ctx={ctx} />
        </u>
      );
    case 'textColor': {
      const color = markColorOf(node);
      return (
        <span
          className="docs-text-color"
          style={color ? ({ '--docs-inline-color': color } as CSSProperties) : undefined}
        >
          <LinkChildren node={node} ctx={ctx} />
        </span>
      );
    }
    case 'textBg': {
      const color = markColorOf(node);
      return (
        <span
          className="docs-text-bg"
          style={color ? ({ '--docs-inline-bg': color } as CSSProperties) : undefined}
        >
          <LinkChildren node={node} ctx={ctx} />
        </span>
      );
    }
    case 'html': {
      // 编辑器为空行写出的 <br /> 视为换行；其余原始 HTML 不执行、不解析，按纯文本显示
      const raw = node.value ?? '';
      if (/^<br\s*\/?\s*>$/i.test(raw.trim())) return <br />;
      return <span className="docs-raw-html">{raw}</span>;
    }
    case 'link':
      return (
        <DocLink href={node.url ?? ''} title={node.title ?? null} ctx={ctx}>
          <LinkChildren node={node} ctx={ctx} />
        </DocLink>
      );
    case 'linkReference': {
      const def = node.identifier ? ctx.definitions.get(node.identifier.toLowerCase()) : undefined;
      if (!def) return <LinkChildren node={node} ctx={ctx} />;
      return (
        <DocLink href={def.url} title={def.title} ctx={ctx}>
          <LinkChildren node={node} ctx={ctx} />
        </DocLink>
      );
    }
    case 'image': {
      const url = (node.url ?? '').trim();
      if (url.toLowerCase().startsWith('note:')) {
        const label = node.alt && node.alt.trim().length > 0 ? node.alt : url.slice('note:'.length);
        return (
          <DocLink href={url} ctx={ctx}>
            {label}
          </DocLink>
        );
      }
      return <DocImage src={url} alt={node.alt ?? ''} title={node.title ?? null} />;
    }
    case 'imageReference': {
      const def = node.identifier ? ctx.definitions.get(node.identifier.toLowerCase()) : undefined;
      if (!def) return node.alt ?? '';
      return <DocImage src={def.url} alt={node.alt ?? ''} title={def.title} />;
    }
    case 'footnoteReference': {
      const n = node.identifier ? (ctx.footnotes.get(node.identifier) ?? 0) : 0;
      return (
        <sup className="docs-fn-ref" aria-label={DOCS_COPY.footnoteRefLabel(n)}>
          [{n}]
        </sup>
      );
    }
    default:
      if (node.children && node.children.length > 0) return <LinkChildren node={node} ctx={ctx} />;
      return node.value ?? '';
  }
}