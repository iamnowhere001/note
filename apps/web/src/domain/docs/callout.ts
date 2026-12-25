/** GFM 提示块识别（M67-01 / M88-05 抽出共用）：阅读渲染与编辑态 NodeView / 装饰共用同一套 marker 与类型标签。 */
import { DOCS_COPY } from '../../design/docsCopy.ts';

export type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution';

export interface CalloutNodeLike {
  type: string;
  value?: string;
  children?: CalloutNodeLike[];
}

export const CALLOUT_LABELS: Record<CalloutKind, string> = {
  note: DOCS_COPY.calloutNote,
  tip: DOCS_COPY.calloutTip,
  important: DOCS_COPY.calloutImportant,
  warning: DOCS_COPY.calloutWarning,
  caution: DOCS_COPY.calloutCaution,
};

const MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*\n?/i;

/** 首行 marker 识别：返回类型与被匹配前缀长度（含可选空白/换行） */
export function calloutMarker(text: string): { kind: CalloutKind; length: number } | null {
  const m = MARKER.exec(text);
  if (!m) return null;
  return { kind: (m[1] ?? 'NOTE').toLowerCase() as CalloutKind, length: m[0].length };
}

export function calloutKindOfText(text: string): CalloutKind | null {
  return calloutMarker(text)?.kind ?? null;
}

/** 识别 blockquote 首段首行的 `[!TYPE]` 并剥离 marker，返回提示类型与剩余块 */
export function extractCallout<T extends CalloutNodeLike>(children: readonly T[]): { kind: CalloutKind; rest: T[] } | null {
  const first = children[0];
  if (!first || first.type !== 'paragraph') return null;
  const firstInline = first.children?.[0];
  if (!firstInline || firstInline.type !== 'text' || !firstInline.value) return null;
  const marker = calloutMarker(firstInline.value);
  if (!marker) return null;
  const remaining = firstInline.value.slice(marker.length);
  const restInline = [{ ...firstInline, value: remaining }, ...(first.children ?? []).slice(1)].filter(
    (n) => n.type !== 'text' || (n.value ?? '').length > 0,
  );
  const restFirst = { ...first, children: restInline } as T;
  const rest = [...(restInline.length > 0 ? [restFirst] : []), ...children.slice(1)];
  return { kind: marker.kind, rest };
}

/** 序列化回写时还原被 Markdown 转义的提示块 marker（`> \[!NOTE]` → `> [!NOTE]`），只作用于行首引用块前缀 */
export function normalizeCalloutMarkers(markdown: string): string {
  return markdown.replace(/^([ \t]*(?:>[ \t]*)+)(\\+)\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/gmi, (_m, prefix: string, _slash: string, kind: string) => `${prefix}[!${kind}]`);
}
