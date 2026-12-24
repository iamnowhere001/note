/** 收步页写卡（R6 收尾二）：把这一程的一句话或沿途一问写成带原卡提及的新笔记，之后自然进入回顾候选。 */
import { localGuideLines } from './guide.ts';
import type { WalkStep } from './walk.ts';
import { mentionLabel } from '../rich/mention.ts';
import { mentionMarkup } from '../rich/richText.ts';

/** 收步页写卡的成品内容：write 用固定导语；ask 取沿途一问的首条本机提示（无则用兜底导语） */
export function walkNoteContent(
  trail: readonly WalkStep[],
  poolById: ReadonlyMap<string, { id: string; content: string; createdAt: number }>,
  now: number,
  kind: 'write' | 'ask',
  writeLead: string,
  askLead: string,
): string {
  const lastIndex = trail.length - 1;
  const last = trail[lastIndex];
  const note = last ? poolById.get(last.noteId) : undefined;
  if (!last || !note) return '';
  const prev = trail[lastIndex - 1] ? poolById.get(trail[lastIndex - 1]!.noteId) : undefined;
  const lead =
    kind === 'ask'
      ? (localGuideLines({
          noteId: note.id,
          content: note.content,
          ageDays: Math.max(0, Math.floor((now - note.createdAt) / 86400000)),
          sharedClues: last.clues,
          sharedTags: last.sharedTags,
          prevContent: prev ? prev.content : null,
        })[0]?.text ?? askLead)
      : writeLead;
  return buildWalkNote(note, lead);
}

export function buildWalkNote(note: { id: string; content: string }, lead: string): string {
  const text = lead.trim();
  if (text.length === 0) return '';
  const label = mentionLabel(note.content) || '…';
  return `${text}\n\n${mentionMarkup(note.id, label)}`;
}
