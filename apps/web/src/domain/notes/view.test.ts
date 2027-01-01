import { describe, expect, it } from 'vitest';
import { heatLevel, heatmap, heatWeeks, isDateKey } from './heat.ts';
import {
  appendTagIfMissing,
  computeStats,
  dataSummaryOf,
  dateKey,
  dayFolioOf,
  dayLabel,
  filterByTag,
  formatCardTime,
  formatCardTimeCompact,
  formatDateTimeSec,
  formatMonthDayTime,
  groupByDay,
  monthly,
  noteCharCount,
  notesOnDate,
  parseQuery,
  pickRandom,
  searchNotes,
  sideCharStat,
  splitCardTags,
  splitPinned,
  tagCounts,
  type NoteView,
} from './view.ts';

const NOW = new Date(2026, 11, 19, 16, 30, 0).getTime(); // 本地时间 2026-12-19 16:30（周六）
const DAY = 24 * 60 * 60 * 1000;

function note(id: string, over: Partial<NoteView> = {}): NoteView {
  return { id, content: '', createdAt: NOW - 60_000, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [], ...over };
}

describe('时间线分组与置顶', () => {
  it('按本地日期分组：今天 / 昨天 / M月D日 周X；跨年带年份', () => {
    expect(dayLabel(NOW, NOW)).toBe('今天');
    expect(dayLabel(NOW - DAY, NOW)).toBe('昨天');
    expect(dayLabel(new Date(2026, 11, 17, 10, 0).getTime(), NOW)).toBe('12月17日 周四');
    expect(dayLabel(new Date(2025, 11, 17, 10, 0).getTime(), NOW)).toBe('2025年12月17日 周三');
  });

  it('日签字段：今天 / 昨天 / 周几 + 月日，跨年补年份', () => {
    expect(dayFolioOf(NOW, NOW)).toEqual({ month: '12月', day: '19', title: '今天', year: null });
    expect(dayFolioOf(NOW - DAY, NOW)).toEqual({ month: '12月', day: '18', title: '昨天', year: null });
    expect(dayFolioOf(new Date(2026, 11, 17, 10, 0).getTime(), NOW)).toEqual({
      month: '12月',
      day: '17',
      title: '周四',
      year: null,
    });
    expect(dayFolioOf(new Date(2025, 11, 17, 10, 0).getTime(), NOW)).toEqual({
      month: '12月',
      day: '17',
      title: '周三',
      year: '2025',
    });
    const groups = groupByDay([note('a', { createdAt: NOW }), note('b', { createdAt: NOW - 60_000 })], NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.folio?.title).toBe('今天');
  });

  it('置顶笔记只出现在置顶区；已删除笔记不出现在时间线', () => {
    const notes = [
      note('a', { createdAt: NOW - 3 * DAY }),
      note('b', { pinned: true, createdAt: NOW - 2 * DAY }),
      note('c', { deletedAt: NOW - 1000 }),
      note('d', { createdAt: NOW - 1000 }),
    ];
    const { pinned, timeline } = splitPinned(notes);
    expect(pinned.map((n) => n.id)).toEqual(['b']);
    expect(timeline.map((n) => n.id)).toEqual(['d', 'a']);
    const groups = groupByDay(timeline, NOW);
    expect(groups.map((g) => g.label)).toEqual(['今天', '12月16日 周三']);
    expect(groups[0]!.notes.map((n) => n.id)).toEqual(['d']);
  });
});

describe('统计与标签', () => {
  it('统计只算未删除笔记；字数去除空白；记录天数按自然日去重', () => {
    const notes = [
      note('a', { content: '你好 世界\nabcd' }),
      note('b', { content: '第二条', createdAt: NOW - DAY }),
      note('c', { content: '第三条', createdAt: NOW - 2 * DAY }),
      note('d', { content: '已删除', createdAt: NOW - 5 * DAY, deletedAt: NOW }),
    ];
    expect(computeStats(notes)).toEqual({ total: 3, chars: 8 + 3 + 3, days: 3 });
  });

  it('标签计数：同笔记内重复标签只计一次；按次数倒序', () => {
    const notes = [
      note('a', { content: '#读书/认知 第一条 #灵感 #读书/认知' }),
      note('b', { content: '第二条 #读书/认知 #＃不存在' }),
      note('c', { content: '第三条 #灵感' }),
    ];
    const tags = tagCounts(notes);
    expect(tags[0]).toEqual({ key: '读书/认知', name: '读书/认知', count: 2 });
    expect(tags.find((t) => t.key === '灵感')?.count).toBe(2);
  });

  it('标签筛选：精确匹配不含子标签；/* 含自身与子标签', () => {
    const notes = [
      note('a', { content: '#读书' }),
      note('b', { content: '#读书/认知' }),
      note('c', { content: '#读书/认知/方法' }),
      note('d', { content: '#读书笔记' }),
    ];
    expect(filterByTag(notes, '读书').map((n) => n.id)).toEqual(['a']);
    expect(filterByTag(notes, '#读书/*').map((n) => n.id).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('搜索（本地优先）', () => {
  const notes = [
    note('a', { content: '今天 睡眠障碍 又犯了 #健康', createdAt: NOW - 1000 }),
    note('b', { content: '睡眠和障碍是两件事', createdAt: NOW - 2000 }),
    note('c', { content: 'Sleep quality #健康', createdAt: NOW - 3000, pinned: true }),
    note('d', { content: '带图的睡眠笔记', createdAt: NOW - 4 * DAY, attachmentIds: ['11111111-1111-7111-8111-111111111111'] }),
    note('e', { content: '已删除的睡眠笔记', createdAt: NOW - 5000, deletedAt: NOW }),
  ];

  it('解析筛选语法', () => {
    expect(parseQuery('睡眠 #健康/* has:image is:pinned after:2026-12-01 before:2026-12-31')).toEqual({
      terms: ['睡眠'],
      tag: '#健康/*',
      hasImage: true,
      pinnedOnly: true,
      after: new Date(2026, 11, 1).getTime(),
      before: new Date(2026, 11, 31).getTime(),
    });
  });

  it('空查询返回空结果；全文为 AND 子串匹配，不返回已删除笔记', () => {
    expect(searchNotes(notes, '   ')).toEqual([]);
    expect(searchNotes(notes, '睡眠').map((h) => h.note.id)).toEqual(['a', 'b', 'd']);
    expect(searchNotes(notes, '睡眠 障碍').map((h) => h.note.id)).toEqual(['a', 'b']);
    expect(searchNotes(notes, 'sleep').map((h) => h.note.id)).toEqual(['c']);
  });

  it('筛选语法组合：has:image / is:pinned / #标签 / 日期范围', () => {
    expect(searchNotes(notes, 'has:image').map((h) => h.note.id)).toEqual(['d']);
    expect(searchNotes(notes, 'is:pinned').map((h) => h.note.id)).toEqual(['c']);
    expect(searchNotes(notes, '#健康').map((h) => h.note.id)).toEqual(['a', 'c']);
    expect(searchNotes(notes, '睡眠 after:2026-12-16').map((h) => h.note.id)).toEqual(['a', 'b']);
    expect(searchNotes(notes, '睡眠 before:2026-12-15').map((h) => h.note.id)).toEqual(['d']);
  });

  it('相关度：命中次数多者靠前', () => {
    const ns = [note('x', { content: '睡眠 一次', createdAt: NOW }), note('y', { content: '睡眠 睡眠 两次', createdAt: NOW - DAY })];
    expect(searchNotes(ns, '睡眠').map((h) => h.note.id)).toEqual(['y', 'x']);
  });
});

describe('热力图 / 月度 / 随机 / 回顾范围', () => {
  it('热力图 365 格（含今天），档位 0 / 1–2 / 3–4 / 5–7 / 8+', () => {
    const cells = heatmap([note('a', { createdAt: NOW }), note('b', { createdAt: NOW + 1000 })], NOW, 365);
    expect(cells).toHaveLength(365);
    expect(cells[cells.length - 1]).toMatchObject({ count: 2, level: 1 });
    expect(heatLevel(0)).toBe(0);
    expect(heatLevel(2)).toBe(1);
    expect(heatLevel(3)).toBe(2);
    expect(heatLevel(5)).toBe(3);
    expect(heatLevel(8)).toBe(4);
  });

  it('侧栏热力周列：近 12 个自然周（周一起），今天在最后一列对应星期，未来格为空', () => {
    const cells = heatmap([note('a', { createdAt: NOW })], NOW, 365);
    const weeks = heatWeeks(cells, 12);
    expect(weeks).toHaveLength(12);
    for (const w of weeks) expect(w.days).toHaveLength(7);
    // 2026-12-19 是周六：首列从周一 2026-09-28 开始，最后一列第 6 格（索引 5）是今天，周日为未来占位
    expect(weeks[0]?.days[0]?.date).toBe('2026-09-28');
    expect(weeks[11]?.days[5]).toMatchObject({ date: '2026-12-19', count: 1, level: 1 });
    expect(weeks[11]?.days[6]).toBeNull();
    // 月份标签：列内含某月 1 日就标该月（首列 9/28–10/4 含 10 月 1 日）
    expect(weeks.map((w) => w.monthLabel).filter(Boolean)).toEqual(['10月', '11月', '12月']);
    expect(weeks[0]?.monthLabel).toBe('10月');
    expect(weeks[4]?.monthLabel).toBe('11月');
    expect(weeks[9]?.monthLabel).toBe('12月');
  });

  it('按本地创建日期筛选未删除笔记；日期键必须是真实日历日', () => {
    const ns = [
      note('a', { createdAt: NOW }),
      note('b', { createdAt: NOW + 1000 }),
      note('c', { createdAt: NOW - DAY }),
      note('d', { createdAt: NOW, deletedAt: NOW }),
    ];
    expect(notesOnDate(ns, dateKey(NOW)).map((n) => n.id)).toEqual(['a', 'b']);
    expect(notesOnDate(ns, dateKey(NOW - DAY)).map((n) => n.id)).toEqual(['c']);
    expect(notesOnDate(ns, '2026-12-20')).toEqual([]);
    expect(isDateKey('2026-12-19')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('2026-2-3')).toBe(false);
    expect(isDateKey('today')).toBe(false);
  });

  it('侧栏热力周列：无记录补 0 档，空输入返回空数组', () => {
    const weeks = heatWeeks(heatmap([], NOW, 365), 12);
    expect(weeks[11]?.days[5]).toMatchObject({ date: '2026-12-19', count: 0, level: 0 });
    expect(weeks[0]?.days[0]).toMatchObject({ date: '2026-09-28', count: 0, level: 0 });
    expect(heatWeeks([], 12)).toEqual([]);
  });

  it('月度趋势最近 12 个月按日历月聚合', () => {
    const buckets = monthly([note('a', { createdAt: NOW }), note('b', { createdAt: new Date(2026, 11, 1).getTime() })], NOW);
    expect(buckets).toHaveLength(12);
    expect(buckets[11]).toMatchObject({ key: '2026-12', label: '12月', count: 2 });
    expect(buckets[0]?.key).toBe('2026-01');
  });

  it('随机漫步：避开最近 20 条；全部看过时回退到全集', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(pickRandom(items, ['a', 'b'], () => 0)?.id).toBe('c');
    expect(pickRandom(items, ['a', 'b', 'c'], () => 0.99)?.id).toBe('c');
    expect(pickRandom([], [])).toBeNull();
  });
});

describe('笔记元信息与标签页输入（M1-08）', () => {
  it('noteCharCount 去除空白统计字符数', () => {
    expect(noteCharCount('你好 世界\nabcd')).toBe(8);
    expect(noteCharCount('  \n\t ')).toBe(0);
  });

  it('noteCharCount 按码点计数（emoji 算一个字），同一正文重复命中后内容变化仍重算', () => {
    expect(noteCharCount('今天😀好')).toBe(4);
    expect(noteCharCount('今天😀好')).toBe(4);
    expect(noteCharCount('今天😀好呀')).toBe(5);
  });

  it('formatMonthDayTime 同年省略年份，跨年补年份', () => {
    expect(formatMonthDayTime(new Date(2026, 11, 4, 16, 45).getTime(), NOW)).toBe('12月4日 16:45');
    expect(formatMonthDayTime(new Date(2025, 0, 9, 8, 5).getTime(), NOW)).toBe('2025年1月9日 08:05');
  });

  it('appendTagIfMissing 在标签页写笔记时自动补当前标签', () => {
    expect(appendTagIfMissing('帕金森定律', '破局/帕金森定律')).toBe('帕金森定律 #破局/帕金森定律');
    expect(appendTagIfMissing('已经写了 #破局/帕金森定律', '破局/帕金森定律')).toBe('已经写了 #破局/帕金森定律');
    expect(appendTagIfMissing('写了子标签 #破局/帕金森定律/案例', '破局/帕金森定律')).toBe('写了子标签 #破局/帕金森定律/案例');
    expect(appendTagIfMissing('  ', '灵感')).toBe('#灵感');
    expect(appendTagIfMissing('前缀 #灵感笔记', '灵感')).toBe('前缀 #灵感笔记 #灵感');
    expect(appendTagIfMissing('写到一半 #', '灵感')).toBe('写到一半 #灵感');
    expect(appendTagIfMissing('写到一半#', '灵感')).toBe('写到一半# #灵感');
    expect(appendTagIfMissing('#', '灵感')).toBe('#灵感');
  });

  it('searchNotes 的 before 上界按本地次日零点计算（含当天全部笔记、不含次日）', () => {
    const notes = [
      { id: 'd14', content: '睡眠', createdAt: new Date(2026, 11, 14, 23, 59).getTime(), pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
      { id: 'd15', content: '睡眠', createdAt: new Date(2026, 11, 15, 0, 0).getTime(), pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
    ];
    expect(searchNotes(notes, '睡眠 before:2026-12-14').map((h) => h.note.id)).toEqual(['d14']);
  });
});

describe('主页面参考 flomo（M4-06）', () => {
  it('formatCardTime 输出完整日期时间 YYYY-MM-DD HH:mm', () => {
    expect(formatCardTime(new Date(2026, 10, 27, 9, 16).getTime())).toBe('2026-11-27 09:16');
    expect(formatCardTime(new Date(2025, 0, 5, 0, 3).getTime())).toBe('2025-01-05 00:03');
  });

  it('formatCardTimeCompact（Android 卡片）：当天只给时分，同年补月日，跨年保留完整日期', () => {
    const now = new Date(2026, 11, 19, 16, 30).getTime();
    expect(formatCardTimeCompact(new Date(2026, 11, 19, 9, 5).getTime(), now)).toBe('09:05');
    expect(formatCardTimeCompact(new Date(2026, 11, 18, 23, 59).getTime(), now)).toBe('12-18 23:59');
    expect(formatCardTimeCompact(new Date(2026, 0, 5, 0, 3).getTime(), now)).toBe('01-05 00:03');
    expect(formatCardTimeCompact(new Date(2025, 11, 31, 8, 0).getTime(), now)).toBe('2025-12-31 08:00');
  });

  it('formatDateTimeSec 用于回收站「删除于」：精确到秒并补零', () => {
    expect(formatDateTimeSec(new Date(2026, 11, 21, 14, 10, 15).getTime())).toBe('2026-12-21 14:10:15');
    expect(formatDateTimeSec(new Date(2025, 0, 5, 0, 3, 4).getTime())).toBe('2025-01-05 00:03:04');
  });

  it('splitCardTags 把行首、句中、句末标签剥离到顶部胶囊，正文不留下空洞', () => {
    expect(splitCardTags('#生活 周末去东湖骑车。')).toEqual({
      body: '周末去东湖骑车。',
      tags: [expect.objectContaining({ name: '生活', text: '#生活' })],
    });
    expect(splitCardTags('想法：#产品 本地优先意味着点发送就落库。').body).toBe('想法：本地优先意味着点发送就落库。');
    expect(splitCardTags('制。#读书/认知').body).toBe('制。');
    expect(splitCardTags('设计的原则：克制。 #设计 ').body).toBe('设计的原则：克制。');
    const sum = splitCardTags('#5%的改变\n沉没成本，不是成本！');
    expect(sum.tags.map((t) => t.name)).toEqual(['5%的改变']);
    expect(sum.body).toBe('沉没成本，不是成本！');
  });

  it('splitCardTags 纯标签笔记正文为空，重复标签去重保序', () => {
    const only = splitCardTags('#灵感');
    expect(only.body).toBe('');
    expect(only.tags.map((t) => t.name)).toEqual(['灵感']);
    const dup = splitCardTags('#读书 第一句 #生活 第二句 #读书');
    expect(dup.body).toBe('第一句 第二句');
    expect(dup.tags.map((t) => t.name)).toEqual(['读书', '生活']);
  });

  it('splitCardTags 无标签原样返回，多行换行与独占行标签保留结构', () => {
    expect(splitCardTags('普通正文\n第二行')).toEqual({ body: '普通正文\n第二行', tags: [] });
    const multi = splitCardTags('#工作\n需求评审后的三个想法：\n1. 先定义问题；\n2. 再讨论方案。');
    expect(multi.body).toBe('需求评审后的三个想法：\n1. 先定义问题；\n2. 再讨论方案。');
    expect(multi.tags.map((t) => t.name)).toEqual(['工作']);
  });

  it('标签解析按正文缓存：正文变化后标签随之更新', () => {
    expect(splitCardTags('#甲 第一条').tags.map((t) => t.name)).toEqual(['甲']);
    expect(splitCardTags('#甲 第一条').tags.map((t) => t.name)).toEqual(['甲']);
    expect(splitCardTags('#乙 第一条').tags.map((t) => t.name)).toEqual(['乙']);
  });
});

describe('侧栏统计口径（M4-03）', () => {
  it('字数不足一万时显示原字数，不出现 0.0 万字', () => {
    expect(sideCharStat(0)).toEqual({ value: '0', unit: 'chars' });
    expect(sideCharStat(279)).toEqual({ value: '279', unit: 'chars' });
    expect(sideCharStat(9999)).toEqual({ value: '9999', unit: 'chars' });
  });

  it('字数达到一万后按一位小数显示万字', () => {
    expect(sideCharStat(10000)).toEqual({ value: '1.0', unit: 'wan' });
    expect(sideCharStat(12345)).toEqual({ value: '1.2', unit: 'wan' });
    expect(sideCharStat(105000)).toEqual({ value: '10.5', unit: 'wan' });
  });
});

describe('设置 · 本机数据概况', () => {
  it('未删除笔记、回收站笔记与引用图片数分别统计', () => {
    const notes = [
      note('a', { attachmentIds: ['x', 'y'] }),
      note('b'),
      note('c', { deletedAt: NOW - 1000, attachmentIds: ['z'] }),
    ];
    expect(dataSummaryOf(notes)).toEqual({ notes: 2, trashed: 1, attachments: 3 });
    expect(dataSummaryOf([])).toEqual({ notes: 0, trashed: 0, attachments: 0 });
  });
});
