import { describe, expect, it } from 'vitest';
import {
  CHECK_DIMENSIONS,
  CHECK_QUESTIONS,
  checkLevel,
  clearCheckAnswers,
  normalizeCheckAnswers,
  readCheckAnswers,
  saveCheckAnswers,
  scoreCheck,
  type CheckStorage,
} from './check.ts';

function memoryStorage(initial: Record<string, string> = {}): CheckStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('学习体检评分', () => {
  it('全选最低档：三问都是 0%、刚起步，推荐前三讲按课程顺序', () => {
    const result = scoreCheck(Array(9).fill(0));
    expect(result.dimensions.map((d) => [d.id, d.score, d.percent, d.level])).toEqual([
      ['what', 0, 0, '刚起步'],
      ['choose', 0, 0, '刚起步'],
      ['how', 0, 0, '刚起步'],
    ]);
    expect(result.recommended.map((r) => r.lessonId)).toEqual(['schema', 'tacit', 'difficulty']);
    expect(result.recommended.map((r) => r.questionIndex)).toEqual([0, 1, 2]);
  });

  it('全选最高档：三问都是 100%、已成形', () => {
    const result = scoreCheck(Array(9).fill(3));
    expect(result.dimensions.map((d) => d.percent)).toEqual([100, 100, 100]);
    expect(result.dimensions.map((d) => d.level)).toEqual(['已成形', '已成形', '已成形']);
    expect(result.recommended.map((r) => r.lessonId)).toEqual(['schema', 'tacit', 'difficulty']);
  });

  it('按维度求和并四舍五入百分比，推荐得分最低的三讲', () => {
    // what: 3+2+1=6, choose: 0+0+0=0, how: 2+2+2=6
    const result = scoreCheck([3, 2, 1, 0, 0, 0, 2, 2, 2]);
    expect(result.dimensions.map((d) => [d.score, d.percent, d.level])).toEqual([
      [6, 67, '在路上'],
      [0, 0, '刚起步'],
      [6, 67, '在路上'],
    ]);
    expect(result.recommended.map((r) => r.lessonId)).toEqual(['research', 'autonomy', 'transfer']);
    expect(result.recommended.map((r) => r.score)).toEqual([0, 0, 0]);
  });

  it('同分时按课程顺序取前三讲，非法答案按 0 处理', () => {
    const result = scoreCheck([2, 2, 2, 2, 2, 2, 2, 2, 0]);
    expect(result.recommended.map((r) => r.lessonId)).toEqual(['deliberate', 'schema', 'tacit']);
    const dirty = scoreCheck([9, -1, 1.5, Number.NaN, 2, 2, 2, 2, 2]);
    expect(dirty.answers).toEqual([3, 0, 0, 0, 2, 2, 2, 2, 2]);
  });

  it('档位阈值：0–3 刚起步、4–6 在路上、7–9 已成形', () => {
    expect(checkLevel(0)).toBe('刚起步');
    expect(checkLevel(3)).toBe('刚起步');
    expect(checkLevel(4)).toBe('在路上');
    expect(checkLevel(6)).toBe('在路上');
    expect(checkLevel(7)).toBe('已成形');
    expect(checkLevel(9)).toBe('已成形');
    expect(CHECK_DIMENSIONS.map((d) => d.id)).toEqual(['what', 'choose', 'how']);
  });
});

describe('学习体检本地保存', () => {
  it('只接受完整九题且每题 0–3 的整数', () => {
    expect(normalizeCheckAnswers([0, 1, 2, 3, 0, 1, 2, 3, 0])).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0]);
    expect(normalizeCheckAnswers([0, 1, 2])).toBeNull();
    expect(normalizeCheckAnswers([0, 1, 2, 3, 0, 1, 2, 3, 4])).toBeNull();
    expect(normalizeCheckAnswers([0, 1, 2, 3, 0, 1, 2, 3, 1.5])).toBeNull();
    expect(normalizeCheckAnswers('nope')).toBeNull();
    expect(normalizeCheckAnswers(null)).toBeNull();
  });

  it('保存、读取、清除；损坏数据回落未测', () => {
    const storage = memoryStorage();
    const answers = [3, 2, 1, 0, 1, 2, 3, 2, 1];
    saveCheckAnswers(answers, storage);
    expect(readCheckAnswers(storage)).toEqual(answers);
    clearCheckAnswers(storage);
    expect(readCheckAnswers(storage)).toBeNull();
    expect(readCheckAnswers(memoryStorage({ 'note.learn.check': '{bad json' }))).toBeNull();
    expect(readCheckAnswers(null)).toBeNull();
    expect(CHECK_QUESTIONS).toHaveLength(9);
  });

  it('非法答案不写入存储', () => {
    const storage = memoryStorage();
    saveCheckAnswers([1, 2], storage);
    expect(storage.data.size).toBe(0);
  });
});
