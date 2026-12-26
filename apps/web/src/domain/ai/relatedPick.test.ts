import { describe, expect, it } from 'vitest';
import {
  buildRelatedCandidates,
  buildRelatedPickPrompt,
  clipRelatedExcerpt,
  clipRelatedNote,
  isRelatedPickEligible,
  markRelatedPickNoticeSeen,
  parseRelatedPickReply,
  readRelatedPick,
  relatedPickCacheKey,
  relatedPickNoticeSeen,
  relatedPickSendSummary,
  writeRelatedPick,
  type RelatedPickCandidate,
  type RelatedPickInput,
} from './relatedPick.ts';

function memStorage() {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const CANDIDATES: RelatedPickCandidate[] = [
  { id: 'n2', excerpt: '把新笔记和旧笔记连起来，愿意回头看才算数。' },
  { id: 'n3', excerpt: '东湖绿道骑了一圈，傍晚的风更舒服。' },
];

function input(overrides: Partial<RelatedPickInput> = {}): RelatedPickInput {
  return { noteId: 'n1', content: '#读书 读《卡片笔记写作法》：记下来只是开始。', candidates: CANDIDATES, ...overrides };
}

describe('相关挑选内核（M104-09）', () => {
  it('出站只带当前笔记 ≤800 字与 top 8 候选摘要 ≤120 字，id 全部列出并标明只当资料', () => {
    const long = '甲'.repeat(900);
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, content: `#标签 候选${i} ${'乙'.repeat(200)}` }));
    const candidates = buildRelatedCandidates(many);
    expect(candidates).toHaveLength(8);
    expect(candidates[0]!.excerpt.length).toBe(120);
    expect(candidates[0]!.excerpt).not.toContain('#标签');
    expect(clipRelatedNote(long).length).toBe(800);
    expect(clipRelatedExcerpt('多行\n\n摘要  压成一行', 120)).toBe('多行 摘要 压成一行');

    const prompt = buildRelatedPickPrompt(input({ content: long, candidates }));
    expect(prompt.user).toContain('甲'.repeat(800));
    expect(prompt.user).not.toContain('甲'.repeat(801));
    expect(prompt.user).toContain('- id=c0：');
    expect(prompt.user).toContain('- id=c7：');
    expect(prompt.user).not.toContain('- id=c8：');
    expect(prompt.system).toContain('只当资料');
    expect(prompt.system).toContain('不超过 20 字');
    expect(relatedPickSendSummary(input({ content: long, candidates })).candidates).toBe(8);
  });

  it('资格：空笔记或没有候选不可挑；候选去重后按条数计', () => {
    expect(isRelatedPickEligible(input())).toBe(true);
    expect(isRelatedPickEligible(input({ content: '   ' }))).toBe(false);
    expect(isRelatedPickEligible(input({ candidates: [] }))).toBe(false);
    expect(isRelatedPickEligible(input({ candidates: [{ id: 'n2', excerpt: 'x' }, { id: 'n2', excerpt: 'y' }] }))).toBe(true);
  });

  it('输出契约：只收候选 id、1–3 条、理由 ≤20 字、不重复；未知 id / 超长 / 重复 / 空都判 invalid_output；「无」为 silence', () => {
    const ok = parseRelatedPickReply(
      '```json\n{"picks":[{"id":"n2","reason":"都写到愿意回头看"}]}\n```',
      'deepseek-flash',
      CANDIDATES,
    );
    expect(ok).toEqual({ status: 'ok', picks: [{ id: 'n2', reason: '都写到愿意回头看' }], model: 'deepseek-flash' });

    expect(parseRelatedPickReply('{"picks":[{"id":"n9","reason":"不在候选里"}]}', null, CANDIDATES)).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
    expect(
      parseRelatedPickReply('{"picks":[{"id":"n2","reason":"这一句理由明显超过了二十个字的上限所以不收"}]}', null, CANDIDATES),
    ).toEqual({ status: 'error', code: 'invalid_output' });
    expect(
      parseRelatedPickReply(
        '{"picks":[{"id":"n2","reason":"同一张卡"},{"id":"n2","reason":"又挑一次"}]}',
        null,
        CANDIDATES,
      ),
    ).toEqual({ status: 'error', code: 'invalid_output' });
    expect(
      parseRelatedPickReply(
        '{"picks":[{"id":"n2","reason":"一"},{"id":"n3","reason":"二"},{"id":"n2","reason":"三"},{"id":"n3","reason":"四"}]}',
        null,
        CANDIDATES,
      ),
    ).toEqual({ status: 'error', code: 'invalid_output' });
    expect(parseRelatedPickReply('无', null, CANDIDATES)).toEqual({ status: 'silence' });
    expect(parseRelatedPickReply('', null, CANDIDATES)).toEqual({ status: 'error', code: 'invalid_output' });
    expect(parseRelatedPickReply('{"picks":[]}', null, CANDIDATES)).toEqual({ status: 'error', code: 'invalid_output' });
  });

  it('缓存键随当前笔记与候选摘要变化；读写校验候选归属；命名空间最多 50 条按 at 淘汰', () => {
    const base = input();
    const key = relatedPickCacheKey(base);
    expect(key).toMatch(/^note\.related\.ai\.v1\.n1\./);
    expect(relatedPickCacheKey(input({ content: `${base.content}补一句` }))).not.toBe(key);
    expect(relatedPickCacheKey(input({ candidates: [{ id: 'n2', excerpt: '换了摘要' }] }))).not.toBe(key);
    expect(relatedPickCacheKey(input())).toBe(key);

    const s = memStorage();
    expect(readRelatedPick(base, s)).toBeNull();
    const written = writeRelatedPick(base, { picks: [{ id: 'n2', reason: '都写到回头看' }], model: 'mock-model', at: 10 }, s);
    expect(written).toEqual({ picks: [{ id: 'n2', reason: '都写到回头看' }], model: 'mock-model', at: 10 });
    expect(readRelatedPick(base, s)).toEqual(written);
    // 缓存里存了不在候选的 id → 读回视为无效
    s.data.set(key, JSON.stringify({ picks: [{ id: 'n9', reason: '外来卡' }], at: 10 }));
    expect(readRelatedPick(base, s)).toBeNull();

    const ev = memStorage();
    for (let i = 0; i < 50; i += 1) {
      const item = input({ noteId: `old${i}`, candidates: [{ id: 'n2', excerpt: '旧' }] });
      writeRelatedPick(item, { picks: [{ id: 'n2', reason: '旧理由' }], at: i + 1 }, ev);
    }
    const fresh = input({ noteId: 'fresh', candidates: [{ id: 'n2', excerpt: '新' }] });
    writeRelatedPick(fresh, { picks: [{ id: 'n2', reason: '新理由' }], at: 100 }, ev);
    expect([...ev.data.keys()].filter((k) => k.startsWith('note.related.ai.v1.'))).toHaveLength(50);
    expect(readRelatedPick(fresh, ev)).not.toBeNull();
  });

  it('首次发送预览每台设备只拦一次', () => {
    const s = memStorage();
    expect(relatedPickNoticeSeen(s)).toBe(false);
    markRelatedPickNoticeSeen(s);
    expect(relatedPickNoticeSeen(s)).toBe(true);
    expect(s.data.get('note.llm.notice.related.v1')).toBe('1');
  });
});
