/** 相关笔记弹窗的触发总线：任何 MemoCard 都可打开，不必逐层透传 props。 */
type Listener = (noteId: string) => void;

const listeners = new Set<Listener>();

export function openRelatedDialog(noteId: string): void {
  for (const fn of listeners) fn(noteId);
}

export function subscribeRelatedDialog(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}