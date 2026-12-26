import { describe, expect, it } from 'vitest';
import {
  LLM_DEBUG_HISTORY_MAX,
  appendDebugRecord,
  debugRecordFromRun,
  usageTotalTokens,
  type LlmDebugRecord,
} from './debugSession.ts';

const META = {
  taskId: 'annotation.single' as const,
  model: 'mock-model',
  elapsedMs: 640,
  promptChars: 120,
  replyChars: 24,
  cached: false,
};

describe('调试记录：只放内存、最新在前、上限 20 条', () => {
  it('tokens 总量优先 total，其次输入 + 输出，都没有返回 undefined', () => {
    expect(usageTotalTokens(undefined)).toBeUndefined();
    expect(usageTotalTokens({})).toBeUndefined();
    expect(usageTotalTokens({ promptTokens: 10, completionTokens: 5 })).toBe(15);
    expect(usageTotalTokens({ promptTokens: 10, completionTokens: 5, totalTokens: 12 })).toBe(12);
    expect(usageTotalTokens({ promptTokens: 10 })).toBeUndefined();
  });

  it('成功运行记为 ok 并带模型名与 tokens，不带错误码', () => {
    const record = debugRecordFromRun(
      'annotation.single',
      {
        ok: true,
        value: { text: '一句批注。', at: 1 },
        meta: { ...META, usage: { promptTokens: 30, completionTokens: 12 } },
      },
      3,
      1000,
    );
    expect(record).toEqual({
      id: 'run-3',
      at: 1000,
      taskId: 'annotation.single',
      outcome: 'ok',
      model: 'mock-model',
      elapsedMs: 640,
      totalTokens: 42,
    });
  });

  it('沉默与失败各记一类，失败带上错误码', () => {
    const silence = debugRecordFromRun(
      'map.insight',
      { ok: true, silence: true, meta: { ...META, taskId: 'map.insight', model: null } },
      4,
      2000,
    );
    expect(silence.outcome).toBe('silence');
    expect(silence.model).toBeNull();
    expect(silence.errorCode).toBeUndefined();

    const failed = debugRecordFromRun(
      'annotation.weekly',
      { ok: false, code: 'network', meta: { ...META, taskId: 'annotation.weekly' } },
      5,
      3000,
    );
    expect(failed.outcome).toBe('error');
    expect(failed.errorCode).toBe('network');
    expect(failed.totalTokens).toBeUndefined();
  });

  it('追加时最新在前，超过上限丢弃最旧', () => {
    expect(LLM_DEBUG_HISTORY_MAX).toBe(20);
    let list: LlmDebugRecord[] = [];
    for (let index = 1; index <= 25; index += 1) {
      list = appendDebugRecord(list, {
        id: `run-${index}`,
        at: index,
        taskId: 'annotation.single',
        outcome: 'ok',
        model: 'mock-model',
        elapsedMs: 10,
      });
    }
    expect(list).toHaveLength(20);
    expect(list[0]!.id).toBe('run-25');
    expect(list[19]!.id).toBe('run-6');
  });
});