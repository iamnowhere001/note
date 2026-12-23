/** 相关笔记弹窗宿主：订阅全局触发总线、管理打开/关闭；路由变化（@提及、复制链接等）时自动收起 */
import { Suspense, useCallback, useEffect, useState } from 'react';
import { subscribeRelatedDialog } from '../domain/notes/relatedOpen.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { LazyRelatedDialog as RelatedDialog } from '../app/lazyViews.ts';
import type { RelatedActions } from '../views/RelatedDialog.tsx';

interface Props {
  notes: readonly NoteView[];
  now: number;
  actions: RelatedActions;
  paused?: boolean;
  onLocate: (id: string) => void;
}

export function RelatedDialogHost({ notes, now, actions, paused = false, onLocate }: Props) {
  const [noteId, setNoteId] = useState<string | null>(null);
  useEffect(() => subscribeRelatedDialog(setNoteId), []);
  useEffect(() => {
    if (noteId === null) return;
    const onHash = () => setNoteId(null);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [noteId]);
  const onClose = useCallback(() => setNoteId(null), []);
  const handleLocate = useCallback(
    (id: string) => {
      setNoteId(null);
      onLocate(id);
    },
    [onLocate],
  );
  if (noteId === null) return null;
  return (
    <Suspense fallback={null}>
      <RelatedDialog noteId={noteId} notes={notes} now={now} actions={actions} paused={paused} onClose={onClose} onLocate={handleLocate} />
    </Suspense>
  );
}