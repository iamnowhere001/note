import { describe, expect, it } from 'vitest';
import {
  LLM_PLAYGROUND_COPY as LG,
  llmClockText,
  llmDebugOutcomeText,
  llmDebugTokensText,
  llmElapsedText,
  llmNoteExcerpt,
  llmPlayCustomCount,
  llmPlayLiveText,
  llmPlayMapContext,
  llmPlayPairContext,
  llmPlayStatusText,
  llmPlayWeekContext,
  llmPlaygroundCopyText,
  llmPromptSizeText,
  llmTokensLine,
} from './llmPlaygroundCopy.ts';
import { LLM_TASK_DISPLAY } from './llmTaskCopy.ts';

describe('校样台文案与格式化', () => {
  it('耗时：不足一秒显示毫秒（至少 1），一秒起显示一位小数秒', () => {
    expect(llmElapsedText(0)).toBe('1 毫秒');
    expect(llmElapsedText(480.4)).toBe('480 毫秒');
    expect(llmElapsedText(999)).toBe('999 毫秒');
    expect(llmElapsedText(1000)).toBe('1.0 秒');
    expect(llmElapsedText(1420)).toBe('1.4 秒');
  });

  it('提示词字数与运行状态字', () => {
    expect(llmPromptSizeText(0)).toBe('约 0 字');
    expect(llmPromptSizeText(612.4)).toBe('约 612 字');
    expect(llmPlayStatusText('idle')).toBe(LG.playStatusIdle);
    expect(llmPlayStatusText('running')).toBe(LG.playStatusRunning);
    expect(llmPlayStatusText('ok', 1420)).toBe('完成 · 1.4 秒');
    expect(llmPlayStatusText('silence', 500)).toBe('沉默 · 500 毫秒');
    expect(llmPlayStatusText('error', 2500)).toBe('未完成 · 2.5 秒');
  });

  it('tokens 行：输入输出优先，只有 total 用「共」，没有返回 null', () => {
    expect(llmTokensLine()).toBeNull();
    expect(llmTokensLine({})).toBeNull();
    expect(llmTokensLine({ promptTokens: 320, completionTokens: 48 })).toBe('输入 320 · 输出 48 tokens');
    expect(llmTokensLine({ promptTokens: 320, completionTokens: 48, totalTokens: 368 })).toBe(
      '输入 320 · 输出 48 tokens',
    );
    expect(llmTokensLine({ totalTokens: 368 })).toBe('共 368 tokens');
  });

  it('调试记录的结果字与 tokens 字', () => {
    expect(llmDebugOutcomeText('ok', 'mock-model')).toBe('mock-model');
    expect(llmDebugOutcomeText('ok', '  ')).toBe(LG.playHistoryModelFallback);
    expect(llmDebugOutcomeText('silence', 'mock-model')).toBe(LG.playHistorySilence);
    expect(llmDebugOutcomeText('error', null)).toBe(LG.playHistoryError);
    expect(llmDebugTokensText(148)).toBe('148 tokens');
    expect(llmDebugTokensText(undefined)).toBeNull();
  });

  it('时间与笔记摘录：去 Markdown 符号、压空白、超长截断', () => {
    const at = new Date(2026, 11, 26, 9, 5, 0).getTime();
    expect(llmClockText(at)).toBe('09:05');
    expect(llmNoteExcerpt('**本地优先** 意味着\n先落库', 30)).toBe('本地优先 意味着 先落库');
    expect(llmNoteExcerpt('一二三四五六七八九十', 5)).toBe('一二三四…');
  });

  it('素材与上下文摘要', () => {
    expect(llmPlayCustomCount(12)).toBe('12 / 500');
    expect(llmPlayWeekContext(3, 3)).toBe('本周 3 条笔记，会取 3 条片段');
    expect(llmPlayMapContext(12, 4)).toBe('12 条笔记汇成 4 片高地');
    expect(llmPlayPairContext('重读旧笔记时，才发现很多想法早就写过。')).toBe(
      '对读：重读旧笔记时，才发现很多想法早就写过。',
    );
    expect(llmPlayLiveText(1420)).toBe('已返回（1.4 秒）');
  });

  it('复制纯文本：批注只给正文；地图解读给解读 + 高地改名', () => {
    expect(llmPlaygroundCopyText({ kind: 'annotation', text: '愿意回头看才算数。' })).toBe(
      '愿意回头看才算数。',
    );
    expect(
      llmPlaygroundCopyText({
        kind: 'map',
        reading: '你这周在反复打磨本地优先。',
        names: [
          { from: '卡片', to: '留白' },
          { from: '地图', to: '地形' },
        ],
      }),
    ).toBe('你这周在反复打磨本地优先。\n卡片 → 留白\n地图 → 地形');
    expect(llmPlaygroundCopyText({ kind: 'map', reading: '', names: [{ from: '卡片', to: '留白' }] })).toBe(
      '卡片 → 留白',
    );
  });

  it('注册表里的每个任务都有展示名与层级标签', () => {
    expect(Object.keys(LLM_TASK_DISPLAY).sort()).toEqual(
      ['annotation.pair', 'annotation.single', 'annotation.weekly', 'map.insight', 'doc.selection', 'doc.digest', 'doc.qa', 'doc.polish', 'related.pick', 'tag.suggest', 'weekly.page'].sort(),
    );
    for (const id of ['annotation.single', 'annotation.pair', 'annotation.weekly', 'map.insight'] as const) {
      const display = LLM_TASK_DISPLAY[id];
      expect(display.label.length).toBeGreaterThan(0);
      expect(display.layerLabel.length).toBeGreaterThan(0);
      expect(display.layerClass).toMatch(/^is-/);
    }
    expect(LLM_TASK_DISPLAY['map.insight'].layer).toBe('insight');
  });
});