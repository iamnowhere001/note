/** 版本历史弹窗的触发总线：任何 MemoCard 都可打开，不必逐层透传 props。 */
type Listener = (noteId: string) => void;

const listeners = new Set<Listener>();

export function openHistoryDialog(noteId: string): void {
  for (const fn of listeners) fn(noteId);
}

export function subscribeHistoryDialog(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
