/** 文档大纲与标题锚点纯函数（M67-02）。 */

export interface OutlineEntry {
  id: string;
  depth: number;
  text: string;
}

/** 按路由 slug 找目标标题 id；未知 slug 返回 null（打开文档顶部） */
export function pickHeadingTarget(toc: readonly OutlineEntry[], slug: string | null): string | null {
  if (!slug) return null;
  const hit = toc.find((entry) => entry.id === slug);
  return hit ? hit.id : null;
}

/** 按原始深度把扁平大纲整理成嵌套树：深度只决定相对层级，首项与跳跃的深度都按最近祖先归并。 */
export interface OutlineNode {
  entry: OutlineEntry;
  children: OutlineNode[];
}

export function buildOutlineTree(toc: readonly OutlineEntry[]): OutlineNode[] {
  const roots: OutlineNode[] = [];
  const stack: OutlineNode[] = [];
  for (const entry of toc) {
    while (stack.length > 0 && entry.depth <= (stack[stack.length - 1]?.entry.depth ?? 0)) stack.pop();
    const node: OutlineNode = { entry, children: [] };
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(node);
    else roots.push(node);
    stack.push(node);
  }
  return roots;
}

/** 列出全部有子级的分组标题 id（用于「全部折叠 / 全部展开」）。 */
export function outlineGroupIds(toc: readonly OutlineEntry[]): string[] {
  const ids: string[] = [];
  const walk = (nodes: readonly OutlineNode[]): void => {
    for (const node of nodes) {
      if (node.children.length === 0) continue;
      ids.push(node.entry.id);
      walk(node.children);
    }
  };
  walk(buildOutlineTree(toc));
  return ids;
}

/** 找出包含目标标题的所有祖先标题 id（用于自动展开折叠的大纲分组）；不在树中返回空数组。 */
export function outlineAncestors(toc: readonly OutlineEntry[], targetId: string): string[] {
  const walk = (nodes: readonly OutlineNode[], trail: string[]): string[] | null => {
    for (const node of nodes) {
      if (node.entry.id === targetId) return trail;
      const hit = walk(node.children, [...trail, node.entry.id]);
      if (hit) return hit;
    }
    return null;
  };
  return walk(buildOutlineTree(toc), []) ?? [];
}

/**
 * 滚动高亮：给出当前标题 id。
 * @param tops 与 toc 等长的标题相对视口顶部距离（缺失为 null）
 * @param offsetY 顶部偏移（全局顶栏 + 文档工具条高度）
 */
export function pickActiveHeading(
  toc: readonly OutlineEntry[],
  tops: ReadonlyArray<number | null>,
  offsetY: number,
): string | null {
  if (toc.length === 0) return null;
  let active: string | null = null;
  for (let i = 0; i < toc.length; i += 1) {
    const top = tops[i];
    if (typeof top !== 'number') continue;
    if (top <= offsetY) active = toc[i]?.id ?? active;
    else break;
  }
  return active ?? toc[0]?.id ?? null;
}
