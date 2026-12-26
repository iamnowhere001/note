import { describe, expect, it } from 'vitest';
import {
  buildTagSuggestPrompt,
  clipTagSuggestNote,
  isTagSuggestEligible,
  markTagSuggestNoticeSeen,
  parseTagSuggestReply,
  suggestableTags,
  tagSuggestNoticeSeen,
  tagSuggestSendSummary,
} from './tagSuggest.ts';

function memStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const EXISTING = ['读书', '卡片笔记', '产品', '本地优先'];

describe('标签建议内核（M104-09）', () => {
  it('已有标签排除笔记里已经写上的、去重并最多 60 个；空笔记或没有可用标签不可发', () => {
    expect(suggestableTags('#读书 记下来只是开始', EXISTING)).toEqual(['卡片笔记', '产品', '本地优先']);
    expect(suggestableTags('正文', ['#产品', '产品', ' 本地优先 ', ''])).toEqual(['产品', '本地优先']);
    const many = Array.from({ length: 80 }, (_, i) => `标签${i}`);
    expect(suggestableTags('正文', many)).toHaveLength(60);
    expect(isTagSuggestEligible({ content: '正文', tags: EXISTING })).toBe(true);
    expect(isTagSuggestEligible({ content: '   ', tags: EXISTING })).toBe(false);
    expect(isTagSuggestEligible({ content: '正文', tags: [] })).toBe(false);
  });

  it('出站只带笔记截断 ≤1200 与最多 60 个已有标签名，标明只当资料且不新造标签', () => {
    const long = `开头${'甲'.repeat(1200)}结尾`;
    const clipped = clipTagSuggestNote(long);
    expect(clipped.length).toBeLessThanOrEqual(1200);
    expect(clipped).toContain('中略');
    expect(clipped).not.toContain('甲'.repeat(801));

    const prompt = buildTagSuggestPrompt({ content: '#读书 正文', tags: EXISTING });
    expect(prompt.user).toContain('<<<');
    expect(prompt.user).toContain('已有标签：卡片笔记、产品、本地优先');
    expect(prompt.user).not.toContain('已有标签：读书');
    expect(prompt.system).toContain('只当资料');
    expect(prompt.system).toContain('不新造标签');
    expect(tagSuggestSendSummary({ content: '#读书 正文', tags: EXISTING }).tags).toBe(3);
  });

  it('输出契约：只收已有标签 1–3 个、去重、接受 # 前缀但回原标签名；新造 / 超量 / 重复 / 非法都拒；「无」为 silence', () => {
    const ok = parseTagSuggestReply('```json\n{"tags":["#卡片笔记"," 产品 "]}\n```', 'mock-model', EXISTING);
    expect(ok).toEqual({ status: 'ok', tags: ['卡片笔记', '产品'], model: 'mock-model' });
    expect(parseTagSuggestReply('{"tags":["新标签"]}', null, EXISTING)).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
    expect(parseTagSuggestReply('{"tags":["卡片笔记","卡片笔记"]}', null, EXISTING)).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
    expect(parseTagSuggestReply('{"tags":["卡片笔记","产品","本地优先","读书"]}', null, EXISTING)).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
    expect(parseTagSuggestReply('{"tags":[]}', null, EXISTING)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(parseTagSuggestReply('随便说点什么', null, EXISTING)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(parseTagSuggestReply('无', null, EXISTING)).toEqual({ status: 'silence' });
    expect(parseTagSuggestReply('', null, EXISTING)).toEqual({ status: 'error', code: 'invalid_output' });
  });

  it('首次发送预览每台设备只拦一次', () => {
    const s = memStorage();
    expect(tagSuggestNoticeSeen(s)).toBe(false);
    markTagSuggestNoticeSeen(s);
    expect(tagSuggestNoticeSeen(s)).toBe(true);
    expect(s.getItem('note.llm.notice.tags.v1')).toBe('1');
  });
});
