import { useMemo } from 'react';
import { highlightRanges } from '@note/core';

/** 搜索结果正文：按查询词在原文上标出命中区间 */
export function Highlighted({ content, terms }: { content: string; terms: string[] }) {
  const query = terms.join(' ');
  const ranges = useMemo(() => highlightRanges(content, query), [content, query]);
  if (ranges.length === 0) return <>{content}</>;
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.start > pos) out.push(content.slice(pos, r.start));
    out.push(
      <mark key={i} className="search-mark">
        {content.slice(r.start, r.end)}
      </mark>,
    );
    pos = r.end;
  });
  if (pos < content.length) out.push(content.slice(pos));
  return <>{out}</>;
}
