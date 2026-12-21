/** 标签树按「标签计数/名称 + 元数据」签名复用：编辑正文不改标签时保持树引用稳定，侧栏标签树整块跳过重渲染 */
import { useMemo, useRef } from 'react';
import { buildTagTree, type TagCount, type TagNode } from '../domain/notes/view.ts';
import type { TagMetaMap } from '../domain/tags/tagMeta.ts';

export function useStableTagTree(
  visible: Parameters<typeof buildTagTree>[0],
  tags: TagCount[],
  tagMeta: TagMetaMap,
): TagNode[] {
  const ref = useRef<{ key: string; tree: TagNode[] }>({ key: '', tree: [] });
  return useMemo(() => {
    const key = JSON.stringify([tags.map((t) => [t.key, t.name, t.count]), tagMeta]);
    if (key === ref.current.key) return ref.current.tree;
    const tree = buildTagTree(visible, tagMeta);
    ref.current = { key, tree };
    return tree;
  }, [visible, tags, tagMeta]);
}
