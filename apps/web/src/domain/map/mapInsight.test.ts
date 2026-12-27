import { describe, expect, it } from 'vitest';
import { buildCognitiveMap, type MapNoteInput } from './cognitiveMap.ts';
import { richToPlain } from '../rich/richText.ts';
import {
  buildMapPrompt,
  collectMapSnippets,
  localMapReading,
  localRegionReading,
  mapAiCacheKey,
  mapCacheKey,
  mapNoticeSeen,
  mapReadingFor,
  mapSendSummary,
  markMapNoticeSeen,
  MAP_NOTICE_KEY,
  parseLlmMapResponse,
  readLlmMap,
  regionDisplayName,
  writeLlmMap,
  type MapStorage,
} from './mapInsight.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0);

function mk(id: string, content: string, daysAgo: number): MapNoteInput {
  return { id, content, createdAt: NOW - daysAgo * DAY, deletedAt: null };
}

const NOTES: MapNoteInput[] = [
  mk('a1', '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数。', 200),
  mk('a2', '#读书 重读卡片笔记写作法：旧笔记愿意回头看才算数。', 120),
  mk('a3', '#读书 #产品 把产品想法写进笔记：先落库，回头看再整理。', 4),
  mk('b1', '#产品 本地优先意味着点发送就落库，不等网络。', 90),
  mk('b2', '#产品 输入框先落库再同步，网络失败不打断输入。', 10),
  mk('c1', '#生活 周末去东湖骑车，风很好。', 30),
];

function memStorage(initial: Record<string, string> = {}): MapStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => void (data[key] = value) };
}

describe('认知地图：本机推演与 AI 解读接缝（M43-01）', () => {
  const map = buildCognitiveMap(NOTES, NOW);

  it('本机地形解读确定性，覆盖最大高地、牵引与最近隆起；单片高地有专属说法', () => {
    const reading = localMapReading(map);
    expect(localMapReading(map)).toBe(reading);
    const largest = map.regions.find((r) => r.id === map.highlights.largestId)!;
    expect(reading).toContain(largest.name);
    expect(reading).toContain(`${map.total} 条笔记`);
    expect(reading).toContain('高地');
    const single = buildCognitiveMap([mk('only', '#读书 只有一条笔记。', 3)], NOW);
    expect(localMapReading(single)).toContain('一片高地');
    expect(localMapReading(buildCognitiveMap([], NOW))).toBe('');
  });

  it('单片高地的解读按类型说清来历、时间与相连高地', () => {
    const tagRegion = map.regions.find((r) => r.id === 'tag:读书')!;
    const text = localRegionReading(tagRegion, map, NOW);
    expect(text).toContain('#读书');
    expect(text).toContain(`${tagRegion.count} 条`);
    expect(text).toContain('天前');
    const solo = buildCognitiveMap([mk('only', '#孤岛 只有一条笔记。', 3)], NOW).regions[0]!;
    expect(localRegionReading(solo, buildCognitiveMap([mk('only', '#孤岛 只有一条笔记。', 3)], NOW), NOW)).toContain('独立成岛');
  });

  it('缓存键随高地数量或牵引变化，空缓存/坏结构安全回落', () => {
    const key = mapCacheKey(map);
    expect(key).toBe(mapCacheKey(buildCognitiveMap(NOTES, NOW)));
    expect(mapAiCacheKey(map)).toBe(`note.map.ai.v1.${key}`);
    expect(mapAiCacheKey(map, 'v2')).toBe(`note.map.ai.v2.${key}`);
    const changed = buildCognitiveMap([...NOTES, mk('d1', '#决策 事前验尸。', 1)], NOW);
    expect(mapCacheKey(changed)).not.toBe(key);
    expect(readLlmMap(map, memStorage())).toBeNull();
    expect(readLlmMap(map, memStorage({ [mapAiCacheKey(map)]: '{oops' }))).toBeNull();
    expect(readLlmMap(map, memStorage({ [mapAiCacheKey(map)]: JSON.stringify({ names: {}, reading: '' }) }))).toBeNull();
  });

  it('读取大模型命名与解读：只认合法条目，未知高地和超长名字被丢弃', () => {
    const id = map.regions[0]!.id;
    const storage = memStorage({
      [mapAiCacheKey(map)]: JSON.stringify({
        reading: '这是一段更懂你的地形解读。',
        names: { [id]: '读写之间', 'unknown:id': '不存在', [map.regions[1]!.id]: '   ', [map.regions[2]!.id]: '一个超过十二个字的超长高地名字啊啊' },
        model: 'test-model',
      }),
    });
    const ai = readLlmMap(map, storage)!;
    expect(ai.reading).toBe('这是一段更懂你的地形解读。');
    expect(ai.model).toBe('test-model');
    expect(ai.names[id]).toBe('读写之间');
    expect(Object.keys(ai.names)).toEqual([id]);
    expect(regionDisplayName(map.regions[0]!, ai)).toBe('读写之间');
    expect(regionDisplayName(map.regions[1]!, ai)).toBe(map.regions[1]!.name);
    const chosen = mapReadingFor(map, ai);
    expect(chosen).toEqual({ text: '这是一段更懂你的地形解读。', source: 'llm', model: 'test-model' });
    expect(mapReadingFor(map, null)).toEqual({ text: localMapReading(map), source: 'local' });
  });

  it('写入大模型命名/解读缓存后可读回；非法结构与空结果拒绝写入；模型原始文本按 JSON 解析', () => {
    const id = map.regions[0]!.id;
    const storage = memStorage();
    const saved = writeLlmMap(map, { reading: '  更懂你的地形解读。 ', names: { [id]: ' 读写之间 ', 'unknown:id': '丢弃' }, model: ' test-model ' }, storage);
    expect(saved).toEqual({ reading: '更懂你的地形解读。', names: { [id]: '读写之间' }, model: 'test-model' });
    expect(readLlmMap(map, storage)).toEqual(saved);
    expect(writeLlmMap(map, { reading: '', names: {} }, storage)).toBeNull();
    expect(writeLlmMap(map, { reading: '有效解读', names: {}, model: 'm' }, memStorage())).toEqual({
      reading: '有效解读',
      names: {},
      model: 'm',
    });
    const parsed = parseLlmMapResponse(
      `\`\`\`json\n${JSON.stringify({ names: { [id]: '读写之间' }, reading: '模型解读' })}\n\`\`\``,
      map,
      ' fallback-model ',
    );
    expect(parsed).toEqual({ reading: '模型解读', names: { [id]: '读写之间' }, model: 'fallback-model' });
    expect(parseLlmMapResponse('不是 JSON', map)).toBeNull();
  });

  it('最强牵引不涉及最大高地时，地形解读如实说两片高地而不是误报「没有牵引」', () => {
    const notes: MapNoteInput[] = [
      mk('a1', '#睡眠 深度睡眠不足会直接影响白天注意力，先把作息固定下来。', 20),
      mk('a2', '#睡眠 睡眠时长够了，白天注意力才稳定，晚上少看屏幕。', 12),
      mk('a3', '#睡眠 固定起床时间比强迫早睡更容易坚持，白天精神更稳。', 5),
      mk('b1', '#读书 重读卡片笔记写作法，愿意回头看才算数，写作时反复整理旧笔记。', 30),
      mk('b2', '#读书 卡片笔记写作法：记下来只是开始，愿意回头看并整理才算数。', 10),
      mk('c1', '#产品 卡片笔记写作法也能用在产品复盘，愿意回头看并整理产品想法。', 25),
      mk('c2', '#产品 把产品想法写成笔记，愿意回头看再整理，先落库再同步。', 6),
    ];
    const built = buildCognitiveMap(notes, NOW);
    const largest = built.regions.find((r) => r.id === built.highlights.largestId)!;
    const strongest = built.highlights.strongestEdge;
    expect(largest.name).toBe('睡眠');
    expect(strongest).not.toBeNull();
    expect([strongest!.a, strongest!.b]).not.toContain(largest.id);
    const reading = localMapReading(built);
    expect(reading).toContain('牵引最明显的是');
    expect(reading).toContain('读书');
    expect(reading).toContain('产品');
    expect(reading).toContain(`${strongest!.percent}%`);
    expect(reading).not.toContain('还没有明显的牵引');
  });

  it('请求模板包含高地、线索、牵引与截断后的代表笔记摘录', () => {
    const snippets = new Map([[map.regions[0]!.sampleIds[0]!, '重读旧笔记时才发现很多想法早就写过。'.repeat(10)]]);
    const prompt = buildMapPrompt(map, snippets);
    expect(prompt.system).toContain('只输出 JSON');
    expect(prompt.user).toContain(`[${map.regions[0]!.id}]`);
    expect(prompt.user).toContain('条）');
    expect(prompt.user).toContain('代表笔记：');
    expect(prompt.user.split('\n').some((line) => line.includes('代表笔记：') && line.trim().length <= 100)).toBe(true);
    if (map.edges.length > 0) expect(prompt.user).toContain('↔');
    expect(buildMapPrompt(map, snippets).user).toBe(prompt.user);
    expect(prompt.system).toContain('可以接着写');
    expect(prompt.system).toContain('"next"');
  });

  it('地图解读 2.0：可以接着写 2 条（各 ≤30 字）可选字段；旧缓存缺字段仍合法且不崩', () => {
    const id = map.regions[0]!.id;
    const storage = memStorage();
    const saved = writeLlmMap(
      map,
      {
        reading: '两片高地互相牵引。',
        names: { [id]: '读写之间' },
        next: ['- 多写一页回顾。', '1. 把这周读过的重读一遍。', '第三条应被丢弃'],
        model: ' m ',
      },
      storage,
    );
    expect(saved?.next).toEqual(['多写一页回顾。', '把这周读过的重读一遍。']);
    expect(readLlmMap(map, storage)?.next).toEqual(['多写一页回顾。', '把这周读过的重读一遍。']);
    const parsed = parseLlmMapResponse(
      JSON.stringify({ reading: '新解读', names: {}, next: ['太'.repeat(31), 42, '', '接着写一条。', '接着写一条。'] }),
      map,
    );
    expect(parsed?.next).toEqual(['接着写一条。']);
    const noNext = parseLlmMapResponse(JSON.stringify({ reading: '只有解读', names: {} }), map);
    expect(noNext).toEqual({ reading: '只有解读', names: {} });
    expect('next' in (noNext ?? {})).toBe(false);

    // 旧缓存（升级前写入，没有 next 字段）：照常读出，不报错、不带 next
    const legacyKey = mapAiCacheKey(map);
    const legacy = readLlmMap(map, memStorage({ [legacyKey]: JSON.stringify({ reading: '旧解读', names: {}, model: 'old' }) }));
    expect(legacy).toEqual({ reading: '旧解读', names: {}, model: 'old' });
    expect(legacy?.next).toBeUndefined();
    expect(readLlmMap(map, memStorage({ [legacyKey]: JSON.stringify({ reading: '旧解读', names: {}, next: '坏字段' }) }))?.next).toBeUndefined();
  });

  it('首次发送预览摘要与每设备一次标记（M131-01）：高地数、摘录段数与约字数按实际提示词统计', () => {
    const snippets = new Map<string, string>();
    for (const r of map.regions) {
      const id = r.sampleIds[0];
      const note = id ? NOTES.find((n) => n.id === id) : undefined;
      if (id && note) snippets.set(id, note.content);
    }
    const summary = mapSendSummary(map, snippets);
    expect(summary.regions).toBe(map.regions.length);
    expect(summary.samples).toBeGreaterThan(0);
    expect(summary.samples).toBeLessThanOrEqual(summary.regions);
    expect(summary.chars).toBe(buildMapPrompt(map, snippets).user.length);
    expect(mapSendSummary(map, new Map()).samples).toBe(0);

    const storage = memStorage();
    expect(mapNoticeSeen(storage)).toBe(false);
    markMapNoticeSeen(storage);
    expect(storage.data[MAP_NOTICE_KEY]).toBe('1');
    expect(mapNoticeSeen(storage)).toBe(true);
  });

  it('collectMapSnippets 每片高地只带第一条代表笔记，并转成纯文本（M131-01）', () => {
    const byId = new Map(NOTES.map((n) => [n.id, n]));
    const snippets = collectMapSnippets(map, byId);
    for (const r of map.regions) {
      const id = r.sampleIds[0];
      if (id) expect(snippets.get(id)).toBe(richToPlain(byId.get(id)!.content));
    }
    expect([...snippets.keys()].length).toBeLessThanOrEqual(map.regions.length);
  });
});