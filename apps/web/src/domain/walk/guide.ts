/**
 * 沿途一问的本机确定性提示（M41-01 / ADR-0027）。
 * 默认只用本机提示（不联网、不上传）；可选大模型批注已迁到 domain/ai/annotation.ts（ADR-0033），
 * 两者共用「沿途一问」同一位置，由 WalkMuse 组合展示。
 */
import { hashText } from '../common/text.ts';
import {
  walkMuseDefaults,
  walkMuseNumber,
  walkMuseOldNote,
  walkMusePair,
  walkMuseQuestion,
  walkMuseSharedClue,
  walkMuseSharedTag,
  walkMuseShort,
} from '../../design/walkCopy.ts';

export interface GuideLine {
  id: string;
  text: string;
}

export interface GuideInput {
  noteId: string;
  content: string;
  ageDays: number;
  sharedClues: readonly string[];
  sharedTags: readonly string[];
  prevContent: string | null;
}

const GUIDE_LINE_LIMIT = 4;

/** 本机提示：同输入同输出；按相关性优先级排出至多 4 条，「换一句」在列表内循环 */
export function localGuideLines(input: GuideInput): GuideLine[] {
  const lines: string[] = [];
  const push = (text: string) => {
    if (lines.length < GUIDE_LINE_LIMIT && !lines.includes(text)) lines.push(text);
  };
  const clue = input.sharedClues.find((c) => c.trim().length > 0);
  const tag = input.sharedTags.find((t) => t.trim().length > 0);
  if (clue) push(walkMuseSharedClue(clue.trim()));
  if (tag) push(walkMuseSharedTag(tag.trim()));
  if (/[?？]/.test(input.content)) push(walkMuseQuestion(input.ageDays));
  if (input.ageDays >= 180) push(walkMuseOldNote(input.ageDays));
  if (input.content.replace(/\s+/g, '').length < 24) push(walkMuseShort());
  if (/\d/.test(input.content)) push(walkMuseNumber());
  if (input.prevContent !== null && input.prevContent.trim().length > 0) push(walkMusePair());
  const defaults = walkMuseDefaults();
  const offset = hashText(input.noteId) % defaults.length;
  for (let i = 0; i < defaults.length && lines.length < GUIDE_LINE_LIMIT; i += 1) {
    push(defaults[(offset + i) % defaults.length]!);
  }
  return lines.map((text, i) => ({ id: `local-${i}`, text }));
}