/** 粘贴转换的列表渲染（M67-03）：无序/有序缩进、任务列表 checkbox。 */
import type { HtmlElement, HtmlNode } from './html.ts';
import { collapseWs, escapeText, isElement, renderInline, type PasteCtx } from './paste-inline.ts';

export function extractTask(nodes: HtmlNode[]): { checked: boolean | null; nodes: HtmlNode[] } {
  let checked: boolean | null = null;
  const visit = (list: HtmlNode[]): HtmlNode[] =>
    list.flatMap((node) => {
      if (checked !== null || !isElement(node)) return [node];
      if (node.tag === 'input' && (node.attrs.type ?? '').toLowerCase() === 'checkbox') {
        checked = 'checked' in node.attrs;
        return [];
      }
      if (node.tag === 'p' || node.tag === 'span' || node.tag === 'div' || node.tag === 'label') {
        const kids = visit(node.children);
        return kids.length > 0 ? [{ ...node, children: kids }] : [];
      }
      return [node];
    });
  const cleaned = visit(nodes);
  return { checked, nodes: cleaned };
}

export function renderList(el: HtmlElement, ctx: PasteCtx, depth: number): string {
  const ordered = el.tag === 'ol';
  const startAttr = Number.parseInt(el.attrs.start ?? '', 10);
  let index = Number.isFinite(startAttr) && startAttr > 0 ? startAttr : 1;
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  for (const child of el.children) {
    if (child.type === 'text') {
      const t = escapeText(collapseWs(child.text).trim());
      if (t.length > 0) lines.push(`${indent}${t}`);
      continue;
    }
    if (child.tag === 'ul' || child.tag === 'ol') {
      const nested = renderList(child, ctx, depth + 1);
      if (nested.trim().length > 0) lines.push(nested.replace(/\s+$/, ''));
      continue;
    }
    if (child.tag !== 'li') continue;
    const task = extractTask(child.children);
    const inlineParts: string[] = [];
    const nestedLists: string[] = [];
    for (const c of task.nodes) {
      if (isElement(c) && (c.tag === 'ul' || c.tag === 'ol')) {
        nestedLists.push(renderList(c, ctx, depth + 1));
      } else if (isElement(c) && (c.tag === 'p' || c.tag === 'div')) {
        const t = renderInline(c.children, ctx).trim();
        if (t.length > 0) inlineParts.push(t);
      } else {
        const t = renderInline([c], ctx).trim();
        if (t.length > 0) inlineParts.push(t);
      }
    }
    const content = inlineParts.join('\n').trim();
    let marker: string;
    if (task.checked !== null) marker = `- [${task.checked ? 'x' : ' '}] `;
    else marker = ordered ? `${index}. ` : '- ';
    if (ordered) index += 1;
    const contentLines = content.split('\n');
    lines.push(`${indent}${marker}${contentLines[0] ?? ''}`);
    for (const extra of contentLines.slice(1)) lines.push(`${indent}  ${extra}`);
    for (const nested of nestedLists) if (nested.trim().length > 0) lines.push(nested.replace(/\s+$/, ''));
  }
  return lines.join('\n');
}

