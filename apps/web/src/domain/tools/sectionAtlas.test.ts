/** 九板块脉络纯数据与路由守卫：01–09 统一覆盖全部讲次，层间有转折，自检题落在本板块讲次上。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SECTION_ATLAS_LIST,
  atlasTool,
  parseSectionAtlasRoute,
  sectionAtlasHash,
  sectionAtlasOf,
  sectionAtlases,
} from './sectionAtlas.ts';

const TOOLS_DIR = join(import.meta.dirname, '../../../public/tools');
const catalog = JSON.parse(readFileSync(join(TOOLS_DIR, 'catalog.json'), 'utf8')) as {
  sections: { id: string; ordinal: string; name: string; tools: { id: string }[] }[];
};
const SECTION_IDS = catalog.sections.map((section) => section.id);
const STONE_IDS = ['001', '002', '003', '004', '005', '006'];

describe('板块脉络（01–09）', () => {
  it('01–09 九个板块全部注册；每个板块脉络都覆盖目录里该板块的全部讲次，不重不漏', () => {
    expect(sectionAtlases().map((atlas) => atlas.ordinal)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09']);
    expect(sectionAtlases().map((atlas) => atlas.sectionId)).toEqual(['worldview', 'growth', 'decision', 'learning', 'money', 'society', 'leader', 'evolution', 'meta']);
    for (const atlas of SECTION_ATLAS_LIST) {
      const section = catalog.sections.find((item) => item.id === atlas.sectionId);
      expect(section, atlas.sectionId).toBeDefined();
      expect(atlas.ordinal).toBe(section!.ordinal);
      expect(atlas.name).toBe(section!.name);
      const citeIds = section!.tools.map((tool) => tool.id).sort();
      expect(atlas.tools.map((tool) => tool.toolId).sort(), atlas.sectionId).toEqual(citeIds);
      const grouped = atlas.groups.flatMap((group) => group.toolIds);
      expect(grouped.slice().sort(), atlas.sectionId).toEqual(citeIds);
      expect(new Set(grouped).size, atlas.sectionId).toBe(citeIds.length);
      expect(atlas.groups.length, atlas.sectionId).toBeGreaterThanOrEqual(3);
      atlas.groups.forEach((group, index) => {
        const handoff = group.handoff ?? '';
        if (index < atlas.groups.length - 1) expect(handoff.length, `${atlas.sectionId}/${group.key}`).toBeGreaterThan(8);
        else expect(handoff).toBe('');
      });
    }
  });

  it('每一讲的读法都有两段解读、判词、容易读偏、怎么用与自检问句；编号与原文一致', () => {
    for (const atlas of SECTION_ATLAS_LIST) {
      for (const tool of atlas.tools) {
        expect(tool.toolId, atlas.sectionId).toMatch(/^0\d{2}$/);
        expect(tool.name.length, tool.toolId).toBeGreaterThanOrEqual(1);
        expect(tool.role.length, tool.toolId).toBeGreaterThanOrEqual(2);
        expect(tool.question.endsWith('？'), tool.toolId).toBe(true);
        expect(tool.oneLine.length, tool.toolId).toBeGreaterThan(8);
        expect(tool.reading.length, tool.toolId).toBe(atlas.sectionId === 'worldview' ? 3 : 2);
        for (const paragraph of tool.reading) expect(paragraph.length, tool.toolId).toBeGreaterThan(30);
        expect(tool.misread.length, tool.toolId).toBeGreaterThan(8);
        expect(tool.lever.length, tool.toolId).toBeGreaterThan(8);
        expect(tool.ask.endsWith('？'), tool.toolId).toBe(true);
      }
      expect(atlas.title.startsWith(`${atlas.name}：`), atlas.sectionId).toBe(true);
      expect(atlas.thesis.length, atlas.sectionId).toBeGreaterThan(8);
      expect(atlas.close.length, atlas.sectionId).toBeGreaterThan(8);
    }
  });

  it('自检题落在本板块讲次上；01 六块基石保留 overturns，02–09 走统一自检问句', () => {
    for (const atlas of SECTION_ATLAS_LIST) {
      expect(atlas.questions.length, atlas.sectionId).toBeGreaterThanOrEqual(4);
      for (const toolId of atlas.questions) expect(atlasTool(atlas.sectionId, toolId), toolId).not.toBeNull();
    }
    expect(STONE_IDS).toEqual(SECTION_ATLAS_LIST[0]!.tools.map((tool) => tool.toolId));
    for (const stone of SECTION_ATLAS_LIST[0]!.tools) expect(stone.overturns?.length ?? 0).toBeGreaterThan(8);
    expect(SECTION_IDS).toHaveLength(9);
  });

  it('深读路由：`deep/<板块>` 与旧 `diji` 入口都可解析；非法板块回落 null、非法讲次回落全部收起', () => {
    expect(parseSectionAtlasRoute('deep/growth')).toEqual({ sectionId: 'growth', focus: null });
    expect(parseSectionAtlasRoute('deep/decision/028')).toEqual({ sectionId: 'decision', focus: '028' });
    expect(parseSectionAtlasRoute('deep/growth/999')).toEqual({ sectionId: 'growth', focus: null });
    expect(parseSectionAtlasRoute('deep/unknown')).toBeNull();
    expect(parseSectionAtlasRoute('deep')).toBeNull();
    expect(parseSectionAtlasRoute('diji')).toEqual({ sectionId: 'worldview', focus: null });
    expect(parseSectionAtlasRoute('diji/001')).toEqual({ sectionId: 'worldview', focus: '001' });
    expect(parseSectionAtlasRoute('diji/999')).toEqual({ sectionId: 'worldview', focus: null });
    expect(parseSectionAtlasRoute('deep/worldview/006')).toEqual({ sectionId: 'worldview', focus: '006' });
    expect(parseSectionAtlasRoute('jiujiang')).toBeNull();
    expect(parseSectionAtlasRoute('001')).toBeNull();
    expect(parseSectionAtlasRoute(null)).toBeNull();
    expect(sectionAtlasHash('growth')).toBe('#/learn/deep/growth');
    expect(sectionAtlasHash('growth', '009')).toBe('#/learn/deep/growth/009');
    expect(sectionAtlasHash('growth', '999')).toBe('#/learn/deep/growth');
    expect(sectionAtlasHash('nope', '009')).toBe('#/learn/deep/nope');
    expect(sectionAtlasOf('worldview')?.tools).toHaveLength(6);
    expect(sectionAtlasOf('worldview')?.groups.map((group) => group.key)).toEqual(['principle', 'world', 'agent']);
    expect(sectionAtlasOf('growth')?.tools).toHaveLength(15);
    expect(sectionAtlasOf('decision')?.tools).toHaveLength(16);
    expect(sectionAtlasOf('learning')?.tools).toHaveLength(10);
    expect(sectionAtlasOf('money')?.tools).toHaveLength(10);
    expect(sectionAtlasOf('society')?.tools).toHaveLength(14);
    expect(sectionAtlasOf('leader')?.tools).toHaveLength(10);
    expect(sectionAtlasOf('evolution')?.tools).toHaveLength(8);
    expect(sectionAtlasOf('meta')?.tools).toHaveLength(10);
    expect(sectionAtlasOf('unknown')).toBeNull();
  });
});