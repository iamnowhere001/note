import { describe, expect, it } from 'vitest';
import {
  buildMapPosterSvg,
  mapPosterDateStamp,
  mapPosterFilename,
  posterTextWidth,
  readMapPosterPalette,
  type MapPosterPalette,
  type MapPosterStyleReader,
} from './mapExport.ts';
import { buildCognitiveMap, type MapNoteInput } from './cognitiveMap.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 23, 4, 0, 0);

function mk(id: string, content: string, daysAgo: number): MapNoteInput {
  return { id, content, createdAt: NOW - daysAgo * DAY, deletedAt: null };
}

const NOTES: MapNoteInput[] = [
  mk('a1', '#读书 重读旧卡片，愿意回头看才算数。', 120),
  mk('a2', '#读书 重读卡片笔记写作法：记下来只是开始。', 40),
  mk('a3', '#读书 旧卡片愿意回头看才算数。', 2),
  mk('b1', '#产品 本地优先意味着点发送就落库，不等网络。', 70),
  mk('b2', '#产品 输入框先落库再同步，网络失败不打断输入。', 9),
  mk('b3', '#产品 把产品想法写成卡片笔记，读书时顺手记方法。', 1),
  mk('d1', '#读书 #产品 把产品想法写进卡片笔记，愿意回头看再整理。', 3),
  mk('c1', '睡眠质量差的时候白天注意力下降，晚上更该少看屏幕。', 12),
  mk('c2', '睡眠不足会让情绪急躁，先把作息稳住再谈效率。', 3),
];

const PALETTE: MapPosterPalette = {
  bg: '#101010',
  bgDeep: '#050505',
  line: '#202020',
  lineStrong: '#303030',
  node: '#b98633',
  nodeCore: '#f4cf86',
  nodeRing: '#453a20',
  edge: '#404040',
  star: '#eeeeee',
  ink: '#f4efe4',
  inkSoft: '#aaaaaa',
  hair: '#222222',
  chipStrong: '#1a1a1a',
  fontDisplay: 'Test Serif',
  fontSans: 'Test Sans',
};

const TEXT = {
  title: '我的认知地图',
  subtitle: '9 张卡片 · 3 片认知高地',
  footer: '由 note 在本机生成',
  date: '生成于 2026-12-23',
};

describe('认知地图：导出独立 SVG 地形图（M59-01）', () => {
  it('从 :root 计算样式读取 --map-* 和字体令牌', () => {
    const style: MapPosterStyleReader = {
      getPropertyValue: (name) => {
        const table: Record<string, string> = {
          '--map-bg': ' #111 ',
          '--map-bg-deep': '#000',
          '--map-line': '#222',
          '--map-line-strong': '#333',
          '--map-node': '#b98633',
          '--map-node-core': '#f4cf86',
          '--map-node-ring': '#444',
          '--map-edge': '#555',
          '--map-star': '#eee',
          '--map-ink': '#fff',
          '--map-ink-soft': '#ccc',
          '--map-hair': '#222',
          '--map-chip-strong': '#1a1a1a',
          '--font-display': 'Serif Sans',
          '--font-sans': 'Sans',
        };
        return table[name] ?? '';
      },
    };
    const palette = readMapPosterPalette(style);
    expect(palette.bg).toBe('#111');
    expect(palette.nodeCore).toBe('#f4cf86');
    expect(palette.fontDisplay).toBe('Serif Sans');
    const empty = readMapPosterPalette({ getPropertyValue: () => '' });
    expect(empty.fontDisplay).toBe('serif');
    expect(empty.fontSans).toBe('sans-serif');
  });

  it('生成完整 SVG 海报：标题、日期、等高线、牵引、节点名、页脚齐全且确定', () => {
    const map = buildCognitiveMap(NOTES, NOW);
    const names = new Map([[map.regions[0]!.id, '重读之间']]);
    const svg = buildMapPosterSvg(map, names, PALETTE, TEXT);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
    expect(svg).toContain('我的认知地图');
    expect(svg).toContain('生成于 2026-12-23');
    expect(svg).toContain('9 张卡片 · 3 片认知高地');
    expect(svg).toContain('重读之间');
    expect(svg).toContain(map.regions[0]!.name.length > 0 ? map.regions[1]!.name : '');
    expect(svg).toContain('牵引 ');
    expect(svg).toMatch(/<path d="M[0-9.]+ [0-9.]+L/);
    expect(svg).toContain('<circle');
    expect(svg).toContain(TEXT.footer);
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('undefined');
    expect(buildMapPosterSvg(map, names, PALETTE, TEXT)).toBe(svg);
  });

  it('转义高地名与标题里的 XML 特殊字符，避免导出注入', () => {
    const map = buildCognitiveMap(NOTES, NOW);
    const names = new Map([[map.regions[0]!.id, '<img src=x onerror=1> & "引号"']]);
    const svg = buildMapPosterSvg(map, names, PALETTE, { ...TEXT, title: '<script>alert(1)</script>' });
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&lt;img');
    expect(svg).toContain('&amp;');
    expect(svg).toContain('&quot;');
  });

  it('空地图也能导出，不出现 NaN 或残留路径', () => {
    const map = buildCognitiveMap([], NOW);
    const svg = buildMapPosterSvg(map, new Map(), PALETTE, TEXT);
    expect(svg).toContain('<svg');
    expect(svg).not.toContain('<path d="M');
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('牵引 ');
  });

  it('文件名按本地日期生成，标签宽度估算区分全角/半角', () => {
    const ts = new Date(2026, 11, 23, 10, 0, 0).getTime();
    expect(mapPosterDateStamp(ts)).toBe('20261223');
    expect(mapPosterFilename(ts)).toBe('note-map-20261223.svg');
    expect(posterTextWidth('认知地图', 12)).toBeGreaterThan(posterTextWidth('note', 12));
    expect(posterTextWidth('a b', 10)).toBeGreaterThan(0);
  });
});
