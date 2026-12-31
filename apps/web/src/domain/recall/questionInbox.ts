/**
 * 问句信箱合成（M173-06 / 提案 D）：把台账里的未答问句与「今日一问」合成一栏。
 * 今日一问不落台账（不改 ADR-0046 的存储结构），当天是否已回应用独立的本机键记着；纯逻辑，无 React / 网络依赖。
 */
import { defaultPrefStorage, type PrefStorage } from '../prefs/localPref.ts';
import { visibleQuestions, type QuestionSource, type RecallQuestion } from './questions.ts';

export const DAILY_ANSWERED_KEY = 'note.recall.dailyAnswered';
/** 信箱一次最多展开多少条（今日一问占一位）；openCount 仍报真实总数 */
export const INBOX_LIMIT = 12;

export type InboxSource = QuestionSource | 'daily';

export interface InboxItem {
  id: string;
  source: InboxSource;
  text: string;
  /** 原卡 id；周记与今日一问没有原卡，为 null */
  noteId: string | null;
  createdAt: number;
}

export interface QuestionInboxView {
  items: InboxItem[];
  /** 去重后的未答总数（含超出上限未展示的） */
  openCount: number;
}

export interface QuestionInboxInput {
  ledger: readonly RecallQuestion[];
  /** 大模型总开关（含配置完整）：关闭时不显示批注 / 周记来源 */
  llmEnabled: boolean;
  now: number;
  /** 本地日期 YYYY-MM-DD */
  date: string;
  /** 今日一问（由调用方按日期取，如 statsDailyQuestion） */
  dailyQuestion: string;
  /** 今日一问是否已回应 */
  dailyAnswered: boolean;
}

export function dailyQuestionId(date: string): string {
  return `daily:${date}`;
}

function normText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** 合成信箱视图：今日一问排最前，其余未答按时间从新到旧；同文去重、已回应不进、超上限截断 */
export function questionInboxView(input: QuestionInboxInput): QuestionInboxView {
  const items: InboxItem[] = [];
  const seen = new Set<string>();
  const daily = normText(input.dailyQuestion);
  if (daily && !input.dailyAnswered) {
    items.push({
      id: dailyQuestionId(input.date),
      source: 'daily',
      text: daily,
      noteId: null,
      createdAt: input.now,
    });
    seen.add(daily);
  }
  const open = visibleQuestions(input.ledger, input.llmEnabled)
    .filter((q) => q.answeredAt === null)
    .sort((a, b) => b.createdAt - a.createdAt);
  for (const q of open) {
    const key = normText(q.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: q.id,
      source: q.source,
      text: q.text,
      noteId: q.noteId,
      createdAt: q.createdAt,
    });
  }
  return { items: items.slice(0, INBOX_LIMIT), openCount: items.length };
}

/** 读今日一问已回应的日期（没有或存储异常返回 null） */
export function readDailyAnsweredDate(storage: PrefStorage | null = defaultPrefStorage()): string | null {
  try {
    const raw = storage?.getItem(DAILY_ANSWERED_KEY)?.trim() ?? '';
    return raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

/** 只认当天：昨天记下的已答不影响今天 */
export function isDailyAnswered(date: string, storage: PrefStorage | null = defaultPrefStorage()): boolean {
  return readDailyAnsweredDate(storage) === date;
}

export function markDailyAnswered(date: string, storage: PrefStorage | null = defaultPrefStorage()): void {
  try {
    storage?.setItem?.(DAILY_ANSWERED_KEY, date);
  } catch {
    // 存储不可用时静默放弃：下次进来今日一问仍然可见
  }
}
