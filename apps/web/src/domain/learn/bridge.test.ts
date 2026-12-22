import { describe, expect, it } from 'vitest';
import type { NoteView } from '../notes/view.ts';
import { pickBridgeNotes, plainSnippet, scoreBridge, splitHighlights } from './bridge.ts';

function note(id: string, content: string, createdAt = 1, deletedAt: number | null = null): NoteView {
  return { id, content, createdAt, pinned: false, deletedAt, conflictOf: null, attachmentIds: [] };
}

describe('回到你的卡片：关键词桥接', () => {
  it('按命中的不同关键词数量评分，大小写不敏感、去重', () => {
    expect(scoreBridge('今天用 ICAP 框架复盘了笔记：先建构，再找人讨论。', ['icap', '建构', '讨论', '讨论', '迁移'])).toEqual({
      score: 3,
      matched: ['icap', '建构', '讨论'],
    });
    expect(scoreBridge('无关内容', ['迁移', '反馈'])).toEqual({ score: 0, matched: [] });
    expect(scoreBridge('', ['迁移'])).toEqual({ score: 0, matched: [] });
  });

  it('取最相关的三张：分数优先、同分取更新的，忽略已删除与不相关卡片', () => {
    const notes = [
      note('a', '练习需要反馈', 100),
      note('b', '刻意练习：反馈、目标、舒适区', 50),
      note('c', '反馈和复盘', 200),
      note('d', '关于反馈的旧卡片', 300, 123),
      note('e', '完全无关', 400),
      note('f', '只提到一次练习', 150),
    ];
    const hits = pickBridgeNotes(notes, ['刻意练习', '反馈', '目标', '舒适区', '复盘', '练习'], 3);
    expect(hits.map((h) => h.note.id)).toEqual(['b', 'c', 'a']);
    expect(hits[0]?.matched).toEqual(['刻意练习', '反馈', '目标', '舒适区', '练习']);
    expect(pickBridgeNotes(notes, [], 3)).toEqual([]);
    expect(pickBridgeNotes(notes, ['反馈'], 0)).toEqual([]);
  });

  it('纯文本片段：去掉标签与富文本标记、压缩空白、超长截断', () => {
    expect(plainSnippet('#读书 今天读完了**《卡片笔记写作法》**：\n\n记下来只是开始。')).toBe(
      '今天读完了《卡片笔记写作法》： 记下来只是开始。',
    );
    const long = plainSnippet('一二三四五六七八九十'.repeat(10), 12);
    expect([...long]).toHaveLength(12);
    expect(long.endsWith('…')).toBe(true);
  });

  it('高亮片段：长词优先、大小写不敏感、无命中时原样返回', () => {
    expect(splitHighlights('刻意练习不是重复练习，而是拿反馈。', ['练习', '刻意练习', '反馈'])).toEqual([
      { text: '刻意练习', hit: true },
      { text: '不是重复', hit: false },
      { text: '练习', hit: true },
      { text: '，而是拿', hit: false },
      { text: '反馈', hit: true },
      { text: '。', hit: false },
    ]);
    expect(splitHighlights('用 icap 记笔记', ['ICAP'])).toEqual([
      { text: '用 ', hit: false },
      { text: 'icap', hit: true },
      { text: ' 记笔记', hit: false },
    ]);
    expect(splitHighlights('没有命中', ['迁移'])).toEqual([{ text: '没有命中', hit: false }]);
    expect(splitHighlights('', ['迁移'])).toEqual([]);
  });
});
