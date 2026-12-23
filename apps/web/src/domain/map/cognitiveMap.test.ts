import { describe, expect, it } from 'vitest';
import {
  buildCognitiveMap,
  MAP_HEIGHT,
  MAP_WIDTH,
  noteRegionIndex,
  regionPeers,
  sharedMapTerms,
  type MapNoteInput,
} from './cognitiveMap.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0);

function mk(id: string, content: string, daysAgo: number, deletedAt: number | null = null): MapNoteInput {
  return { id, content, createdAt: NOW - daysAgo * DAY, deletedAt };
}

describe('认知地图：区域构建与统计（M43-01）', () => {
  it('空输入与全部在回收站的卡片返回空地图', () => {
    expect(buildCognitiveMap([], NOW).regions).toEqual([]);
    const trashed = buildCognitiveMap([mk('a', '#读书 记一张', 1, NOW)], NOW);
    expect(trashed.total).toBe(0);
    expect(trashed.regions).toEqual([]);
    expect(trashed.highlights).toEqual({ largestId: null, oldestId: null, recentId: null, strongestEdge: null });
  });

  it('顶层标签成高地并按数量排序；多级标签归入顶层；张数、占比与最早/最近时间正确', () => {
    const notes = [
      mk('a1', '#读书 重读旧卡片才发现很多想法早就写过。', 120),
      mk('a2', '#读书/认知 重读旧卡片时才发现很多想法早就写过。', 30),
      mk('a3', '#读书 记下来只是开始，愿意回头看才算数。', 2),
      mk('b1', '#产品 本地优先意味着点发送就落库，不等网络。', 80),
      mk('b2', '#产品/输入 输入框先落库再同步，网络失败不打断输入。', 6),
      mk('c1', '#孤岛 淡水、火种与一把小刀。', 10),
    ];
    const map = buildCognitiveMap(notes, NOW);
    expect(map.total).toBe(6);
    expect(map.regions[0]).toMatchObject({ id: 'tag:读书', kind: 'tag', name: '读书', count: 3, share: 0.5, recentCount: 2 });
    expect(map.regions[0]!.oldestAt).toBe(NOW - 120 * DAY);
    expect(map.regions[0]!.newestAt).toBe(NOW - 2 * DAY);
    expect(map.regions[1]).toMatchObject({ id: 'tag:产品', name: '产品', count: 2, share: 1 / 3, recentCount: 1 });
    // 所有卡片都被收入，且每张只属于一片高地
    const all = map.regions.flatMap((r) => r.noteIds);
    expect(new Set(all).size).toBe(6);
    expect(all.length).toBe(6);
  });

  it('未打标卡片按内容聚成内容高地，零散卡片收进「零星随记」，不丢任何一张', () => {
    const notes = [
      mk('s1', '最近总是睡不好，晚上躺下脑子停不下来，早上很早就醒。', 40),
      mk('s2', '睡眠记录：晚上脑子停不下来，半夜醒两次，早上很早就醒，白天没精神。', 12),
      mk('s3', '精力管理：睡不好就什么都做不动，先把睡眠守住，白天才有精神。', 1),
      mk('x1', '周末去东湖骑车，风很好，顺手记一条。', 9),
      mk('x2', '荒岛求生清单：淡水、火种与一把小刀。', 7),
      mk('x3', '给阳台的绿萝换了一个大一点的花盆。', 6),
      mk('x4', '电影院门口的爆米花太甜了。', 5),
      mk('x5', '换了一张新的交通卡，顺便充了值。', 4),
      mk('x6', '修好了那把松动的椅子腿。', 3),
    ];
    const map = buildCognitiveMap(notes, NOW);
    const cluster = map.regions.find((r) => r.kind === 'cluster');
    expect(cluster).toBeDefined();
    expect(cluster!.count).toBeGreaterThanOrEqual(2);
    expect(cluster!.noteIds).toContain('s1');
    expect(cluster!.noteIds).toContain('s2');
    expect(cluster!.name.length).toBeGreaterThan(0);
    const all = map.regions.flatMap((r) => r.noteIds);
    expect(new Set(all).size).toBe(9);
    expect(all.length).toBe(9);
    const residual = map.regions.find((r) => r.kind === 'residual');
    expect(residual?.name).toBe('零星随记');
    expect(residual!.count).toBeGreaterThanOrEqual(1);
  });

  it('单张孤立卡片也能成丘，小数据集里各自标签都保留为高地', () => {
    const notes = [
      mk('a', '#读书 重读旧卡片。', 3),
      mk('b', '#产品 先落库再同步。', 2),
      mk('c', '#生活 周末去骑车。', 1),
      mk('d', '#决策 事前验尸很有用。', 4),
    ];
    const map = buildCognitiveMap(notes, NOW);
    expect(map.regions).toHaveLength(4);
    expect(map.regions.map((r) => r.name).sort()).toEqual(['产品', '决策', '生活', '读书'].sort());
  });

  it('输入顺序不影响结果（同一份卡片永远得到同一张地形）', () => {
    const notes = [
      mk('a', '#读书 重读卡片笔记。', 5),
      mk('b', '#读书 重读旧卡片时才发现想法写过。', 15),
      mk('c', '#产品 先落库再同步。', 3),
      mk('d', '没有标签：晚上睡不好，早上很早就醒，白天没精神。', 2),
      mk('e', '睡不好就什么都做不动，先把睡眠守住才有精神。', 1),
    ];
    const a = buildCognitiveMap(notes, NOW);
    const b = buildCognitiveMap([...notes].reverse(), NOW);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('共现标签与内容相近产生牵引边，带共享标签与百分比；每个高地至多两条边', () => {
    const notes = [
      mk('a1', '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数。', 20),
      mk('a2', '#读书 重读卡片笔记写作法：旧卡片愿意回头看才算数。', 10),
      mk('a3', '#读书 #产品 把产品想法写进卡片笔记：先落库，回头看再整理。', 5),
      mk('b1', '#产品 本地优先意味着点发送就落库，不等网络。', 15),
      mk('b2', '#产品 输入框先落库再同步，网络失败不打断输入。', 3),
      mk('c1', '#生活 周末去东湖骑车，风很好。', 6),
      mk('c2', '#生活 东湖骑车绕一圈，风很好，顺手记一条。', 2),
    ];
    const map = buildCognitiveMap(notes, NOW);
    const edge = map.edges.find((e) => (e.a === 'tag:读书' && e.b === 'tag:产品') || (e.a === 'tag:产品' && e.b === 'tag:读书'));
    expect(edge).toBeDefined();
    expect(edge!.sharedTags).toEqual(['读书', '产品']);
    expect(edge!.percent).toBeGreaterThanOrEqual(0);
    expect(edge!.percent).toBeLessThanOrEqual(100);
    expect(map.highlights.strongestEdge?.a).toBe(map.edges[0]?.a);
    const degree = new Map<string, number>();
    for (const e of map.edges) {
      degree.set(e.a, (degree.get(e.a) ?? 0) + 1);
      degree.set(e.b, (degree.get(e.b) ?? 0) + 1);
    }
    for (const count of degree.values()) expect(count).toBeLessThanOrEqual(2);
    // 相连高地按牵引强度降序
    const peers = regionPeers(map, 'tag:读书');
    expect(peers.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < peers.length; i += 1) expect(peers[i - 1]!.edge.weight).toBeGreaterThanOrEqual(peers[i]!.edge.weight);
  });

  it('布局坐标落在安全边距内、互不重合且确定性', () => {
    const notes = Array.from({ length: 12 }, (_, i) =>
      mk(`n${i}`, i % 4 === 0 ? `#读书 第 ${i} 张：重读旧笔记，愿意回头看才算数。` : i % 4 === 1 ? `#产品 第 ${i} 张：本地优先，先落库再同步。` : i % 4 === 2 ? `#生活 第 ${i} 张：周末去东湖骑车，风很好。` : `#决策 第 ${i} 张：事前验尸，先想清楚失败的原因。`, i),
    );
    const map = buildCognitiveMap(notes, NOW);
    expect(map.regions).toHaveLength(4);
    for (const r of map.regions) {
      expect(r.x).toBeGreaterThanOrEqual(105);
      expect(r.x).toBeLessThanOrEqual(MAP_WIDTH - 105);
      expect(r.y).toBeGreaterThanOrEqual(92);
      expect(r.y).toBeLessThanOrEqual(MAP_HEIGHT - 92);
      expect(r.height).toBeGreaterThan(0);
      expect(r.radius).toBeGreaterThan(0);
    }
    for (let i = 0; i < map.regions.length; i += 1) {
      for (let j = i + 1; j < map.regions.length; j += 1) {
        const a = map.regions[i]!;
        const b = map.regions[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(40);
      }
    }
  });

  it('地形之最：最大高地、最早落笔、最近隆起与卡片索引', () => {
    const notes = [
      mk('a1', '#读书 重读旧卡片，愿意回头看才算数。', 300),
      mk('a2', '#读书 重读旧卡片时才发现很多想法写过。', 100),
      mk('b1', '#产品 本地优先意味着点发送就落库。', 50),
      mk('b2', '#产品 输入框先落库再同步，不打断输入。', 1),
      mk('b3', '#产品 产品想法：先写本地库，再等同步。', 2),
    ];
    const map = buildCognitiveMap(notes, NOW);
    expect(map.regions.find((r) => r.id === map.highlights.largestId)?.name).toBe('产品');
    expect(map.regions.find((r) => r.id === map.highlights.oldestId)?.name).toBe('读书');
    expect(map.regions.find((r) => r.id === map.highlights.recentId)?.name).toBe('产品');
    const index = noteRegionIndex(map);
    expect(index.get('a1')).toBe('tag:读书');
    expect(index.get('b3')).toBe('tag:产品');
    expect(index.size).toBe(5);
  });

  it('共享线索词抽取去重并遵守条数上限', () => {
    const shared = sharedMapTerms('重读卡片笔记写作法，愿意回头看才算数。', '卡片笔记写作法：记下来只是开始，愿意回头看。', 2);
    expect(shared.length).toBeGreaterThanOrEqual(1);
    expect(shared.length).toBeLessThanOrEqual(2);
    expect(shared).toContain('卡片');
    expect(new Set(shared).size).toBe(shared.length);
  });

  it('正文是原始 ID / 链接 / 纯符号时不会成为高地名，同图名称互不重名且不超长', () => {
    const token = 'sxro1nml3j76kwk8zvzb2nqppdxbejlk4ay8rpqv2g';
    const notes = [
      mk('x1', token, 5),
      mk('x2', '5xro1nml3j76kwk8zvzb2nqppdxbejlk4ay8rpqv2g', 4),
      mk('x3', 'https://example.com/share/abcdef123456789', 3),
      mk('x4', '1234567890 !!!', 2),
      mk('x5', '另一个完全不同的主题：给阳台的绿萝换了一个大一点的花盆。', 1),
    ];
    const map = buildCognitiveMap(notes, NOW);
    const nonTag = map.regions.filter((r) => r.kind !== 'tag');
    expect(nonTag.length).toBeGreaterThanOrEqual(1);
    for (const region of nonTag) {
      expect(region.name).not.toContain(token.slice(0, 12));
      expect(region.name).not.toContain('example.com');
      expect(region.name).not.toMatch(/^[0-9a-z]{12,}$/i);
      expect([...region.name].length).toBeLessThanOrEqual(12);
      expect(region.name.trim().length).toBeGreaterThan(0);
    }
    const names = map.regions.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
    expect(map.regions.flatMap((r) => r.noteIds).sort()).toEqual(notes.map((n) => n.id).sort());
  });

  it('默认最多 12 片高地；自定义上限更小时裁剪最小内容簇并入零星随记且不丢卡片', () => {
    const tagNames = ['读书', '产品', '生活', '投资', '睡眠', '写作', '学习', '工作', '旅行', '摄影'];
    const notes: MapNoteInput[] = [];
    let seq = 0;
    for (const tag of tagNames) {
      for (let i = 0; i < 2; i += 1) {
        notes.push(mk(`t${seq}`, `#${tag} ${tag}主题第${i}张，${tag}相关的记录与想法。`, seq + 1));
        seq += 1;
      }
    }
    const topics = [
      '淡水火种小刀',
      '阳台绿萝换盆',
      '电影院爆米花',
      '交通卡充值',
      '椅子腿松动',
      '暴雨前的云',
      '旧照片背面',
      '咖啡豆烘焙',
      '自行车链条',
      '窗台上的猫',
      '夜市糖葫芦',
      '邮票收藏册',
    ];
    topics.forEach((text, i) => notes.push(mk(`u${i}`, text, i + 1)));

    const map = buildCognitiveMap(notes, NOW);
    expect(map.total).toBe(notes.length);
    expect(map.regions.length).toBeLessThanOrEqual(12);
    expect(map.regions.filter((r) => r.kind === 'tag').length).toBeLessThanOrEqual(7);
    const ids = map.regions.flatMap((r) => r.noteIds);
    expect(ids.length).toBe(notes.length);
    expect(new Set(ids).size).toBe(notes.length);

    const tight = buildCognitiveMap(notes, NOW, { maxRegions: 4, maxTagRegions: 7, maxClusters: 4 });
    expect(tight.regions.length).toBeLessThanOrEqual(4);
    expect(tight.regions.length).toBeGreaterThanOrEqual(1);
    const tightIds = tight.regions.flatMap((r) => r.noteIds);
    expect(tightIds.length).toBe(notes.length);
    expect(new Set(tightIds).size).toBe(notes.length);
  });
});