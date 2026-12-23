/**
 * 沿途一问：随机漫步的「向导」接缝（M41-01 / ADR-0027；ADR-0032 接入可选大模型）。
 * 默认只用本机确定性提示（不联网、不上传）；用户显式开启大模型增强并点击「让大模型批注」后，
 * 才把提示模板限定的片段发给所选服务，结果写进本机缓存，视图按 source 显示「大模型批注」。
 */
import {
  WALK_GUIDE_PROMPT,
  walkMuseDefaults,
  walkMuseNumber,
  walkMuseOldNote,
  walkMusePair,
  walkMuseQuestion,
  walkMuseSharedClue,
  walkMuseSharedTag,
  walkMuseShort,
} from '../../design/walkCopy.ts';

export type GuideSource = 'local' | 'llm';

export interface GuideLine {
  id: string;
  text: string;
  source: GuideSource;
  model?: string;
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
const GUIDE_CACHE_PREFIX = 'note.walk.guide.';
const GUIDE_TEXT_MAX = 300;

export interface GuideStorage {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
}

function defaultStorage(): GuideStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** FNV-1a 32 位：用于缓存键与默认提示轮换（确定性、零依赖） */
function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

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
  return lines.map((text, i) => ({ id: `local-${i}`, text, source: 'local' }));
}

/** 大模型批注缓存键：按卡片 id + 当前正文哈希，正文改过就不会读到旧批注 */
export function guideCacheKey(noteId: string, content: string): string {
  return `${GUIDE_CACHE_PREFIX}${noteId}.${hashText(content).toString(36)}`;
}

/** 读取未来大模型写入的批注条目；结构不合法或存储异常一律返回 null（回落到本机提示） */
export function readLlmGuide(
  noteId: string,
  content: string,
  storage: GuideStorage | null = defaultStorage(),
): GuideLine | null {
  try {
    const raw = storage?.getItem(guideCacheKey(noteId, content)) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.text !== 'string') return null;
    const text = obj.text.trim();
    if (text.length === 0 || text.length > GUIDE_TEXT_MAX) return null;
    const model = typeof obj.model === 'string' && obj.model.trim().length > 0 ? obj.model.trim() : undefined;
    return model ? { id: 'llm', text, source: 'llm', model } : { id: 'llm', text, source: 'llm' };
  } catch {
    return null;
  }
}

export interface LlmGuideEntry {
  text: string;
  model?: string;
  at?: number;
}

/** 写入大模型批注缓存（ADR-0032）：非法内容拒绝；存储异常时仍返回本次批注供界面展示（只是不落缓存） */
export function writeLlmGuide(
  noteId: string,
  content: string,
  entry: LlmGuideEntry,
  storage: GuideStorage | null = defaultStorage(),
): GuideLine | null {
  const text = entry.text.trim();
  if (text.length === 0 || text.length > GUIDE_TEXT_MAX) return null;
  const model = entry.model?.trim() || undefined;
  const payload = { text, at: entry.at ?? Date.now(), ...(model ? { model } : {}) };
  try {
    storage?.setItem?.(guideCacheKey(noteId, content), JSON.stringify(payload));
  } catch {
    // 缓存写入失败不影响本次结果展示
  }
  return model ? { id: 'llm', text, source: 'llm', model } : { id: 'llm', text, source: 'llm' };
}

export interface GuidePrompt {
  system: string;
  user: string;
}

/** 接入大模型时的请求模板（纯函数、可单测；本版本不发送任何请求） */
export function buildGuidePrompt(input: GuideInput): GuidePrompt {
  const lines: string[] = [];
  lines.push(`${WALK_GUIDE_PROMPT.cardLabel}（${input.ageDays} ${WALK_GUIDE_PROMPT.ageSuffix}）：`, input.content.trim());
  if (input.prevContent !== null && input.prevContent.trim().length > 0) {
    lines.push('', `${WALK_GUIDE_PROMPT.prevLabel}：`, input.prevContent.trim());
  }
  const clues = [...input.sharedClues.map((c) => `「${c}」`), ...input.sharedTags.map((t) => `#${t}`)];
  if (clues.length > 0) lines.push('', `${WALK_GUIDE_PROMPT.clueLabel}：${clues.join('、')}`);
  return { system: WALK_GUIDE_PROMPT.system, user: lines.join('\n') };
}