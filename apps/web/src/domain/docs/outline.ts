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
