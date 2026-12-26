/** 选区润色 / 改写（M104-08，起草层·写入类，ADR-0058）：四动作提示词、出站截断 ≤1200 与输出清洗校验。
 *  纯函数：不联网、不读 React、不写缓存（起草结果不进本机缓存）。 */
import { DOC_POLISH_COPY, DOC_POLISH_PROMPT, DOC_POLISH_RULES } from '../../../design/docAiCopy.ts';
import { stripReasoningText } from '../../ai/llm.ts';
import { clipDocSelection } from './selectionAsk.ts';

export const POLISH_ACTIONS = ['polish', 'condense', 'expand', 'rewrite'] as const;
export type PolishAction = (typeof POLISH_ACTIONS)[number];

export const POLISH_SELECTION_MAX = 1200;
export const POLISH_OUTPUT_MAX = 2400;
const FENCE_RE = /^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```$/;
const LEAD_LABEL_RE = /^(?:润色后|精简后|扩写后|改写后|润色|精简|扩写|改写|结果)[:：]\s*/;

export interface DocPolishInput {
  docId?: string;
  title: string;
  selection: string;
  action: PolishAction;
}

export interface DocPolishValue {
  text: string;
  action: PolishAction;
  model?: string;
  at: number;
}

export type DocPolishReply =
  | { status: 'ok'; text: string; model: string | null }
  | { status: 'error'; code: 'invalid_output' };

export interface DocPolishPrompt {
  system: string;
  user: string;
}

export function isPolishAction(value: unknown): value is PolishAction {
  return typeof value === 'string' && (POLISH_ACTIONS as readonly string[]).includes(value);
}

export function polishActionLabel(action: PolishAction): string {
  if (action === 'condense') return DOC_POLISH_COPY.condense;
  if (action === 'expand') return DOC_POLISH_COPY.expand;
  if (action === 'rewrite') return DOC_POLISH_COPY.rewrite;
  return DOC_POLISH_COPY.polish;
}

/** 出站选区：去首尾空白；>1200 按前 800 + 中略 + 后 400 截断 */
export function clipPolishSelection(selection: string, max = POLISH_SELECTION_MAX): string {
  return clipDocSelection(selection, max);
}

/** 选区资格：去空白后至少 2 个字符才值得改写 */
export function isPolishEligible(selection: string): boolean {
  return selection.replace(/\s+/g, '').length >= 2;
}

/** 提示词：角色 + 该动作规则；用户段只带文档标题与选区（资料包裹），不整篇出站 */
export function buildDocPolishPrompt(input: DocPolishInput): DocPolishPrompt {
  const clipped = clipPolishSelection(input.selection);
  return {
    system: `${DOC_POLISH_PROMPT.system}\n${DOC_POLISH_PROMPT.taskPrefix}${DOC_POLISH_RULES[input.action]}`,
    user: [
      `${DOC_POLISH_PROMPT.titleLabel}${input.title.trim()}`,
      DOC_POLISH_PROMPT.selectionLabel,
      '<<<',
      clipped,
      '>>>',
    ].join('\n'),
  };
}

export function polishSendChars(input: DocPolishInput): number {
  return clipPolishSelection(input.selection).length;
}

/** 输出清洗与校验：去思考段 / 代码围栏 / 首行标签；空串或超长（>2400）判 invalid_output（不展示半成品） */
export function parseDocPolishReply(raw: string, model: string | null): DocPolishReply {
  let text = stripReasoningText(raw).trim();
  const fenced = FENCE_RE.exec(text);
  if (fenced) text = (fenced[1] ?? '').trim();
  text = text.replace(LEAD_LABEL_RE, '').trim();
  if (text.length >= 2 && text.startsWith('「') && text.endsWith('」') && !text.slice(1, -1).includes('」')) {
    text = text.slice(1, -1).trim();
  }
  if (text.length === 0 || text.length > POLISH_OUTPUT_MAX) return { status: 'error', code: 'invalid_output' };
  return { status: 'ok', text, model };
}

export { DOC_POLISH_COPY };