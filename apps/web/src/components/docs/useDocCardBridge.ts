/** 卡片 ↔ 文档互生动作为文档页减轻行数负担（M172-01）：摘成卡片的创建与提示、从卡片起文的追加回调。 */
import { useCallback, useState, type MutableRefObject } from 'react';
import type { LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { buildCardsStarterMarkdown, buildDocCardContent } from '../../domain/docs/docBridge.ts';

interface Args {
  docId: string;
  docTitle: string;
  createNote?: (content: string) => string;
  showToast?: (message: string, actionLabel?: string, action?: () => void) => void;
  onNavigate: (hash: string) => void;
  onStartEdit: () => void;
  insertRef: MutableRefObject<string | null>;
}

export function useDocCardBridge({ docId, docTitle, createNote, showToast, onNavigate, onStartEdit, insertRef }: Args) {
  const [pickCardsOpen, setPickCardsOpen] = useState(false);

  const extractCard = useCallback(
    (text: string) => {
      if (!createNote) return;
      const excerpt = text.trim();
      if (excerpt.length === 0) return;
      try {
        const id = createNote(buildDocCardContent({ docId, docTitle, excerpt }));
        showToast?.(DOCS_COPY.docsExtractCardDone, DOCS_COPY.docsExtractCardView, () =>
          onNavigate(`#/note/${encodeURIComponent(id)}`),
        );
      } catch {
        showToast?.(DOCS_COPY.docsExtractCardFailed);
      }
    },
    [createNote, docTitle, docId, onNavigate, showToast],
  );

  const startFromCards = useCallback(
    (cards: readonly LocalNote[]) => {
      const md = buildCardsStarterMarkdown(cards.map((n) => ({ id: n.id, content: n.content })));
      if (md.length === 0) return;
      setPickCardsOpen(false);
      insertRef.current = md;
      onStartEdit();
    },
    [insertRef, onStartEdit],
  );

  const openPickCards = useCallback(() => setPickCardsOpen(true), []);
  const closePickCards = useCallback(() => setPickCardsOpen(false), []);

  return { pickCardsOpen, openPickCards, closePickCards, startFromCards, extractCard };
}
