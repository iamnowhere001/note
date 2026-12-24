import { describe, expect, it } from 'vitest';
import { localGuideLines, type GuideInput } from './guide.ts';

function input(extra: Partial<GuideInput> = {}): GuideInput {
  return {
    noteId: 'n1',
    content: '今天的笔记正文',
    ageDays: 3,
    sharedClues: [],
    sharedTags: [],
    prevContent: null,
    ...extra,
  };
}

describe('沿途一问：本机确定性提示（M41-01 / ADR-0027）', () => {
  it('同输入同输出，最多 4 条；共享线索与标签排在最前', () => {
    const lines = localGuideLines(input({ sharedClues: ['上下文'], sharedTags: ['产品'] }));
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.length).toBeLessThanOrEqual(4);
    expect(lines[0]).toMatchObject({ id: 'local-0' });
    expect(lines[0]!.text).toContain('上下文');
    expect(lines[1]!.text).toContain('#产品');
    expect(localGuideLines(input({ sharedClues: ['上下文'], sharedTags: ['产品'] }))).toEqual(lines);
  });

  it('按笔记特征给不同角度：问句、旧笔记、短笔记、数字、有上一条', () => {
    const question = localGuideLines(input({ content: '为什么旧笔记总在需要时找不到？' }));
    expect(question.some((l) => l.text.includes('有答案了吗'))).toBe(true);
    const old = localGuideLines(input({ ageDays: 200 }));
    expect(old[0]!.text).toContain('200 天');
    const short = localGuideLines(input({ content: '短句' }));
    expect(short.some((l) => l.text.includes('展开三句'))).toBe(true);
    const num = localGuideLines(input({ content: '这个月的留存率是 31.5%，比上月高', ageDays: 2, sharedClues: ['留存'] }));
    expect(num.some((l) => l.text.includes('数字'))).toBe(true);
    const pair = localGuideLines(input({ prevContent: '上一条笔记的正文内容' }));
    expect(pair.some((l) => l.text.includes('前后两条'))).toBe(true);
  });

  it('没有其他特征时用默认问句兜底，且不同笔记 id 轮换起始句', () => {
    const a = localGuideLines(input({ noteId: 'card-a', content: '一段足够长的正文内容，超过二十四个字，用来避开短笔记与数字提示。' }));
    const b = localGuideLines(input({ noteId: 'card-b', content: '一段足够长的正文内容，超过二十四个字，用来避开短笔记与数字提示。' }));
    expect(a).toHaveLength(4);
    expect(b).toHaveLength(4);
    expect(a[0]!.text).not.toBe(b[0]!.text);
  });
});