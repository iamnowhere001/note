/** 板块深读（02–09）纯数据与路由守卫：每个板块的读法要覆盖该板块全部讲次、连到真实存在的地基与板块。 */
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

describe('板块深读（02–09）', () => {
  it('02–09 八个板块全部注册；每个板块深读都覆盖目录里该板块的全部讲次，不重不漏', () => {
    expect(sectionAtlases().map((atlas) => atlas.ordinal)).toEqual(['02', '03', '04', '05', '06', '07', '08', '09']);
    expect(sectionAtlases().map((atlas) => atlas.sectionId)).toEqual(['growth', 'decision', 'learning', 'money', 'society', 'leader', 'evolution', 'meta']);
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
        expect(tool.reading.length, tool.toolId).toBe(2);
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

  it('地基接线指向 001–006 的基石，板块互接指向其他 02–09 板块，自检题落在本板块讲次上', () => {
    for (const atlas of SECTION_ATLAS_LIST) {
      expect(atlas.grounds.length, atlas.sectionId).toBeGreaterThanOrEqual(2);
      for (const ground of atlas.grounds) {
        expect(STONE_IDS, `${atlas.sectionId}/${ground.stoneId}`).toContain(ground.stoneId);
        expect(ground.reason.length, ground.stoneId).toBeGreaterThan(8);
      }
      expect(atlas.bridges.length, atlas.sectionId).toBeGreaterThanOrEqual(2);
      for (const bridge of atlas.bridges) {
        expect(SECTION_IDS.slice(1), bridge.sectionId).toContain(bridge.sectionId);
        expect(bridge.sectionId, atlas.sectionId).not.toBe(atlas.sectionId);
        expect(bridge.reason.length, bridge.sectionId).toBeGreaterThan(8);
      }
      expect(atlas.questions.length, atlas.sectionId).toBeGreaterThanOrEqual(4);
      for (const toolId of atlas.questions) expect(atlasTool(atlas.sectionId, toolId), toolId).not.toBeNull();
    }
  });

  it('深读路由：`#/learn/deep/<板块>` 与 `/deep/<板块>/<讲次>` 可解析，非法板块回落 null、非法讲次回落全部收起', () => {
    expect(parseSectionAtlasRoute('deep/growth')).toEqual({ sectionId: 'growth', focus: null });
    expect(parseSectionAtlasRoute('deep/decision/028')).toEqual({ sectionId: 'decision', focus: '028' });
    expect(parseSectionAtlasRoute('deep/growth/999')).toEqual({ sectionId: 'growth', focus: null });
    expect(parseSectionAtlasRoute('deep/unknown')).toBeNull();
    expect(parseSectionAtlasRoute('deep')).toBeNull();
    expect(parseSectionAtlasRoute('diji')).toBeNull();
    expect(parseSectionAtlasRoute('jiujiang')).toBeNull();
    expect(parseSectionAtlasRoute('001')).toBeNull();
    expect(parseSectionAtlasRoute(null)).toBeNull();
    expect(sectionAtlasHash('growth')).toBe('#/learn/deep/growth');
    expect(sectionAtlasHash('growth', '009')).toBe('#/learn/deep/growth/009');
    expect(sectionAtlasHash('growth', '999')).toBe('#/learn/deep/growth');
    expect(sectionAtlasHash('nope', '009')).toBe('#/learn/deep/nope');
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