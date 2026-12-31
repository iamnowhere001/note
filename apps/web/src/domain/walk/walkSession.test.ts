import { describe, expect, it } from 'vitest';
import {
  clearWalkSession,
  loadRecentWalk,
  parseWalkSession,
  parseWalkMode,
  pushRecentId,
  readWalkMode,
  readWalkSession,
  saveRecentWalk,
  WALK_MODE_KEY,
  WALK_RECENT_KEY,
  WALK_RECENT_LIMIT,
  WALK_SESSION_KEY,
  writeWalkMode,
  writeWalkSession,
  type WalkSessionState,
  type WalkStorage,
} from './walkSession.ts';
import { startStep, traceStep } from './walk.ts';

function memStorage(initial: Record<string, string> = {}): WalkStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const session: WalkSessionState = {
  mode: 'trace',
  trail: [startStep('a'), traceStep('a', { id: 'b', score: 0.42, percent: 42, sharedTags: ['读书'], clues: ['认知'] })],
  usedEdges: ['a>b'],
};

describe('随机漫步：会话与偏好持久化（M41-01）', () => {
  it('步法默认循迹，写入后读回；坏值与存储异常回退循迹', () => {
    const s = memStorage();
    expect(readWalkMode(s)).toBe('trace');
    writeWalkMode('drift', s);
    expect(s.data.get(WALK_MODE_KEY)).toBe('drift');
    expect(readWalkMode(s)).toBe('drift');
    expect(parseWalkMode('weird')).toBe('trace');
    expect(parseWalkMode(null)).toBe('trace');
    const broken: WalkStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readWalkMode(broken)).toBe('trace');
    expect(() => writeWalkMode('drift', broken)).not.toThrow();
  });

  it('会话写入 sessionStorage 键并可读回；清空后为 null', () => {
    const s = memStorage();
    writeWalkSession(session, s);
    expect(s.data.has(WALK_SESSION_KEY)).toBe(true);
    expect(readWalkSession(s)).toEqual(session);
    clearWalkSession(s);
    expect(readWalkSession(s)).toBeNull();
  });

  it('损坏或缺字段的会话 JSON 安全回落为 null', () => {
    expect(parseWalkSession(null)).toBeNull();
    expect(parseWalkSession('not-json')).toBeNull();
    expect(parseWalkSession('[]')).toBeNull();
    expect(parseWalkSession('{"trail":"x"}')).toBeNull();
    expect(
      parseWalkSession(
        '{"trail":[{"noteId":"a","via":"trace","fromId":null,"score":null,"sharedTags":[],"clues":[]}]}',
      ),
    ).toBeNull();
    expect(
      parseWalkSession(
        '{"trail":[{"noteId":"a","via":"start","fromId":null,"score":null,"sharedTags":"x","clues":[]}]}',
      ),
    ).toBeNull();
    expect(
      parseWalkSession(
        '{"trail":[{"noteId":"a","via":"weird","fromId":null,"score":null,"sharedTags":[],"clues":[]}]}',
      ),
    ).toBeNull();
  });

  it('缺省字段按默认补齐：mode 缺失按循迹、usedEdges 过滤非法边；旧会话的 scopeTag 被忽略不写回', () => {
    const raw = JSON.stringify({
      trail: [{ noteId: 'a', via: 'start', fromId: null, score: null, sharedTags: [], clues: [] }],
      scopeTag: '读书',
      usedEdges: ['a>b', 'bad', 'c>d'],
    });
    const parsed = parseWalkSession(raw);
    expect(parsed).toEqual({
      mode: 'trace',
      trail: [{ noteId: 'a', via: 'start', fromId: null, score: null, sharedTags: [], clues: [] }],
      usedEdges: ['a>b', 'c>d'],
    });
    expect(parsed && 'scopeTag' in parsed).toBe(false);
  });

  it('最近 20 条沿用 note.random.recent：坏值回落空数组、写入截断到 20 条', () => {
    const s = memStorage({ [WALK_RECENT_KEY]: '{"bad":1}' });
    expect(loadRecentWalk(s)).toEqual([]);
    expect(loadRecentWalk(memStorage({ [WALK_RECENT_KEY]: JSON.stringify(['a', 3, 'b']) }))).toEqual(['a', 'b']);
    const many = Array.from({ length: WALK_RECENT_LIMIT + 5 }, (_, i) => `n${i}`);
    saveRecentWalk(many, s);
    expect(loadRecentWalk(s)).toHaveLength(WALK_RECENT_LIMIT);
    expect(loadRecentWalk(s)[0]).toBe('n5');
    expect(pushRecentId(['a', 'b'], 'a')).toEqual(['b', 'a']);
  });
});
