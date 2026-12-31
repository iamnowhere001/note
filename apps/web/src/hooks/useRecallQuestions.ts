/**
 * 问句台账状态（M173-06 自 ReviewView 抽出）：卡内问句始终收；模型来源（批注 / 周记）只在总开关开启时读，关掉后不读不显示。
 */
import { useCallback, useEffect, useState } from 'react';
import { readAnnotationQuestions } from '../domain/ai/annotation.ts';
import { readWeeklyQuestions } from '../domain/ai/weeklyQuestions.ts';
import { memoByNotes } from '../domain/notes/derivedCache.ts';
import {
  annotationQuestions,
  markQuestionAnswered,
  memoQuestions,
  mergeQuestions,
  readQuestions,
  weeklyQuestions,
  writeQuestions,
  type MemoLike,
  type RecallQuestion,
} from '../domain/recall/questions.ts';

export interface RecallQuestionsState {
  questions: RecallQuestion[];
  /** 标记某条台账问句已回应并落盘 */
  answer: (id: string, now: number) => void;
}

export function useRecallQuestions(
  notes: readonly MemoLike[],
  llmEnabled: boolean,
  refreshKey = '',
): RecallQuestionsState {
  const [questions, setQuestions] = useState<RecallQuestion[]>(() => readQuestions());

  useEffect(() => {
    // 问句扫描按笔记快照缓存：重复进入回顾页不再逐条重扫（取副本，下面还会拼批注 / 周记问句）
    const incoming = [...memoByNotes(notes, 'questions', () => memoQuestions(notes))];
    if (llmEnabled) {
      incoming.push(...annotationQuestions(readAnnotationQuestions()));
      incoming.push(...weeklyQuestions(readWeeklyQuestions()));
    }
    setQuestions((prev) => {
      const merged = mergeQuestions(prev.length > 0 ? prev : readQuestions(), incoming);
      writeQuestions(merged);
      return merged;
    });
  }, [notes, refreshKey, llmEnabled]);

  const answer = useCallback((id: string, now: number) => {
    setQuestions((prev) => {
      const next = markQuestionAnswered(prev.length > 0 ? prev : readQuestions(), id, now);
      writeQuestions(next);
      return next;
    });
  }, []);

  return { questions, answer };
}
