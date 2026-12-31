import { describe, expect, it } from 'vitest';
import type { AnnotationStorage } from './annotationStore.ts';
import { WEEKLY_ANNOTATION_CACHE_PREFIX } from './weeklyAnnotation.ts';
import { WEEKLY_PAGE_CACHE_PREFIX } from './weeklyPage.ts';
import { WEEKLY_QUESTION_LIMIT, readWeeklyQuestions, type WeeklyQuestionEntry } from './weeklyQuestions.ts';

function memStorage(): AnnotationStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}

function put(storage: AnnotationStorage & { data: Map<string, string> }, key: string, value: unknown): void {
  storage.setItem?.(key, typeof value === 'string' ? value : JSON.stringify(value));
}

describe('周记里的问句（M173-06）', () => {
  it('扫周记批注缓存：同一周多个哈希取 at 最新的一条，按周去重后按时间倒序', () => {
    const s = memStorage();
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-14.aaa`, {
      question: '上周那件事为什么一直放不下？',
      at: 100,
    });
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-21.old`, {
      question: '旧的那一问还要留着吗？',
      at: 200,
    });
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-21.new`, {
      question: '这一周为什么总是晚睡？',
      at: 300,
    });
    const list = readWeeklyQuestions(s);
    expect(list).toEqual<WeeklyQuestionEntry[]>([
      { noteId: 'week:2026-12-21', text: '这一周为什么总是晚睡？', at: 300 },
      { noteId: 'week:2026-12-14', text: '上周那件事为什么一直放不下？', at: 100 },
    ]);
  });

  it('本周一页缓存同池：同一周比周记批注更新时取一页里的问题，反之保留批注', () => {
    const s = memStorage();
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-14.h1`, {
      question: '批注里更旧的一问？',
      at: 100,
    });
    put(s, `${WEEKLY_PAGE_CACHE_PREFIX}2026-12-14.page`, {
      question: '一页里更新的一问？',
      at: 150,
    });
    put(s, `${WEEKLY_PAGE_CACHE_PREFIX}2026-12-21.page`, {
      question: '一页里更旧的一问？',
      at: 120,
    });
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-21.h2`, {
      question: '批注里更新的一问？',
      at: 220,
    });
    const list = readWeeklyQuestions(s);
    expect(list.map((q) => [q.noteId, q.text])).toEqual([
      ['week:2026-12-21', '批注里更新的一问？'],
      ['week:2026-12-14', '一页里更新的一问？'],
    ]);
  });

  it('坏 JSON、缺 question、空白问题跳过；无键可枚举的存储与空存储返回空', () => {
    const s = memStorage();
    put(s, `${WEEKLY_PAGE_CACHE_PREFIX}2026-12-14.bad`, '{not json');
    put(s, `${WEEKLY_PAGE_CACHE_PREFIX}2026-12-14.missing`, { at: 10 });
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-14.blank`, { question: '   ', at: 10 });
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-14.good`, { question: '留下来的一问？', at: 10 });
    put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-13.nodate`, { question: '没有时间的？' });
    put(s, 'note.annot.v3.x', { text: '单卡批注不算周记' });
    expect(readWeeklyQuestions(s)).toEqual([{ noteId: 'week:2026-12-14', text: '留下来的一问？', at: 10 }]);
    expect(readWeeklyQuestions(null)).toEqual([]);
    expect(readWeeklyQuestions({ getItem: () => null })).toEqual([]);
    const empty = memStorage();
    expect(readWeeklyQuestions(empty)).toEqual([]);
  });

  it(`最多回 ${WEEKLY_QUESTION_LIMIT} 条：超出的更旧周不返回`, () => {
    const s = memStorage();
    const total = WEEKLY_QUESTION_LIMIT + 4;
    for (let i = 0; i < total; i += 1) {
      const day = String(14 + i).padStart(2, '0');
      put(s, `${WEEKLY_ANNOTATION_CACHE_PREFIX}2026-12-${day}.h${i}`, {
        question: `第 ${i} 周的一问是什么？`,
        at: i,
      });
    }
    const list = readWeeklyQuestions(s);
    expect(list).toHaveLength(WEEKLY_QUESTION_LIMIT);
    expect(list[0]?.at).toBe(total - 1);
    expect(list[list.length - 1]?.at).toBe(total - WEEKLY_QUESTION_LIMIT);
  });
});
