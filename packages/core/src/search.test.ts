import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  bruteMatches,
  buildSearchText,
  highlightRanges,
  matchesPostFilter,
  normalizeText,
  planQuery,
  escapeLike,
  parseSearchQuery,
} from './search.ts';

/** 用 node:sqlite 的真实 FTS5 模拟本地索引，验证「FTS 召回 + 后过滤」与暴力匹配完全一致 */
function ftsSearch(contents: string[], query: string): number[] {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE VIRTUAL TABLE notes_fts USING fts5(search_text, tokenize='unicode61 remove_diacritics 2')");
  const ins = db.prepare('INSERT INTO notes_fts(rowid, search_text) VALUES (?, ?)');
  contents.forEach((c, i) => ins.run(i + 1, buildSearchText(c)));
  const plan = planQuery(query);
  let candidates: number[];
  if (plan.fts === null) {
    candidates = contents.map((_, i) => i);
  } else {
    const rows = db.prepare('SELECT rowid FROM notes_fts WHERE notes_fts MATCH ?').all(plan.fts) as Array<{
      rowid: number;
    }>;
    candidates = rows.map((r) => r.rowid - 1);
  }
  return candidates.filter((i) => matchesPostFilter(normalizeText(contents[i] as string), plan.terms));
}

describe('确定性 CJK bigram 索引', () => {
  it('buildSearchText：中文二元组、英文短词整词 / 长词三元组、单字保留', () => {
    expect(buildSearchText('睡眠障碍 #Sleep/健康')).toBe('睡眠 眠障 障碍 sle lee eep 健康');
    expect(buildSearchText('好')).toBe('好');
    expect(buildSearchText('abcdef')).toBe('abc bcd cde def');
    expect(buildSearchText('ab')).toBe('ab');
  });

  it('标点与全角/大小写归一化', () => {
    expect(planQuery('ＳＬＥＥＰ 睡眠').fts).toBe('"sle" AND "lee" AND "eep" AND "睡眠"');
    expect(planQuery('睡')).toEqual({ fts: null, terms: ['睡'] });
    expect(planQuery('ab')).toEqual({ fts: null, terms: ['ab'] });
  });

  it('planQuery 多词 AND，单字与 1–2 字符词只走后过滤', () => {
    const plan = planQuery('睡 障碍 abc');
    expect(plan.fts).toBe('"障碍" AND "abc"');
    expect(plan.terms).toEqual(['睡', '障碍', 'abc']);
  });

  it('大小写与全角不敏感', () => {
    expect(bruteMatches('Hello ＷＯＲＬＤ', 'hello world')).toBe(true);
    expect(bruteMatches('睡眠障碍', '睡眠 障碍')).toBe(true);
    expect(bruteMatches('睡眠和障碍', '睡眠 障碍')).toBe(true);
  });

  it('高亮区间映射回原文（含全角归一化导致的长度变化）', () => {
    const text = '今天 睡眠障碍 影响了 ＳＬＥＥＰ';
    const ranges = highlightRanges(text, '睡眠 sleep');
    expect(ranges.map((r) => text.slice(r.start, r.end))).toEqual(['睡眠', 'ＳＬＥＥＰ']);
  });

  it('escapeLike 转义特殊字符', () => {
    expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
  });

  it('parseSearchQuery 解析筛选语法与自由词（本地 FTS 与视图共用）', () => {
    expect(parseSearchQuery('睡眠 #健康/* has:image is:pinned after:2026-12-01 before:2026-12-31')).toEqual({
      terms: ['睡眠'],
      tag: '#健康/*',
      hasImage: true,
      pinnedOnly: true,
      after: new Date(2026, 11, 1).getTime(),
      before: new Date(2026, 11, 31).getTime(),
    });
    expect(parseSearchQuery('   ')).toEqual({
      terms: [],
      tag: null,
      hasImage: false,
      pinnedOnly: false,
      after: null,
      before: null,
    });
    expect(parseSearchQuery('after:bad').after).toBeNull();
  });

  it('FTS + 后过滤 与暴力子串匹配完全一致（固定样例）', () => {
    const contents = [
      '今天睡眠障碍又犯了，记录一下 #健康',
      '睡眠和障碍是两件事',
      'Sleep quality matters #Sleep',
      '读书笔记：《睡眠革命》',
      '完美主义 与 拖延',
      '100% 完成',
    ];
    for (const q of ['睡眠', '障碍', '睡眠 障碍', '睡', 'sleep', '睡眠障碍', '100%', '完美', '拖延 完美', '不存在的词', 'a_b']) {
      const viaFts = ftsSearch(contents, q).sort((a, b) => a - b);
      const viaBrute = contents
        .map((c, i) => (bruteMatches(c, q) ? i : -1))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b);
      expect(viaFts, `query=${q}`).toEqual(viaBrute);
    }
  });

  it('FTS + 后过滤 与暴力匹配一致（随机对拍 300 组）', () => {
    const alphabet = ['睡', '眠', '障', '碍', '好', '的', 'a', 'b', 'C', ' ', '，', '1', '_', '好', 'Ｓ'];
    let seed = 123456789;
    const rnd = () => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return seed;
    };
    const randText = (maxLen: number) => {
      let s = '';
      const len = rnd() % maxLen;
      for (let i = 0; i < len; i += 1) s += alphabet[rnd() % alphabet.length];
      return s;
    };
    const contents = Array.from({ length: 40 }, () => randText(24));
    for (let round = 0; round < 300; round += 1) {
      const q = randText(5).replace(/^\s+|\s+$/g, '');
      const viaFts = ftsSearch(contents, q).sort((a, b) => a - b);
      const viaBrute = contents
        .map((c, i) => (bruteMatches(c, q) ? i : -1))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b);
      expect(viaFts, `query=${JSON.stringify(q)}`).toEqual(viaBrute);
    }
  });
});
