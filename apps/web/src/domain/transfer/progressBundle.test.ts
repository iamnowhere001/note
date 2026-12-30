import { describe, expect, it } from 'vitest';
import { LEARN_DRAFT_PREFIX, LEARN_PROGRESS_KEY } from '../learn/progress.ts';
import { REVIEW_SEEN_KEY } from '../review/reviewPrefs.ts';
import { QUESTIONS_KEY } from '../recall/questions.ts';
import { RECALL_EVENTS_KEY } from '../recall/events.ts';
import { WALK_TRAILS_KEY } from '../walk/trails.ts';
import {
  applyProgressBundle,
  collectProgressBundle,
  parseProgressBundle,
  parseProgressJson,
  progressItemCount,
  type ProgressStorage,
} from './progressBundle.ts';

class MemoryStorage implements ProgressStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function seeded(): MemoryStorage {
  const s = new MemoryStorage();
  s.setItem(LEARN_PROGRESS_KEY, JSON.stringify({ read: ['l1'], practiced: ['l2'] }));
  s.setItem(`${LEARN_DRAFT_PREFIX}l1`, '讲义草稿一');
  s.setItem(REVIEW_SEEN_KEY, JSON.stringify({ n1: ['2026-12-01', '2026-12-20'] }));
  s.setItem(
    QUESTIONS_KEY,
    JSON.stringify([{ noteId: 'n1', text: '为什么会这样呢？', source: 'memo', createdAt: 100, answeredAt: null }]),
  );
  s.setItem(RECALL_EVENTS_KEY, JSON.stringify([{ type: 'review_seen', date: '2026-12-20', at: 1000, noteId: 'n1' }]));
  s.setItem(
    WALK_TRAILS_KEY,
    JSON.stringify([{ endedAt: 2000, mode: 'random', steps: 2, noteIds: ['n1', 'n2'], tags: [] }]),
  );
  s.setItem('note.review.prefs', '{"count":5}');
  s.setItem('note.llm.apiKey', 'sk-secret');
  return s;
}

describe('本机进度打包（progress.json）', () => {
  it('收集六类本机进度且不携带偏好、密钥等无关键', () => {
    const bundle = collectProgressBundle(seeded(), '2026-12-30T00:00:00.000Z');
    expect(bundle.learnProgress).toEqual({ read: ['l1'], practiced: ['l2'] });
    expect(bundle.learnDrafts).toEqual({ [`${LEARN_DRAFT_PREFIX}l1`]: '讲义草稿一' });
    expect(bundle.reviewSeen).toEqual({ n1: ['2026-12-01', '2026-12-20'] });
    expect(bundle.recallQuestions).toHaveLength(1);
    expect(bundle.recallEvents).toEqual([{ type: 'review_seen', date: '2026-12-20', at: 1000, noteId: 'n1' }]);
    expect(bundle.walkTrails).toHaveLength(1);
    expect(progressItemCount(bundle)).toBe(2 + 1 + 1 + 1 + 1 + 1);
    const json = JSON.stringify(bundle);
    expect(json).not.toContain('sk-secret');
    expect(json).not.toContain('note.review.prefs');
  });

  it('解析时拒绝非本应用或坏版本，字段不合法按空值降级', () => {
    expect(parseProgressBundle(null)).toBeNull();
    expect(parseProgressBundle({ app: 'other', schemaVersion: 1 })).toBeNull();
    expect(parseProgressJson('{bad')).toBeNull();
    const parsed = parseProgressJson(
      JSON.stringify({
        app: 'note',
        schemaVersion: 1,
        learnProgress: { read: ['ok', 'ok', 3] },
        recallQuestions: [{ noteId: '', text: 'x' }],
      }),
    );
    expect(parsed?.learnProgress).toEqual({ read: ['ok'], practiced: [] });
    expect(parsed?.recallQuestions).toEqual([]);
  });

  it('覆盖恢复替换进度键且不触碰无关键；包内为空时清空本机进度', () => {
    const storage = seeded();
    const incoming = parseProgressJson(
      JSON.stringify({ app: 'note', schemaVersion: 1, learnProgress: { read: ['l9'] } }),
    )!;
    applyProgressBundle(incoming, 'replace', storage);
    expect(storage.getItem(LEARN_PROGRESS_KEY)).toBe('{"read":["l9"],"practiced":[]}');
    expect(storage.getItem(`${LEARN_DRAFT_PREFIX}l1`)).toBeNull();
    expect(storage.getItem(REVIEW_SEEN_KEY)).toBeNull();
    expect(JSON.parse(storage.getItem(QUESTIONS_KEY) ?? '[]')).toEqual([]);
    expect(storage.getItem('note.review.prefs')).toBe('{"count":5}');
    expect(storage.getItem('note.llm.apiKey')).toBe('sk-secret');
  });

  it('合并导入取并集且已有优先：草稿/回答保留、已看日期合并、事件去重', () => {
    const storage = seeded();
    const bundle = collectProgressBundle(seeded());
    const incoming = {
      ...bundle,
      learnProgress: { read: ['l1', 'l3'], practiced: ['l2'] },
      learnDrafts: { [`${LEARN_DRAFT_PREFIX}l1`]: '包里的草稿', [`${LEARN_DRAFT_PREFIX}l3`]: '新草稿' },
      reviewSeen: { n1: ['2026-12-20', '2026-12-28'], n2: ['2026-12-28'] },
      recallQuestions: [...bundle.recallQuestions, { ...bundle.recallQuestions[0]!, text: '新问题是什么？', id: 'x' }],
      recallEvents: [...bundle.recallEvents, { type: 'walk_done' as const, date: '2026-12-28', at: 3000 }],
      walkTrails: [...bundle.walkTrails, { endedAt: 4000, mode: 'tag', steps: 1, noteIds: ['n3', 'n4'], tags: [] }],
    };
    applyProgressBundle(incoming, 'merge', storage);
    expect(JSON.parse(storage.getItem(LEARN_PROGRESS_KEY)!)).toEqual({ read: ['l1', 'l3'], practiced: ['l2'] });
    expect(storage.getItem(`${LEARN_DRAFT_PREFIX}l1`)).toBe('讲义草稿一');
    expect(storage.getItem(`${LEARN_DRAFT_PREFIX}l3`)).toBe('新草稿');
    expect(JSON.parse(storage.getItem(REVIEW_SEEN_KEY)!)).toEqual({
      n1: ['2026-12-01', '2026-12-20', '2026-12-28'],
      n2: ['2026-12-28'],
    });
    expect(JSON.parse(storage.getItem(RECALL_EVENTS_KEY)!)).toHaveLength(2);
    expect(JSON.parse(storage.getItem(WALK_TRAILS_KEY)!)).toHaveLength(2);
  });
});
