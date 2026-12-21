/** 侧栏标签搜索的纯逻辑：按段名/路径过滤并保留祖先链，返回匹配集合用于高亮与计数。 */
import type { TagNode } from '../notes/view.ts';

export interface TagFilterResult {
  /** 剪枝后的树：匹配节点保留完整子树，未匹配的祖先仅保留通往匹配的枝 */
  nodes: TagNode[];
  /** 自身命中的标签 key（用于高亮与计数） */
  matched: ReadonlySet<string>;
  count: number;
}

export function normalizeTagQuery(raw: string): string {
  return raw.normalize('NFKC').trim().toLowerCase().replace(/^#+/u, '').trim();
}

function nodeMatches(node: TagNode, query: string): boolean {
  if (query.includes('/')) return node.key.includes(query);
  return node.segment.normalize('NFKC').toLowerCase().includes(query);
}

/** 空查询返回 null（不过滤）；有查询时返回剪枝结果（无匹配时 nodes 为空数组） */
export function filterTagTree(nodes: TagNode[], rawQuery: string): TagFilterResult | null {
  const query = normalizeTagQuery(rawQuery);
  if (!query) return null;
  const matched = new Set<string>();
  const mark = (list: TagNode[]) => {
    for (const node of list) {
      if (nodeMatches(node, query)) matched.add(node.key);
      mark(node.children);
    }
  };
  mark(nodes);
  const prune = (list: TagNode[]): TagNode[] => {
    const out: TagNode[] = [];
    for (const node of list) {
      if (matched.has(node.key)) {
        out.push(node);
        continue;
      }
      const children = prune(node.children);
      if (children.length > 0) out.push({ ...node, children });
    }
    return out;
  };
  return { nodes: prune(nodes), matched, count: matched.size };
}

/** 按展示顺序找第一个命中标签，供搜索框回车直达 */
export function firstMatchedTag(result: TagFilterResult): string | null {
  const walk = (list: TagNode[]): string | null => {
    for (const node of list) {
      if (result.matched.has(node.key)) return node.key;
      const hit = walk(node.children);
      if (hit) return hit;
    }
    return null;
  };
  return walk(result.nodes);
}

/** 整棵树的标签节点总数（侧栏标题计数） */
export function countTagTree(nodes: TagNode[]): number {
  let total = 0;
  for (const node of nodes) total += 1 + countTagTree(node.children);
  return total;
}
