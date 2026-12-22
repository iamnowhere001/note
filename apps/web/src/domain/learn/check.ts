/** 学习体检：九道情境题（一题对应一讲）+ 三问维度评分 + 本地保存（仅本机，不参与同步）。 */
import type { ChapterId } from './types.ts';

export interface CheckOption {
  text: string;
  score: 0 | 1 | 2 | 3;
}

export interface CheckQuestion {
  id: string;
  /** 对应的讲次 id */
  lessonId: string;
  /** 归属维度：与三卷一致 */
  dimension: ChapterId;
  prompt: string;
  options: [CheckOption, CheckOption, CheckOption, CheckOption];
}

export interface CheckDimensionMeta {
  id: ChapterId;
  label: string;
  blurb: string;
}

export const CHECK_DIMENSIONS: readonly CheckDimensionMeta[] = [
  { id: 'what', label: '看透机制', blurb: '你如何理解「学会」这件事' },
  { id: 'choose', label: '选对内容', blurb: '你如何挑选、为何而学、能否用上' },
  { id: 'how', label: '用对方法', blurb: '你如何分配注意力与练习' },
];

function options(a: string, b: string, c: string, d: string): [CheckOption, CheckOption, CheckOption, CheckOption] {
  return [
    { text: a, score: 0 },
    { text: b, score: 1 },
    { text: c, score: 2 },
    { text: d, score: 3 },
  ];
}

export const CHECK_QUESTIONS: readonly CheckQuestion[] = [
  {
    id: 'q-schema',
    lessonId: 'schema',
    dimension: 'what',
    prompt: '读完一段有难度的材料，你通常会怎么确认自己懂了？',
    options: options(
      '能认出里面的关键词，觉得大致明白',
      '能复述出主要观点和结论',
      '合上书，用自己的话画出它的结构，并举一个例子',
      '能预测它会怎么解释一个新情况，并说出它在什么条件下不成立',
    ),
  },
  {
    id: 'q-tacit',
    lessonId: 'tacit',
    dimension: 'what',
    prompt: '你有没有那种「做得来，却说不清」的本事？',
    options: options(
      '好像没有，我学的都是能写下来的东西',
      '有一些，但从没想过它也算一种知识',
      '有，我会在真实情境里跟着做，再回头复盘',
      '有，我会主动找反馈、模仿高手，把说不清的部分练成做得出',
    ),
  },
  {
    id: 'q-difficulty',
    lessonId: 'difficulty',
    dimension: 'what',
    prompt: '复习时，你更常怎么做？',
    options: options(
      '把材料重新看一遍，划划线',
      '把笔记整理得更漂亮、更完整',
      '合上书先回忆，想不起来再翻，隔几天再来一次',
      '把不同主题混着练，主动找自己会出错的地方，并调整作息和情绪',
    ),
  },
  {
    id: 'q-research',
    lessonId: 'research',
    dimension: 'choose',
    prompt: '遇到没有现成答案的问题，你通常……',
    options: options(
      '先搜一下，看第一条像答案的就信了',
      '多看几篇文章，取个大概的共识',
      '会区分一手材料和转述，主动找不同立场对照',
      '先写下自己的假设，追踪出处，标出事实、推断和仍不确定的部分',
    ),
  },
  {
    id: 'q-autonomy',
    lessonId: 'autonomy',
    dimension: 'choose',
    prompt: '当你对一件事提不起劲时，你通常……',
    options: options(
      '觉得自己就是懒，靠愧疚和截止日期硬逼',
      '等别人催，或者干脆放弃',
      '会问自己「我为什么在意它」，把任务拆小一点',
      '会给自己选择空间，找同伴，把「我必须」改写成「我选择，因为……」',
    ),
  },
  {
    id: 'q-transfer',
    lessonId: 'transfer',
    dimension: 'choose',
    prompt: '学完一样东西之后，你通常……',
    options: options(
      '记在笔记里，等以后要用再说',
      '能把课后题做对',
      '会找一个自己的真实场景用一次',
      '会提炼出底层结构，换几个情境用，并追问它什么时候不适用',
    ),
  },
  {
    id: 'q-load',
    lessonId: 'load',
    dimension: 'how',
    prompt: '学习新东西时，你的桌面和屏幕通常是……',
    options: options(
      '开着很多标签页和软件，边学边折腾工具',
      '东西不多，但常常被消息打断',
      '会先关掉干扰，只留材料和记录的地方',
      '开始前先花三十秒写下要弄懂的一个问题，学的时候只围绕它',
    ),
  },
  {
    id: 'q-icap',
    lessonId: 'icap',
    dimension: 'how',
    prompt: '你记笔记的主要方式是……',
    options: options(
      '拍照、收藏、原样摘抄',
      '划线、抄重点、整理得很整齐',
      '用自己的话重写，补自己的例子和问题',
      '写完还会拿去找人讨论，或互相追问、一起产出',
    ),
  },
  {
    id: 'q-deliberate',
    lessonId: 'deliberate',
    dimension: 'how',
    prompt: '练习一项技能时，你通常……',
    options: options(
      '凭感觉重复，做到顺为止',
      '定个时长，坚持练完',
      '会找一个具体弱点，专门练它，并对照标准找反馈',
      '有明确的阶段目标，持续拿反馈修正，并记录哪里进步、哪里卡住',
    ),
  },
];

export type CheckLevel = '刚起步' | '在路上' | '已成形';

export interface CheckDimensionScore {
  id: ChapterId;
  label: string;
  blurb: string;
  /** 该维度三题之和：0–9 */
  score: number;
  /** 0–100 的整数百分比 */
  percent: number;
  level: CheckLevel;
}

export interface CheckRecommendation {
  lessonId: string;
  questionIndex: number;
  score: number;
}

export interface CheckResult {
  answers: number[];
  dimensions: CheckDimensionScore[];
  /** 得分最低的三题对应的三讲（同分按课程顺序） */
  recommended: CheckRecommendation[];
}

function normalizeOption(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return 0;
  return Math.min(3, Math.max(0, value));
}

export function checkLevel(score: number): CheckLevel {
  if (score <= 3) return '刚起步';
  if (score <= 6) return '在路上';
  return '已成形';
}

export function scoreCheck(rawAnswers: readonly number[]): CheckResult {
  const answers = CHECK_QUESTIONS.map((_, i) => normalizeOption(rawAnswers[i]));
  const dimensions = CHECK_DIMENSIONS.map((meta) => {
    const indexes = CHECK_QUESTIONS.map((q, i) => (q.dimension === meta.id ? i : -1)).filter((i) => i >= 0);
    const score = indexes.reduce((sum, i) => sum + (answers[i] ?? 0), 0);
    return {
      id: meta.id,
      label: meta.label,
      blurb: meta.blurb,
      score,
      percent: Math.round((score / (indexes.length * 3)) * 100),
      level: checkLevel(score),
    };
  });
  const recommended = CHECK_QUESTIONS.map((question, questionIndex) => ({
    lessonId: question.lessonId,
    questionIndex,
    score: answers[questionIndex] ?? 0,
  }))
    .sort((a, b) => a.score - b.score || a.questionIndex - b.questionIndex)
    .slice(0, 3);
  return { answers, dimensions, recommended };
}

/** 三问画像的亮点与短板：最高/最低维度（同分按维度顺序），全平时 even 为 true */
export function checkHighlights(dimensions: readonly CheckDimensionScore[]): {
  best: CheckDimensionScore;
  weakest: CheckDimensionScore;
  even: boolean;
} {
  if (dimensions.length === 0) throw new Error('checkHighlights 需要至少一个维度');
  let best = dimensions[0]!;
  let weakest = dimensions[0]!;
  for (const dim of dimensions) {
    if (dim.percent > best.percent) best = dim;
    if (dim.percent < weakest.percent) weakest = dim;
  }
  return { best, weakest, even: best.percent === weakest.percent };
}

export interface CheckStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 一次体检记录：九题答案 + 完成时间（0 表示旧版本仅存答案数组、无时间） */
export interface CheckRecord {
  answers: number[];
  at: number;
}

const CHECK_KEY = 'note.learn.check';

function defaultStorage(): CheckStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/** 只接受完整的九题答案（整数 0–3），否则视为未测 */
export function normalizeCheckAnswers(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== CHECK_QUESTIONS.length) return null;
  const out: number[] = [];
  for (const item of raw) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item > 3) return null;
    out.push(item);
  }
  return out;
}

/** 兼容旧格式（纯答案数组）与新格式（{ answers, at }） */
export function normalizeCheckRecord(raw: unknown): CheckRecord | null {
  if (Array.isArray(raw)) {
    const answers = normalizeCheckAnswers(raw);
    return answers ? { answers, at: 0 } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const answers = normalizeCheckAnswers(obj.answers);
  if (!answers) return null;
  const at = typeof obj.at === 'number' && Number.isFinite(obj.at) && obj.at > 0 ? obj.at : 0;
  return { answers, at };
}

export function readCheckRecord(storage: CheckStorage | null = defaultStorage()): CheckRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CHECK_KEY);
    if (!raw) return null;
    return normalizeCheckRecord(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveCheckRecord(
  answers: readonly number[],
  at: number = Date.now(),
  storage: CheckStorage | null = defaultStorage(),
): void {
  const valid = normalizeCheckAnswers([...answers]);
  if (!storage || !valid) return;
  const safeAt = Number.isFinite(at) && at > 0 ? Math.round(at) : 0;
  try {
    storage.setItem(CHECK_KEY, JSON.stringify({ answers: valid, at: safeAt }));
  } catch {
    // 本地存储不可用时静默降级：结果仍留在当前会话
  }
}

export function readCheckAnswers(storage: CheckStorage | null = defaultStorage()): number[] | null {
  return readCheckRecord(storage)?.answers ?? null;
}

export function saveCheckAnswers(answers: readonly number[], storage: CheckStorage | null = defaultStorage()): void {
  saveCheckRecord(answers, Date.now(), storage);
}

export function clearCheckAnswers(storage: CheckStorage | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(CHECK_KEY);
  } catch {
    // 忽略
  }
}
