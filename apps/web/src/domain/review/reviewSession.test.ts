import { describe, expect, it } from 'vitest';
import { buildReviewReply, reviewAgeDays, reviewEmptyInfo, summarizeReview } from './reviewSession.ts';

const NOW = new Date(2026, 11, 21, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('回顾舞台的纯视图计算（M14-01）', () => {
  it('笔记年龄按整天向下取整，未来时间按 0', () => {
    expect(reviewAgeDays(NOW, NOW)).toBe(0);
    expect(reviewAgeDays(NOW - 7 * DAY, NOW)).toBe(7);
    expect(reviewAgeDays(NOW - 7 * DAY + 60_000, NOW)).toBe(6);
    expect(reviewAgeDays(NOW + 5 * DAY, NOW)).toBe(0);
  });

  it('汇总条数、正文字数与最早天数；富文本标记不计入字数', () => {
    const summary = summarizeReview(
      [
        { content: '**加粗**正文', createdAt: NOW - 10 * DAY },
        { content: '普通笔记', createdAt: NOW - 30 * DAY },
      ],
      NOW,
    );
    expect(summary.count).toBe(2);
    expect(summary.chars).toBe(8);
    expect(summary.oldestDays).toBe(30);
  });

  it('标签汇总：每条笔记内去重，按出现次数倒序、同次数按名称升序', () => {
    const summary = summarizeReview(
      [
        { content: '#读书 #生活 一 #读书', createdAt: NOW - 10 * DAY },
        { content: '#读书 二', createdAt: NOW - 12 * DAY },
        { content: '#产品 三', createdAt: NOW - 20 * DAY },
      ],
      NOW,
    );
    expect(summary.tags).toEqual([
      { key: '读书', name: '读书', count: 2 },
      { key: '产品', name: '产品', count: 1 },
      { key: '生活', name: '生活', count: 1 },
    ]);
  });

  it('空列表汇总为零值，不产生标签', () => {
    expect(summarizeReview([], NOW)).toEqual({ count: 0, chars: 0, oldestDays: 0, tags: [] });
  });

  it('写一句回应：回应正文 + 原卡 @提及（去标签摘要），空白回应返回空串', () => {
    const note = { id: 'note-1', content: '#读书 **卡片笔记写作法** 让笔记之间产生联系。' };
    expect(buildReviewReply(note, '  现在才明白，联系要在写的时候发生。  ')).toBe(
      '现在才明白，联系要在写的时候发生。\n\n@[卡片笔记写作法 让笔记之间产生联…](note:note-1)',
    );
    expect(buildReviewReply(note, '   ')).toBe('');
  });

  it('写一句回应：摘要过长会截断，只有标签的原卡用省略号兜底', () => {
    const long = { id: 'n2', content: `#读书 ${'很长的正文'.repeat(10)}` };
    const reply = buildReviewReply(long, '回应');
    expect(reply).toContain('@[很长的正文很长的正文很长的正文很…](note:n2)');
    expect(buildReviewReply({ id: 'n3', content: '#读书 #工作' }, '回应')).toBe('回应\n\n@[…](note:n3)');
  });

  it('空态等待：范围内无笔记返回 null；最早一条未满年龄给向上取整的等待天数；已满足返回 null', () => {
    expect(reviewEmptyInfo([], 7, NOW)).toEqual({ total: 0, waitDays: null });
    expect(reviewEmptyInfo([{ createdAt: NOW - 6 * DAY }, { createdAt: NOW - 1 * DAY }], 7, NOW)).toEqual({ total: 2, waitDays: 1 });
    expect(reviewEmptyInfo([{ createdAt: NOW - 6.5 * DAY }], 7, NOW)).toEqual({ total: 1, waitDays: 1 });
    expect(reviewEmptyInfo([{ createdAt: NOW - 5 * DAY }], 7, NOW)).toEqual({ total: 1, waitDays: 2 });
    expect(reviewEmptyInfo([{ createdAt: NOW + DAY }], 7, NOW)).toEqual({ total: 1, waitDays: 7 });
    expect(reviewEmptyInfo([{ createdAt: NOW - 10 * DAY }], 7, NOW)).toEqual({ total: 1, waitDays: null });
  });
});