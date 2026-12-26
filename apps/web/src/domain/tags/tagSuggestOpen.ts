/** 标签建议面板的触发总线：任何卡片都可打开，不必逐层透传 props（同 relatedOpen.ts）。 */
type Listener = (noteId: string) => void;

const listeners = new Set<Listener>();

export function openTagSuggest(noteId: string): void {
  for (const fn of listeners) fn(noteId);
}

export function subscribeTagSuggest(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
