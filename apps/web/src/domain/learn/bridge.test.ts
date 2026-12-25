import { describe, expect, it } from 'vitest';
import type { NoteView } from '../notes/view.ts';
import {
  bridgeSnippet,
  countBridgeMatches,
  lessonProfileText,
  pickBridgeNotes,
  plainSnippet,
  scoreBridge,
  splitHighlights,
} from './bridge.ts';
import { getLesson } from './lessons.ts';

function note(id: string, content: string, createdAt = 1, deletedAt: number | null = null): NoteView {
  return { id, content, createdAt, pinned: false, deletedAt, conflictOf: null, attachmentIds: [] };
}

describe('回到你的笔记：关键词桥接', () => {
  it('按命中的不同关键词数量评分，大小写不敏感、去重', () => {
    expect(scoreBridge('今天用 ICAP 框架复盘了笔记：先建构，再找人讨论。', ['icap', '建构', '讨论', '讨论', '迁移'])).toEqual({
      score: 3,
      matched: ['icap', '建构', '讨论'],
    });
    expect(scoreBridge('无关内容', ['迁移', '反馈'])).toEqual({ score: 0, matched: [] });
    expect(scoreBridge('', ['迁移'])).toEqual({ score: 0, matched: [] });
  });

  it('取最相关的三条：分数优先、同分取更新的，忽略已删除与不相关笔记', () => {
    const notes = [
      note('a', '练习需要反馈', 100),
      note('b', '刻意练习：反馈、目标、舒适区', 50),
      note('c', '反馈和复盘', 200),
      note('d', '关于反馈的旧笔记', 300, 123),
      note('e', '完全无关', 400),
      note('f', '只提到一次练习', 150),
    ];
    const keywords = ['刻意练习', '反馈', '目标', '舒适区', '复盘', '练习'];
    const hits = pickBridgeNotes(notes, keywords, 3);
    expect(hits.map((h) => h.note.id)).toEqual(['b', 'c', 'a']);
    expect(hits[0]?.matched).toEqual(['刻意练习', '反馈', '目标', '舒适区', '练习']);
    expect(pickBridgeNotes(notes, [], 3)).toEqual([]);
    expect(pickBridgeNotes(notes, ['反馈'], 0)).toEqual([]);
  });

  it('统计全部相关笔记数（含被 top 3 截掉的与已删除的区分）', () => {
    const notes = [
      note('a', '练习需要反馈'),
      note('b', '反馈'),
      note('c', '反馈和复盘'),
      note('d', '关于反馈的旧笔记', 1, 123),
      note('e', '无关'),
    ];
    expect(countBridgeMatches(notes, ['反馈', '复盘'])).toBe(3);
    expect(countBridgeMatches(notes, [])).toBe(0);
    expect(countBridgeMatches(notes, ['不存在'])).toBe(0);
  });

  it('纯文本片段：去掉标签与富文本标记、压缩空白、超长截断', () => {
    expect(plainSnippet('#读书 今天读完了**《卡片笔记写作法》**：\n\n记下来只是开始。')).toBe(
      '今天读完了《卡片笔记写作法》： 记下来只是开始。',
    );
    const long = plainSnippet('一二三四五六七八九十'.repeat(10), 12);
    expect([...long]).toHaveLength(12);
    expect(long.endsWith('…')).toBe(true);
  });

  it('桥接片段：关键词在长笔记后段时把命中词留在窗口里', () => {
    const content = `${'前'.repeat(80)}刻意练习${'后'.repeat(80)}`;
    const snippet = bridgeSnippet(content, ['刻意练习'], 40);
    expect(snippet).toContain('刻意练习');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect([...snippet].length).toBeLessThanOrEqual(40);

    // 关键词靠前或没有命中：退回从开头截断
    expect(bridgeSnippet(`刻意练习${'后'.repeat(120)}`, ['刻意练习'], 30)).toBe(`刻意练习${'后'.repeat(25)}…`);
    expect(bridgeSnippet(`开头${'后'.repeat(120)}`, ['迁移'], 20)).toBe(`开头${'后'.repeat(17)}…`);
    // 短笔记原样返回
    expect(bridgeSnippet('#学习 用 ICAP 复盘', ['ICAP'], 40)).toBe('用 ICAP 复盘');
    // 关键词靠近尾部时窗口贴齐结尾，不出现多余省略号
    const tail = `${'前'.repeat(80)}反馈`;
    const tailSnippet = bridgeSnippet(tail, ['反馈'], 20);
    expect(tailSnippet.startsWith('…')).toBe(true);
    expect(tailSnippet.endsWith('反馈')).toBe(true);
    expect([...tailSnippet].length).toBeLessThanOrEqual(20);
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

  it('语义召回：没命中关键词但主题相近的笔记能进桥接，不相关的不会；不传画像时保持旧行为', () => {
    const lesson = getLesson('load')!;
    const profile = lessonProfileText(lesson);
    const notes = [
      note('sem', '大脑能容纳的信息带宽很窄，减少无关的负担才能把余地留给真正要学的东西。', 100),
      note('kw', '整理一下桌面，把文具和工具收好。', 50),
      note('unrelated', '今天天气很好，楼下新开了一家面馆，牛肉面味道不错，排队的人很多。', 200),
    ];
    const hits = pickBridgeNotes(notes, lesson.bridgeKeywords, 3, profile);
    expect(hits.map((h) => h.note.id).sort()).toEqual(['kw', 'sem']);
    const semHit = hits.find((h) => h.note.id === 'sem')!;
    expect(semHit.matched).toEqual([]);
    expect(semHit.similarity).toBeGreaterThanOrEqual(0.12);
    expect(hits.find((h) => h.note.id === 'kw')?.matched).toContain('整理');
    expect(countBridgeMatches(notes, lesson.bridgeKeywords, profile)).toBe(2);
    // 不传画像文本时仍为旧的关键词匹配
    expect(pickBridgeNotes(notes, lesson.bridgeKeywords, 3).map((h) => h.note.id)).toEqual(['kw']);
    // 无关键词也无画像时返回空
    expect(pickBridgeNotes(notes, [], 3)).toEqual([]);
    expect(countBridgeMatches(notes, [])).toBe(0);
  });
});
