import { useEffect, useState } from 'react';
import type { DocSearchHitView } from './SearchDocsGroup.tsx';

/** 搜索浮层的文档搜索状态：防抖查询由父组件传入，卸载/查询变化时丢弃过期结果。 */
export function useDocSearch(
  open: boolean,
  query: string,
  searchDocs?: (query: string) => Promise<DocSearchHitView[]>,
): DocSearchHitView[] {
  const [hits, setHits] = useState<DocSearchHitView[]>([]);
  useEffect(() => {
    if (!open || !searchDocs || !query.trim()) {
      setHits([]);
      return;
    }
    let cancelled = false;
    searchDocs(query)
      .then((res) => {
        if (!cancelled) setHits(res);
      })
      .catch(() => {
        if (!cancelled) setHits([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, query, searchDocs]);
  return hits;
}
