/** 斜杠菜单纯逻辑（M88-01）：按标签与关键词过滤、按视口尺寸夹取/翻转浮层位置。 */

export interface SlashItemLike {
  kind: string;
  label: string;
  keywords?: readonly string[];
}

/** 空查询返回全部；否则按「标签前缀 → 标签包含 → 别名前缀 → 别名包含」排序，无匹配淘汰 */
export function filterSlashItems<T extends SlashItemLike>(items: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return [...items];
  const scored: { item: T; order: number; score: number }[] = [];
  items.forEach((item, order) => {
    const label = item.label.toLowerCase();
    const keywords = (item.keywords ?? []).map((k) => k.toLowerCase());
    let score = -1;
    if (label.startsWith(q)) score = 0;
    else if (label.includes(q)) score = 1;
    else if (keywords.some((k) => k.startsWith(q))) score = 2;
    else if (keywords.some((k) => k.includes(q))) score = 3;
    if (score >= 0) scored.push({ item, order, score });
  });
  scored.sort((a, b) => a.score - b.score || a.order - b.order);
  return scored.map((s) => s.item);
}

export interface SlashAnchor {
  x: number;
  /** 光标行顶（向上翻转时作为菜单底边） */
  top: number;
  /** 光标行底（默认向下展开） */
  bottom: number;
}

export interface SlashSize {
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

/** 默认向下展开；下方放不下时翻到光标上方；最后把 x / y 夹在视口内 */
export function placeSlashMenu(
  anchor: SlashAnchor,
  size: SlashSize,
  viewport: ViewportSize,
  margin = 8,
): { x: number; y: number } {
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const x = Math.min(Math.max(margin, anchor.x), maxX);
  let y = anchor.bottom;
  if (y + size.height > viewport.height - margin) y = anchor.top - size.height;
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  y = Math.min(Math.max(margin, y), maxY);
  return { x, y };
}