import { describe, expect, it } from 'vitest';
import {
  PLAYGROUND_CUSTOM_ID,
  PLAYGROUND_SAMPLES,
  customMaterial,
  mineMaterial,
  playgroundContext,
  playgroundPrompt,
  playgroundTaskInput,
  sampleMaterial,
  type PlaygroundNote,
} from './playground.ts';

const NOW = new Date(2026, 11, 26, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

describe('校样台素材：示例 / 我的笔记 / 自己写', () => {
  it('示例素材给出三条固定笔记，单卡批注取选中那条与它的天数', () => {
    const material = sampleMaterial('reading', NOW);
    expect(material.source).toBe('sample');
    expect(material.pool).toHaveLength(PLAYGROUND_SAMPLES.length);
    expect(material.primary.content).toBe(PLAYGROUND_SAMPLES[0]!.text);

    const input = playgroundTaskInput('annotation.single', material);
    expect(input.noteId).toBe(material.primary.id);
    expect(input.ageDays).toBe(3);
    expect(input.sharedTags).toEqual(['读书', '卡片笔记']);
  });

  it('示例单卡批注的提示词直接来自注册表并包含笔记正文', () => {
    const material = sampleMaterial('product', NOW);
    const prompt = playgroundPrompt('annotation.single', material);
    expect(prompt.user).toContain(PLAYGROUND_SAMPLES[1]!.text);
    expect(prompt.system.length).toBeGreaterThan(0);
  });

  it('自己写单条：没有共享标签；对读用固定样片补位且不带相关度', () => {
    const material = customMaterial('下午试一下校样台。', NOW);
    expect(material.primary.id).toBe(PLAYGROUND_CUSTOM_ID);
    const single = playgroundTaskInput('annotation.single', material);
    expect(single.content).toBe('下午试一下校样台。');
    expect(single.sharedTags).toBeUndefined();

    const pair = playgroundTaskInput('annotation.pair', material);
    expect(pair.pairNoteId).toBe('playground-pair-note');
    expect(pair.pairContent).toContain('重读旧笔记');
    expect(pair.pairRelation).toBeUndefined();

    const context = playgroundContext('annotation.pair', material);
    expect(context).toEqual({ kind: 'pair', pairText: pair.pairContent });
  });

  it('我的笔记：对读优先取相关度最高的伙伴并带上相关度', () => {
    const primary: PlaygroundNote = {
      id: 'n1',
      content: '读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。 #读书',
      createdAt: NOW - 2 * DAY,
    };
    const recent: PlaygroundNote[] = [
      primary,
      {
        id: 'n2',
        content: '重读旧笔记时，才发现很多想法早就写过。 #读书 #卡片笔记',
        createdAt: NOW - 4 * DAY,
      },
      { id: 'n3', content: '东湖绿道骑了一圈。 #生活', createdAt: NOW - 1 * DAY },
    ];
    const material = mineMaterial(primary, recent, NOW);
    expect(material.source).toBe('mine');
    const pair = playgroundTaskInput('annotation.pair', material);
    expect(pair.pairNoteId).toBe('n2');
    expect(pair.sharedTags).toContain('读书');
    expect(typeof pair.pairRelation).toBe('number');
  });

  it('我的笔记：周记取最近 7 天；不足两条退回最近卡片并保证含选中笔记', () => {
    const old: PlaygroundNote[] = [0, 1, 2].map((index) => ({
      id: `old-${index}`,
      content: `旧笔记 ${index}`,
      createdAt: NOW - (40 + index * 5) * DAY,
    }));
    const material = mineMaterial(old[2]!, old, NOW);
    const weekly = playgroundTaskInput('annotation.weekly', material);
    expect(weekly.cards.some((card) => card.id === 'old-2')).toBe(true);
    expect(weekly.weekNoteCount).toBe(weekly.cards.length);

    const fresh: PlaygroundNote[] = [
      { id: 'f1', content: '周一写的 #产品', createdAt: NOW - 2 * DAY },
      { id: 'f2', content: '周三写的 #产品 #本地优先', createdAt: NOW - 1 * DAY },
    ];
    const weekMaterial = mineMaterial(fresh[0]!, fresh, NOW);
    const week = playgroundTaskInput('annotation.weekly', weekMaterial);
    expect(week.cards.map((card) => card.id)).toEqual(['f1', 'f2']);
    expect(week.activeDays).toBe(2);
    expect(week.tags[0]).toBe('产品');
    expect(playgroundContext('annotation.weekly', weekMaterial)).toMatchObject({ kind: 'week', cards: 2 });
  });

  it('示例周记取全部三条，范围标签为起止月日', () => {
    const material = sampleMaterial('reading', NOW);
    const weekly = playgroundTaskInput('annotation.weekly', material);
    expect(weekly.weekNoteCount).toBe(3);
    expect(weekly.rangeLabel).toContain('–');
    expect(weekly.weekKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('自己写做周记只有一条卡片，范围标签只写一个日期', () => {
    const material = customMaterial('只写了一句。', NOW);
    const weekly = playgroundTaskInput('annotation.weekly', material);
    expect(weekly.cards).toHaveLength(1);
    expect(weekly.rangeLabel).not.toContain('–');
  });

  it('地图解读：高地来自认知地图，上下文给出笔记数与高地块数', () => {
    const material = sampleMaterial('reading', NOW);
    const input = playgroundTaskInput('map.insight', material);
    expect(input.map.total).toBe(3);
    const context = playgroundContext('map.insight', material);
    expect(context?.kind).toBe('map');
    if (context?.kind === 'map') {
      expect(context.notes).toBe(3);
      expect(context.regions).toBe(input.map.regions.length);
    }
    const prompt = playgroundPrompt('map.insight', material);
    expect(prompt.user.length).toBeGreaterThan(0);
  });

  it('单卡批注没有额外上下文', () => {
    const material = sampleMaterial('life', NOW);
    expect(playgroundContext('annotation.single', material)).toBeNull();
  });

  it('本周一页：与周记批注共用周卡池与上限，上下文给出本周条数', () => {
    const material = sampleMaterial('reading', NOW);
    const page = playgroundTaskInput('weekly.page', material);
    const annot = playgroundTaskInput('annotation.weekly', material);
    expect(page).toEqual(annot);
    expect(playgroundContext('weekly.page', material)).toMatchObject({ kind: 'week', cards: 3 });
    expect(playgroundPrompt('weekly.page', material).system).toContain('三条要点');
  });
});