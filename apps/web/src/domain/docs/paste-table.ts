/** 粘贴转换的表格渲染（M67-03）：简单表格转 Markdown，复杂表格降级纯文本并计数提示。 */
import { textContent, type HtmlElement } from './html.ts';
import { collapseWs, escapeText, isElement, renderInline, type PasteCtx } from './paste-inline.ts';

export function collectRows(table: HtmlElement): HtmlElement[] {
  const rows: HtmlElement[] = [];
  for (const child of table.children) {
    if (!isElement(child)) continue;
    if (child.tag === 'tr') rows.push(child);
    else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') {
      for (const row of child.children) if (isElement(row) && row.tag === 'tr') rows.push(row);
    }
  }
  return rows;
}

function hasNestedTable(el: HtmlElement): boolean {
  return el.children.some((c) => isElement(c) && (c.tag === 'table' || hasNestedTable(c)));
}

function alignOf(cell: HtmlElement): 'left' | 'right' | 'center' | null {
  const direct = (cell.attrs.align ?? '').toLowerCase();
  if (direct === 'left' || direct === 'right' || direct === 'center') return direct;
  const m = /text-align\s*:\s*(left|right|center)/i.exec(cell.attrs.style ?? '');
  const value = m?.[1]?.toLowerCase();
  return value === 'left' || value === 'right' || value === 'center' ? value : null;
}

function degradeTable(rows: HtmlElement[], ctx: PasteCtx): string[] {
  ctx.degradedTables += 1;
  return rows
    .map((row) => {
      const cells = row.children.filter((c): c is HtmlElement => isElement(c) && (c.tag === 'td' || c.tag === 'th'));
      const text = cells.map((cell) => collapseWs(textContent(cell)).trim()).filter((t) => t.length > 0);
      return escapeText(text.join(' | '));
    })
    .filter((line) => line.length > 0);
}

export function renderTable(table: HtmlElement, ctx: PasteCtx): string[] {
  const rows = collectRows(table);
  if (rows.length === 0) return [];
  if (hasNestedTable(table)) return degradeTable(rows, ctx);
  const grid: string[][] = [];
  const align: Array<'left' | 'right' | 'center' | null> = [];
  let hasHeader = false;
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row) continue;
    const cells = row.children.filter((c): c is HtmlElement => isElement(c) && (c.tag === 'td' || c.tag === 'th'));
    if (cells.length === 0) return degradeTable(rows, ctx);
    const texts: string[] = [];
    for (let c = 0; c < cells.length; c += 1) {
      const cell = cells[c];
      if (!cell) continue;
      const span = cell.attrs.colspan ?? cell.attrs.rowspan;
      if (span !== undefined && span !== '1') return degradeTable(rows, ctx);
      if (cell.tag === 'th') hasHeader = true;
      const text = renderInline(cell.children, ctx).replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim();
      texts.push(text);
      if (r === 0) align.push(alignOf(cell));
    }
    grid.push(texts);
  }
  const width = grid[0]?.length ?? 0;
  if (width === 0) return degradeTable(rows, ctx);
  const padRow = (row: string[]): string[] => [...row.slice(0, width), ...Array.from({ length: Math.max(0, width - row.length) }, () => '')];
  const tableRows = grid.map(padRow);
  const headerCells = hasHeader ? tableRows[0] ?? [] : Array.from({ length: width }, () => '');
  const bodyRows = hasHeader ? tableRows.slice(1) : tableRows;
  const sep = align.map((a) => (a === 'right' ? '---:' : a === 'center' ? ':---:' : '---'));
  const lines = [
    `| ${headerCells.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...bodyRows.map((row) => `| ${row.join(' | ')} |`),
  ];
  return [lines.join('\n')];
}

