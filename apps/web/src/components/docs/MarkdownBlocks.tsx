/** 文档块级节点 → React（M67-01）：提示块、任务列表、表格滚动容器、代码块、原始 HTML 纯文本降级。 */
import { createElement, type CSSProperties, type ReactNode } from 'react';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { CodeBlock } from './CodeBlock.tsx';
import type { RenderCtx } from './context.ts';
import { Inlines } from './MarkdownInline.tsx';
import type { MdNode } from './parse.ts';

const CALLOUT_LABELS: Record<string, string> = {
  note: DOCS_COPY.calloutNote,
  tip: DOCS_COPY.calloutTip,
  important: DOCS_COPY.calloutImportant,
  warning: DOCS_COPY.calloutWarning,
  caution: DOCS_COPY.calloutCaution,
};

const MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\n?/i;

/** 识别 GitHub 风格提示块首行 `[!NOTE]`；不是提示块返回 null（按普通引用渲染） */
export function extractCallout(children: MdNode[]): { kind: string; rest: MdNode[] } | null {
  const first = children[0];
  if (!first || first.type !== 'paragraph') return null;
  const firstInline = first.children?.[0];
  if (!firstInline || firstInline.type !== 'text' || !firstInline.value) return null;
  const m = MARKER.exec(firstInline.value);
  if (!m) return null;
  const kind = (m[1] ?? 'NOTE').toLowerCase();
  const remaining = firstInline.value.slice(m[0].length);
  const restInline = [{ ...firstInline, value: remaining }, ...(first.children ?? []).slice(1)].filter(
    (n) => n.type !== 'text' || (n.value ?? '').length > 0,
  );
  const restFirst: MdNode = { ...first, children: restInline };
  const rest = [...(restInline.length > 0 ? [restFirst] : []), ...children.slice(1)];
  return { kind, rest };
}

/** 识别独占段落的卡片嵌入 `![标题](note:<id>)`；周围空白文本忽略，其他内容存在则不算嵌入 */
export function extractNoteEmbed(node: MdNode): { id: string; label: string } | null {
  const meaningful = (node.children ?? []).filter((c) => c.type !== 'text' || (c.value ?? '').trim().length > 0);
  if (meaningful.length !== 1) return null;
  const only = meaningful[0];
  if (only?.type !== 'image' || typeof only.url !== 'string') return null;
  const url = only.url.trim();
  if (!url.toLowerCase().startsWith('note:')) return null;
  const id = url.slice('note:'.length).trim();
  if (id.length === 0) return null;
  return { id, label: only.alt ?? '' };
}

function Heading({ node, ctx }: { node: MdNode; ctx: RenderCtx }) {
  const depth = Math.max(1, Math.min(6, node.depth ?? 1));
  const tag = `h${Math.min(6, depth + 1)}`;
  const id = ctx.headingIds.get(node);
  return createElement(
    tag,
    { id, className: 'docs-heading', 'data-depth': depth, tabIndex: -1 },
    <Inlines nodes={node.children ?? []} ctx={ctx} />,
  );
}

function ListItem({ node, ctx }: { node: MdNode; ctx: RenderCtx }) {
  if (typeof node.checked === 'boolean') {
    const children = node.children ?? [];
    const first = children[0];
    const firstIsParagraph = first?.type === 'paragraph';
    return (
      <li className="docs-task-item">
        <input
          type="checkbox"
          checked={node.checked}
          disabled
          readOnly
          aria-label={node.checked ? DOCS_COPY.taskChecked : DOCS_COPY.taskUnchecked}
        />
        <div className="docs-task-body">
          {firstIsParagraph ? <Inlines nodes={first.children ?? []} ctx={ctx} /> : null}
          <Blocks nodes={firstIsParagraph ? children.slice(1) : children} ctx={ctx} />
        </div>
      </li>
    );
  }
  return (
    <li>
      <Blocks nodes={node.children ?? []} ctx={ctx} />
    </li>
  );
}

function Table({ node, ctx }: { node: MdNode; ctx: RenderCtx }) {
  const rows = node.children ?? [];
  const header = rows[0];
  const align = node.align ?? [];
  const cellStyle = (i: number): CSSProperties => {
    const a = align[i];
    return a === 'left' || a === 'right' || a === 'center' ? { textAlign: a } : {};
  };
  return (
    <div className="docs-table-wrap" role="region" aria-label={DOCS_COPY.tableRegion} tabIndex={0}>
      <table className="docs-table">
        {header && (
          <thead>
            <tr>
              {(header.children ?? []).map((cell, i) => (
                <th key={i} scope="col" style={cellStyle(i)}>
                  <Inlines nodes={cell.children ?? []} ctx={ctx} />
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.slice(1).map((row, r) => (
            <tr key={r}>
              {(row.children ?? []).map((cell, i) => (
                <td key={i} style={cellStyle(i)}>
                  <Inlines nodes={cell.children ?? []} ctx={ctx} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FootnoteDefinition({ node, ctx }: { node: MdNode; ctx: RenderCtx }) {
  const identifier = node.identifier ?? '';
  const n = ctx.footnotes.get(identifier) ?? 0;
  return (
    <section className="docs-footnote" aria-label={DOCS_COPY.footnoteRefLabel(n)}>
      <span className="docs-fn-num">[{n}]</span>
      <div className="docs-fn-body">
        <Blocks nodes={node.children ?? []} ctx={ctx} />
      </div>
    </section>
  );
}

export function Block({ node, ctx }: { node: MdNode; ctx: RenderCtx }): ReactNode {
  switch (node.type) {
    case 'paragraph': {
      const embed = extractNoteEmbed(node);
      if (embed && ctx.renderNoteEmbed) {
        const rendered = ctx.renderNoteEmbed(embed.id, embed.label);
        if (rendered !== undefined && rendered !== null) return rendered;
      }
      return (
        <p>
          <Inlines nodes={node.children ?? []} ctx={ctx} />
        </p>
      );
    }
    case 'heading':
      return <Heading node={node} ctx={ctx} />;
    case 'blockquote': {
      const callout = extractCallout(node.children ?? []);
      if (callout) {
        const label = CALLOUT_LABELS[callout.kind] ?? CALLOUT_LABELS.note;
        return (
          <aside className={`docs-callout docs-callout-${callout.kind}`} aria-label={label} data-callout={callout.kind}>
            <div className="docs-callout-label">{label}</div>
            <Blocks nodes={callout.rest} ctx={ctx} />
          </aside>
        );
      }
      return (
        <blockquote>
          <Blocks nodes={node.children ?? []} ctx={ctx} />
        </blockquote>
      );
    }
    case 'list': {
      const items = (node.children ?? []).map((item, i) => <ListItem key={i} node={item} ctx={ctx} />);
      if (node.ordered) {
        const start = typeof node.start === 'number' && node.start !== 1 ? node.start : undefined;
        return <ol start={start}>{items}</ol>;
      }
      return <ul>{items}</ul>;
    }
    case 'code':
      return <CodeBlock lang={node.lang ?? null} code={node.value ?? ''} />;
    case 'table':
      return <Table node={node} ctx={ctx} />;
    case 'thematicBreak':
      return <hr />;
    case 'html': {
      // 编辑器写出的独立 <br /> 视为空行；其余手写 HTML 不执行不解析，按纯文本显示（保留标签原文）
      const raw = node.value ?? '';
      if (/^<br\s*\/?\s*>$/i.test(raw.trim())) return <br />;
      return <p className="docs-raw-html">{raw}</p>;
    }
    case 'math':
      return (
        <pre className="docs-math-block" aria-label="TeX">
          <code>{node.value ?? ''}</code>
        </pre>
      );
    case 'footnoteDefinition':
      return <FootnoteDefinition node={node} ctx={ctx} />;
    case 'definition':
      return null;
    default:
      if (node.children && node.children.length > 0) return <Blocks nodes={node.children} ctx={ctx} />;
      return node.value ? <p className="docs-raw-html">{node.value}</p> : null;
  }
}

export function Blocks({ nodes, ctx }: { nodes: MdNode[]; ctx: RenderCtx }): ReactNode {
  return (
    <>
      {nodes.map((node, i) => (
        <Block key={i} node={node} ctx={ctx} />
      ))}
    </>
  );
}