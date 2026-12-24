/** 学习 · 九讲：三卷 × 三讲的课程索引与查询纯函数（顺序即课程顺序）。 */
import { WHAT_LESSONS } from './lessons-what.ts';
import { CHOOSE_LESSONS } from './lessons-choose.ts';
import { HOW_LESSONS } from './lessons-how.ts';
import type { ChapterId, LearnChapter, LearnLesson } from './types.ts';

export const CHAPTERS: readonly LearnChapter[] = [
  {
    id: 'what',
    ordinal: '卷一',
    name: '什么是学习',
    question: '学习，究竟发生在哪里？',
    blurb: '先看清学习的机制：知识以什么形态住在脑子里，哪些部分说不出来，以及什么样的阻力才值得吃。',
  },
  {
    id: 'choose',
    ordinal: '卷二',
    name: '学习什么',
    question: '什么值得学，为谁而学？',
    blurb: '在答案廉价的时代，学会挑选水源、守住自己的方向盘，并让所学能离开考场。',
  },
  {
    id: 'how',
    ordinal: '卷三',
    name: '如何高效学习',
    question: '怎样用力，才不算白费？',
    blurb: '从工作记忆的窄门，到参与方式的阶梯，再到高手循环：把力气用在真正产生改变的地方。',
  },
];

export const LESSONS: readonly LearnLesson[] = [...WHAT_LESSONS, ...CHOOSE_LESSONS, ...HOW_LESSONS];

/** 从学习模块写下的笔记统一带上的标签（侧栏可按 #学习 找回） */
export const LEARN_TAG = '学习';
/** 标签里不能出现的边界字符（与 core 标签解析一致）：空白、#、括号、引号与中英文标点 */
const TAG_STOP_RE = /[\s#()[\]{}<>（）【】｛｝「」『』《》〈〉"'“”‘’＂＇,，。；;！!？?、…—]/gu;
const TAG_TITLE_MAX = 16;

/** 讲义讲名 → 可用作标签片段的名字（去掉标签边界字符并限长） */
export function lessonTagName(title: string): string {
  return [...title.replace(TAG_STOP_RE, '')].slice(0, TAG_TITLE_MAX).join('');
}

/** 讲义练习卡的标签：学习/<讲名>（如 学习/综合调研、学习/ICAP框架），让练习卡在标签树里可按讲次找回 */
export function lessonTag(title: string): string {
  const name = lessonTagName(title);
  return name.length > 0 ? `${LEARN_TAG}/${name}` : LEARN_TAG;
}

export function getLesson(id: string | null | undefined): LearnLesson | null {
  if (!id) return null;
  return LESSONS.find((lesson) => lesson.id === id) ?? null;
}

export function lessonOrder(id: string): number {
  return LESSONS.findIndex((lesson) => lesson.id === id) + 1;
}

export function chapterOf(id: ChapterId): LearnChapter {
  const chapter = CHAPTERS.find((c) => c.id === id);
  if (!chapter) throw new Error(`未知的学习卷：${id}`);
  return chapter;
}

export function lessonsByChapter(chapter: ChapterId): LearnLesson[] {
  return LESSONS.filter((lesson) => lesson.chapter === chapter);
}

export function lessonNeighbors(id: string): { prev: LearnLesson | null; next: LearnLesson | null } {
  const index = LESSONS.findIndex((lesson) => lesson.id === id);
  if (index < 0) return { prev: null, next: null };
  return {
    prev: LESSONS[index - 1] ?? null,
    next: LESSONS[index + 1] ?? null,
  };
}

/** 下一讲推荐：最近体检的弱项讲次优先（未读 → 未练），其次第一讲未读 / 未练，最后回到第一讲 */
export function suggestLesson(
  read: readonly string[],
  practiced: readonly string[],
  weakLessonIds: readonly string[] = [],
): LearnLesson {
  const weak = weakLessonIds
    .map((id) => getLesson(id))
    .filter((lesson): lesson is LearnLesson => lesson !== null);
  const weakUnread = weak.find((lesson) => !read.includes(lesson.id));
  if (weakUnread) return weakUnread;
  const unread = LESSONS.find((lesson) => !read.includes(lesson.id));
  if (unread) return unread;
  const weakUnpracticed = weak.find((lesson) => !practiced.includes(lesson.id));
  if (weakUnpracticed) return weakUnpracticed;
  const unpracticed = LESSONS.find((lesson) => !practiced.includes(lesson.id));
  return unpracticed ?? LESSONS[0]!;
}
