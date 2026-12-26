/**
 * 文档 AI 只读②·文档问答（M104-07 / 方案 v2 §4.3 / §7.3）：只基于本机检索的 top 3 分块回答，≤300 字，每个结论带可点的 `[§ 标题]` 引用。
 * - 出站：文档标题 + 检索到的分块（每块 ≤800，总 ≤2400）+ 问题；不写文档、v1 不缓存回答。
 * - 输出契约：依据不足固定句「文档里没有提到。」判 silence（不算错误）；有答案则必须 ≤300 字、至少 1 个引用且每个引用都逐字指向传入分块标题；否则 invalid_output。
 */
import { DOC_QA_COPY, DOC_QA_PROMPT } from '../../../design/docAiCopy.ts';
import { stripReasoningText } from '../../ai/llm.ts';
import { DOC_CHUNK_MAX, DOC_QA_CHUNK_LIMIT, type DocChunk } from './docChunks.ts';

export const DOC_QA_ANSWER_MAX = 300;
export const DOC_QA_REFUSAL = '文档里没有提到。';

export interface DocQaChunk {
  heading: string;
  text: string;
}

export interface DocQaInput {
  title: string;
  question: string;
  /** 本机检索到的分块（≤3 段，每段 ≤800 字） */
  chunks: DocQaChunk[];
}

export interface DocQaValue {
  answer: string;
  /** 引用的分块标题（按首次出现顺序去重），每个都来自输入分块 */
  refs: string[];
  model?: string;
  at: number;
}

export type DocQaReply =
  | { status: 'ok'; answer: string; refs: string[]; model: string | null }
  | { status: 'silence' }
  | { status: 'error'; code: 'invalid_output' };

export interface DocQaPrompt {
  system: string;
  user: string;
}

const REF_RE = /\[§\s*([^\]\n]+?)\s*\]/g;

/** 供请求使用：把分块整理为 ≤3 段、每段 ≤800 字的输入（多余分块丢弃，保持检索顺序） */
export function toQaChunks(chunks: readonly DocChunk[], limit = DOC_QA_CHUNK_LIMIT): DocQaChunk[] {
  return chunks.slice(0, limit).map((chunk) => ({
    heading: chunk.heading.trim().slice(0, 60),
    text: chunk.text.trim().slice(0, DOC_CHUNK_MAX),
  }));
}

/** 请求模板：角色 + 规则 + 文档标题 + 分块（逐块标注真实标题、内容按资料包裹）+ 问题 */
export function buildDocQaPrompt(input: DocQaInput): DocQaPrompt {
  const lines: string[] = [`${DOC_QA_PROMPT.titleLabel}${input.title.trim().slice(0, 120)}`, '', DOC_QA_PROMPT.chunksLabel];
  input.chunks.forEach((chunk, index) => {
    lines.push(DOC_QA_PROMPT.chunkHeading(index + 1, chunk.heading), '<<<', chunk.text, '>>>');
  });
  lines.push('', `${DOC_QA_PROMPT.questionLabel}${input.question.trim().slice(0, 120)}`);
  return { system: DOC_QA_PROMPT.system, user: lines.join('\n') };
}

/** 固定「依据不足」判定（容忍引号与句末标点；整句只说没有提到才算） */
export function isDocQaRefusal(text: string): boolean {
  const cleaned = text.replace(/[「」『』“”"'\s]/g, '');
  return cleaned === DOC_QA_REFUSAL || cleaned === DOC_QA_REFUSAL.replace(/。$/, '');
}

export function parseDocQaReply(raw: string, model: string | null, input: DocQaInput): DocQaReply {
  const answer = stripReasoningText(raw).trim();
  if (answer.length === 0) return { status: 'error', code: 'invalid_output' };
  if (isDocQaRefusal(answer)) return { status: 'silence' };
  if (answer.length > DOC_QA_ANSWER_MAX) return { status: 'error', code: 'invalid_output' };
  if (input.chunks.length === 0) return { status: 'error', code: 'invalid_output' };
  const headings = new Set(input.chunks.map((chunk) => chunk.heading.trim()));
  const refs: string[] = [];
  let match: RegExpExecArray | null;
  REF_RE.lastIndex = 0;
  while ((match = REF_RE.exec(answer)) !== null) {
    const heading = (match[1] ?? '').trim();
    if (!headings.has(heading)) return { status: 'error', code: 'invalid_output' };
    if (!refs.includes(heading)) refs.push(heading);
  }
  if (refs.length === 0) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', answer, refs, model: model?.trim() ? model.trim() : null };
}

export type DocQaSegment =
  | { kind: 'text'; text: string }
  | { kind: 'ref'; heading: string };

/** 把答案拆成正文片段与引用 chip（引用文本本身不留在正文里）；不在传入标题里的引用按正文保留（正常不会出现） */
export function docQaAnswerSegments(answer: string, chunks: readonly DocQaChunk[]): DocQaSegment[] {
  const headings = new Set(chunks.map((chunk) => chunk.heading.trim()));
  const segments: DocQaSegment[] = [];
  let cursor = 0;
  REF_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = REF_RE.exec(answer)) !== null) {
    const heading = (match[1] ?? '').trim();
    const text = answer.slice(cursor, match.index).trim();
    if (text.length > 0) segments.push({ kind: 'text', text });
    segments.push(headings.has(heading) ? { kind: 'ref', heading } : { kind: 'text', text: match[0] });
    cursor = match.index + match[0].length;
  }
  const rest = answer.slice(cursor).trim();
  if (rest.length > 0) segments.push({ kind: 'text', text: rest });
  return segments;
}

/** 首次发送预览与「依据」注脚：实际发出的段数与字数 */
export function docQaSendSummary(input: DocQaInput): { count: number; chars: number; basis: string } {
  const count = input.chunks.length;
  const chars = input.chunks.reduce((sum, chunk) => sum + chunk.text.length, 0);
  return { count, chars, basis: DOC_QA_COPY.basis(count) };
}