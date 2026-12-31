/** 搜索零结果的第二条路（M173-03 / 提案 E）：约束内确定性翻旧笺 + 标签 / 主题 chips；状态集中在这里，搜索浮层只负责分派 */
import { useEffect, useMemo, useState } from 'react';
import '../../styles/search-recovery.css';
import type { NoteView } from '../../domain/notes/view.ts';
import { pickSearchOldNote, searchOldNotePool } from '../../domain/search/searchRecovery.ts';
import type { SavedSearch } from '../../domain/search/savedSearches.ts';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';
import { SearchEmpty } from './SearchEmpty.tsx';
import { SearchOldNote } from './SearchOldNote.tsx';

interface Props {
  /** 生效中的查询（去抖后的原文） */
  query: string;
  notes: NoteView[];
  tags: TagCandidate[];
  topics: SavedSearch[];
  now: number;
  onReplaceQuery: (next: string) => void;
  onWrite: (text: string) => void;
  onClose: () => void;
  onOpenNote: (id: string) => void;
  remember: (q: string) => void;
  onCreateNote: (content: string) => void;
}

export function SearchZeroResult({
  query,
  notes,
  tags,
  topics,
  now,
  onReplaceQuery,
  onWrite,
  onClose,
  onOpenNote,
  remember,
  onCreateNote,
}: Props) {
  const [picked, setPicked] = useState(false);
  const [salt, setSalt] = useState(0);
  const pool = useMemo(() => searchOldNotePool(notes, query), [notes, query]);
  const oldNote = picked ? pickSearchOldNote(pool, query, salt) : null;

  // 查询变化：上一张翻出的旧笺收起（新查询需要重新「翻一张」）
  useEffect(() => {
    setPicked(false);
    setSalt(0);
  }, [query]);

  return (
    <>
      <SearchEmpty
        query={query}
        onReplaceQuery={onReplaceQuery}
        onWrite={onWrite}
        oldCount={picked ? 0 : pool.length}
        onPickOld={() => {
          setPicked(true);
          setSalt(0);
        }}
        tags={tags}
        topics={topics}
      />
      {oldNote && (
        <SearchOldNote
          note={oldNote}
          now={now}
          count={pool.length}
          onShuffle={() => setSalt((s) => s + 1)}
          onOpen={(id) => {
            remember(query);
            onClose();
            onOpenNote(id);
          }}
          onReply={(content) => onCreateNote(content)}
        />
      )}
    </>
  );
}
