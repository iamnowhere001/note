import { useMemo, type ReactNode } from 'react';
import { highlightRanges } from '@note/core';
import { richToPlain } from '../../domain/rich/richText.ts';

/** 搜索结果正文：按查询词在纯文本上标出命中区间（富文本标记不显示） */
export function Highlighted({ content, terms }: { content: string; terms: string[] }) {
  const text = useMemo(() => richToPlain(content), [content]);
  const query = terms.join(' ');
  const ranges = useMemo(() => highlightRanges(text, query), [text, query]);
  if (ranges.length === 0) return <>{text}</>;
  const out: ReactNode[] = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.start > pos) out.push(text.slice(pos, r.start));
    out.push(
      <mark key={i} className="search-mark">
        {text.slice(r.start, r.end)}
      </mark>,
    );
    pos = r.end;
  });
  if (pos < text.length) out.push(text.slice(pos));
  return <>{out}</>;
}
