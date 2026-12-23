import { describe, expect, it } from 'vitest';
import {
  buildGuidePrompt,
  guideCacheKey,
  localGuideLines,
  readLlmGuide,
  writeLlmGuide,
  type GuideInput,
  type GuideStorage,
} from './guide.ts';

function input(extra: Partial<GuideInput> = {}): GuideInput {
  return {
    noteId: 'n1',
    content: '今天的卡片正文',
    ageDays: 3,
    sharedClues: [],
    sharedTags: [],
    prevContent: null,
    ...extra,
  };
}

function memStorage(initial: Record<string, string> = {}): GuideStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('沿途一问：本机提示与大模型接缝（M41-01）', () => {
  it('同输入同输出，最多 4 条；共享线索与标签排在最前', () => {
    const lines = localGuideLines(input({ sharedClues: ['上下文'], sharedTags: ['产品'] }));
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.length).toBeLessThanOrEqual(4);
    expect(lines[0]).toMatchObject({ source: 'local' });
    expect(lines[0]!.text).toContain('上下文');
    expect(lines[1]!.text).toContain('#产品');
    expect(localGuideLines(input({ sharedClues: ['上下文'], sharedTags: ['产品'] }))).toEqual(lines);
  });

  it('按卡片特征给不同角度：问句、旧卡片、短卡片、数字、有上一张', () => {
    const question = localGuideLines(input({ content: '为什么旧卡片总在需要时找不到？' }));
    expect(question.some((l) => l.text.includes('有答案了吗'))).toBe(true);
    const old = localGuideLines(input({ ageDays: 200 }));
    expect(old[0]!.text).toContain('200 天');
    const short = localGuideLines(input({ content: '短句' }));
    expect(short.some((l) => l.text.includes('展开三句'))).toBe(true);
    const num = localGuideLines(input({ content: '这个月的留存率是 31.5%，比上月高', ageDays: 2, sharedClues: ['留存'] }));
    expect(num.some((l) => l.text.includes('数字'))).toBe(true);
    const pair = localGuideLines(input({ prevContent: '上一张卡片的正文内容' }));
    expect(pair.some((l) => l.text.includes('前后两张'))).toBe(true);
  });

  it('没有其他特征时用默认问句兜底，且不同卡片 id 轮换起始句', () => {
    const a = localGuideLines(input({ noteId: 'card-a', content: '一段足够长的正文内容，超过二十四个字，用来避开短卡片与数字提示。' }));
    const b = localGuideLines(input({ noteId: 'card-b', content: '一段足够长的正文内容，超过二十四个字，用来避开短卡片与数字提示。' }));
    expect(a).toHaveLength(4);
    expect(b).toHaveLength(4);
    expect(a[0]!.text).not.toBe(b[0]!.text);
  });

  it('缓存键随正文变化；只认合法的大模型批注条目，坏值回落为空', () => {
    expect(guideCacheKey('n1', '正文一')).not.toBe(guideCacheKey('n1', '正文二'));
    expect(guideCacheKey('n1', '正文一')).toBe(guideCacheKey('n1', '正文一'));
    const key = guideCacheKey('n1', '正文一');
    const storage = memStorage({ [key]: JSON.stringify({ text: ' 这句能不能反过来写？ ', model: 'demo-llm', at: 1 }) });
    expect(readLlmGuide('n1', '正文一', storage)).toEqual({ id: 'llm', text: '这句能不能反过来写？', source: 'llm', model: 'demo-llm' });
    expect(readLlmGuide('n1', '正文二', storage)).toBeNull();
    expect(readLlmGuide('n1', '正文一', memStorage({ [key]: '{"text":"   "}' }))).toBeNull();
    expect(readLlmGuide('n1', '正文一', memStorage({ [key]: 'not-json' }))).toBeNull();
    expect(readLlmGuide('n1', '正文一', memStorage({ [key]: JSON.stringify({ text: 3 }) }))).toBeNull();
    const broken: GuideStorage = {
      getItem: () => {
        throw new Error('denied');
      },
    };
    expect(readLlmGuide('n1', '正文一', broken)).toBeNull();
  });

  it('写入大模型批注缓存后可原样读回；空内容或超长内容被拒绝写入，存储异常仍返回本次批注', () => {
    const s = memStorage();
    const line = writeLlmGuide('n1', '正文一', { text: ' 这句换个角度呢？ ', model: ' demo-llm ', at: 7 }, s);
    expect(line).toEqual({ id: 'llm', text: '这句换个角度呢？', source: 'llm', model: 'demo-llm' });
    expect(readLlmGuide('n1', '正文一', s)).toEqual(line);
    expect(JSON.parse(s.data.get(guideCacheKey('n1', '正文一')) ?? '{}')).toEqual({ text: '这句换个角度呢？', at: 7, model: 'demo-llm' });
    expect(writeLlmGuide('n1', '正文一', { text: '   ' }, s)).toBeNull();
    expect(writeLlmGuide('n1', '正文一', { text: '长'.repeat(301) }, s)).toBeNull();
    const broken: GuideStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(writeLlmGuide('n1', '正文一', { text: '仍可展示' }, broken)).toEqual({ id: 'llm', text: '仍可展示', source: 'llm' });
  });

  it('大模型请求模板包含卡片、上一张、共享线索与克制约束（本版本不发送）', () => {
    const prompt = buildGuidePrompt(input({ content: '卡片正文', ageDays: 12, prevContent: '上一张正文', sharedClues: ['上下文'], sharedTags: ['产品'] }));
    expect(prompt.system).toContain('一句');
    expect(prompt.user).toContain('卡片正文');
    expect(prompt.user).toContain('上一张正文');
    expect(prompt.user).toContain('「上下文」');
    expect(prompt.user).toContain('#产品');
    expect(prompt.user).toContain('12 天前');
    const bare = buildGuidePrompt(input());
    expect(bare.user).not.toContain('上一张');
  });
});