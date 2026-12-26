/** 标签建议弹层宿主（M104-09）：订阅全局打开总线，按需 lazy 加载面板；功能未就绪时完全不渲染、不下载 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { subscribeTagSuggest } from '../../domain/tags/tagSuggestOpen.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';

const TagSuggestPanelLazy = lazy(() => import('./TagSuggestPanel.tsx'));

interface Props {
  notes: readonly NoteView[];
  tags: readonly string[];
  onAddTag: (noteId: string, name: string) => void;
}

export function TagSuggestHost({ notes, tags, onAddTag }: Props) {
  const ready = useLlmTaskReady('tag.suggest');
  const [noteId, setNoteId] = useState<string | null>(null);

  useEffect(() => subscribeTagSuggest((id) => setNoteId(id)), []);
  useEffect(() => {
    if (!ready) setNoteId(null);
  }, [ready]);

  const note = noteId ? notes.find((n) => n.id === noteId && n.deletedAt === null) ?? null : null;
  if (!ready || !note) return null;
  return (
    <Suspense fallback={null}>
      <TagSuggestPanelLazy
        key={note.id}
        note={note}
        allTags={tags}
        onAddTag={(name) => onAddTag(note.id, name)}
        onClose={() => setNoteId(null)}
      />
    </Suspense>
  );
}
