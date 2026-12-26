/**
 * 本周一页任务描述（M104-10）：从 taskRegistry 拆出，保持单文件行数预算。
 * 只描述任务契约与缓存读写，不联网、不读 React；统一执行在 api/llm.ts 的 runLlmTask。
 */
import type { LlmTaskSpec } from './taskRegistry.ts';
import {
  buildWeeklyPagePrompt,
  parseWeeklyPageReply,
  readWeeklyPage,
  writeWeeklyPage,
  type WeeklyPageInput,
  type WeeklyPageLine,
} from './weeklyPage.ts';

export const weeklyPageSpec: LlmTaskSpec<WeeklyPageInput, WeeklyPageLine> = {
  id: 'weekly.page',
  layer: 'insight',
  timeoutMs: 90_000,
  fastThinking: false,
  buildPrompt: buildWeeklyPagePrompt,
  parse: (raw, model) => {
    const reply = parseWeeklyPageReply(raw, model);
    if (reply.status !== 'ok') return reply;
    return {
      status: 'ok',
      value: {
        keywords: reply.keywords,
        points: reply.points,
        question: reply.question,
        text: reply.text,
        at: Date.now(),
        ...(reply.model ? { model: reply.model } : {}),
      },
    };
  },
  readCache: readWeeklyPage,
  persist: (input, line) =>
    writeWeeklyPage(input, {
      keywords: line.keywords,
      points: line.points,
      question: line.question,
      ...(line.model ? { model: line.model } : {}),
      at: line.at,
    }) ?? line,
  cachedModel: (line) => line.model ?? null,
  valueChars: (line) => line.keywords.join('').length + line.points.join('').length + line.question.length,
};
