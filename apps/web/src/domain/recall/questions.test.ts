import { describe, expect, it } from 'vitest';
import {
  QUESTION_LIMIT,
  QUESTIONS_KEY,
  annotationQuestions,
  clearQuestions,
  extractQuestion,
  markQuestionAnswered,
  memoQuestionOf,
  memoQuestions,
  mergeQuestions,
  readQuestions,
  unansweredForNote,
  visibleQuestions,
  weeklyQuestions,
  writeQuestions,
  type QuestionStorage,
} from './questions.ts';

function memStorage(): QuestionStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('问句台账（R8）', () => {
  it('extractQuestion 取最后一句以问号收尾的话；过短、过长或陈述句返回 null', () => {
    expect(extractQuestion('今天学了卡片笔记。为什么旧笔记总想不起来？')).toBe('为什么旧笔记总想不起来？');
    expect(extractQuestion('Why does this matter?')).toBe('Why does this matter?');
    expect(extractQuestion('只是陈述，没有问号。')).toBeNull();
    expect(extractQuestion('问？')).toBeNull();
    expect(extractQuestion(`${'很长'.repeat(50)}？`)).toBeNull();
  });

  it('memoQuestionOf 去富文本标记与标签行；删掉的卡不进台账', () => {
    expect(memoQuestionOf('**记录**的作用是什么？ #笔记')).toBe('记录的作用是什么？');
    expect(memoQuestionOf('#标签\n一句话问出来了吗？')).toBe('一句话问出来了吗？');
    const list = memoQuestions([
      { id: 'a', content: '为什么会这样？', createdAt: 2 },
      { id: 'b', content: '已删除的问句？', createdAt: 1, deletedAt: 1 },
      { id: 'c', content: '普通记录', createdAt: 3 },
    ]);
    expect(list.map((q) => q.noteId)).toEqual(['a']);
    expect(list[0]?.source).toBe('memo');
  });

  it('回应卡里的 @提及 不算新问句：引用的问题标题不会被当成本卡的一问', () => {
    const reply =
      '现在回头看，节奏比工具更要紧。\n\n@[这本书里哪一句最让你意外？](note:33333333-3333-4333-8333-000000000001)';
    expect(memoQuestionOf(reply)).toBeNull();
    const docReply = '写完再回来看。\n\n@[为什么旧笔记想不起来？](doc:abc)';
    expect(memoQuestionOf(docReply)).toBeNull();
    expect(memoQuestionOf('先记一句 @[旧卡](note:n1)，那下一步怎么办？')).toBe('先记一句 ，那下一步怎么办？');
  });

  it('读写与合并：同 id 不重置已回应状态，超上限截断最新，清空回到零', () => {
    const s = memStorage();
    const memo = memoQuestions([{ id: 'a', content: '为什么旧笔记想不起来？', createdAt: 10 }]);
    const ann = annotationQuestions([{ noteId: 'a', text: '要不要写下来？', at: 20 }]);
    const merged = mergeQuestions(memo, ann);
    expect(merged.map((q) => q.source).sort()).toEqual(['annotation', 'memo']);
    const answered = markQuestionAnswered(merged, memo[0]!.id, 30);
    const mergedAgain = mergeQuestions(answered, memo);
    expect(mergedAgain.find((q) => q.id === memo[0]!.id)?.answeredAt).toBe(30);
    expect(unansweredForNote(mergedAgain, 'a')?.source).toBe('annotation');
    writeQuestions(mergedAgain, s);
    expect(readQuestions(s)).toHaveLength(2);
    clearQuestions(s);
    expect(readQuestions(s)).toEqual([]);
    expect(s.data.has(QUESTIONS_KEY)).toBe(false);
  });

  it('weeklyQuestions 把周记的一问记为 weekly 来源：noteId 用周键占位，空白跳过，id 稳定', () => {
    const list = weeklyQuestions([
      { noteId: 'week:2026-12-21', text: ' 这一周为什么总是晚睡？ ', at: 20 },
      { noteId: 'week:2026-12-14', text: '   ', at: 10 },
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      noteId: 'week:2026-12-21',
      text: '这一周为什么总是晚睡？',
      source: 'weekly',
      createdAt: 20,
      answeredAt: null,
    });
    expect(list[0]?.id).toBe(
      weeklyQuestions([{ noteId: 'week:2026-12-21', text: '这一周为什么总是晚睡？', at: 99 }])[0]?.id,
    );
    expect(visibleQuestions(list, false)).toEqual([]);
    expect(visibleQuestions(list, true)).toHaveLength(1);
  });

  it('总开关关闭时可见列表只留卡内问句；坏数据与超上限读回安全', () => {
    const memo = memoQuestions([{ id: 'a', content: '卡内的一问吗？', createdAt: 1 }]);
    const ann = annotationQuestions([{ noteId: 'a', text: '模型问的一问吗？', at: 2 }]);
    const all = mergeQuestions(memo, ann);
    expect(visibleQuestions(all, false).map((q) => q.source)).toEqual(['memo']);
    expect(visibleQuestions(all, true)).toHaveLength(2);
    const s = memStorage();
    s.setItem(QUESTIONS_KEY, '{not json');
    expect(readQuestions(s)).toEqual([]);
    const many = Array.from(
      { length: QUESTION_LIMIT + 5 },
      (_, i) => memoQuestions([{ id: `n${i}`, content: `第 ${i} 条问句吗？`, createdAt: i }])[0]!,
    );
    writeQuestions(many, s);
    const read = readQuestions(s);
    expect(read).toHaveLength(QUESTION_LIMIT);
    expect(read[0]?.createdAt).toBe(QUESTION_LIMIT + 4);
  });
});
