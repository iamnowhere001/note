/** 生成的思维工具内容（public/tools）完整性守卫：结构、编号、正文、配图文件都存在。 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RelatedDoc, SectionContent, ToolsCatalog } from './types.ts';

const TOOLS_DIR = join(import.meta.dirname, '../../../public/tools');

function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(join(TOOLS_DIR, rel), 'utf8')) as T;
}

const catalog = readJson<ToolsCatalog>('catalog.json');
const related = readJson<Record<string, RelatedDoc>>('related.json');
const sectionOf = (id: string): SectionContent => readJson<SectionContent>(`sections/section-${id}.json`);

describe('思维工具内容目录（由飞书 wiki 导入）', () => {
  it('9 个板块按课程顺序排列，共 99 个编号讲次且编号连续唯一', () => {
    expect(catalog.sections.map((s) => [s.ordinal, s.name, s.tools.length])).toEqual([
      ['01', '基本世界观', 6],
      ['02', '成长战略', 15],
      ['03', '决策判断', 16],
      ['04', '学习教育', 10],
      ['05', '赚钱逻辑', 10],
      ['06', '参与者', 14],
      ['07', '领导者', 10],
      ['08', '演化者', 8],
      ['09', '高观点', 10],
    ]);
    const all = catalog.sections.flatMap((s) => s.tools);
    expect(all.map((t) => t.no)).toEqual(Array.from({ length: 99 }, (_, i) => i + 1));
    expect(all.every((t) => t.id === String(t.no).padStart(3, '0'))).toBe(true);
    expect(new Set(all.map((t) => t.title)).size).toBe(99);
    expect(catalog.bookends.preface.title).toContain('发刊词');
    expect(catalog.bookends.epilogue.title).toContain('探索和生发');
    expect(Object.keys(catalog)).not.toContain('appendix');
    expect(existsSync(join(TOOLS_DIR, 'sections/section-appendix.json'))).toBe(false);
  });

  it('每个工具都带摘要、关键词、桥接画像与足够长的正文', () => {
    for (const section of catalog.sections) {
      const content = sectionOf(section.id);
      for (const tool of section.tools) {
        expect(tool.abstract.length, tool.id).toBeGreaterThan(8);
        expect(tool.keywords.length, tool.id).toBeGreaterThanOrEqual(3);
        expect(tool.profile.length, tool.id).toBeGreaterThan(20);
        expect(tool.minutes, tool.id).toBeGreaterThanOrEqual(3);
        const doc = content.tools.find((item) => item.id === tool.id);
        expect(doc, tool.id).toBeDefined();
        expect(doc!.md.length, tool.id).toBeGreaterThan(4000);
        expect(doc!.md.trimStart().startsWith('#')).toBe(false);
      }
    }
  });

  it('基本世界观 001–006 只保留正文：无配图、无问答与留言与解读尾注，目录元数据与正文同步', () => {
    const content = sectionOf('worldview');
    const metas = catalog.sections[0]!.tools;
    expect(content.tools.map((t) => t.id)).toEqual(['001', '002', '003', '004', '005', '006']);
    for (const tool of content.tools) {
      expect(tool.md, tool.id).not.toContain('![');
      expect(tool.md, tool.id).not.toContain('问答与留言');
      expect(tool.md, tool.id).not.toContain('核心洞见');
      expect(tool.md, tool.id).not.toContain('金句提炼');
      expect(tool.md, tool.id).not.toContain('dedao.cn');
      expect(tool.md.startsWith('《现代思维工具课》'), tool.id).toBe(tool.id === '001');
      expect(tool.md.length, tool.id).toBeGreaterThan(4000);
      expect(tool.md.length, tool.id).toBeLessThan(5200);
      const meta = metas.find((item) => item.id === tool.id)!;
      expect(meta.chars, tool.id).toBe(tool.chars);
      expect(meta.minutes, tool.id).toBe(tool.minutes);
      expect(meta.keywords, tool.id).toEqual(tool.keywords);
      expect(meta.profile, tool.id).toBe(tool.profile);
      expect(tool.minutes, tool.id).toBeLessThanOrEqual(15);
    }
  });

  it('02–09 的 93 讲也只保留正文：无配图、无问答与留言与解读尾注，目录元数据与正文同步', () => {
    const metas = catalog.sections.slice(1).flatMap((section) => section.tools);
    expect(metas.length).toBe(93);
    for (const section of catalog.sections.slice(1)) {
      const content = sectionOf(section.id);
      for (const tool of content.tools) {
        expect(tool.md, tool.id).not.toContain('![');
        expect(tool.md, tool.id).not.toMatch(/^#{2,6}\s*\**\s*(?:问答与留言|问答与读者留言|回答与留言)/m);
        expect(tool.md, tool.id).not.toContain('dedao.cn');
        expect(tool.md.length, tool.id).toBeGreaterThan(4000);
        expect(tool.md.length, tool.id).toBeLessThan(8500);
        const meta = metas.find((item) => item.id === tool.id)!;
        expect(meta.chars, tool.id).toBe(tool.chars);
        expect(meta.minutes, tool.id).toBe(tool.minutes);
        expect(meta.keywords, tool.id).toEqual(tool.keywords);
        expect(meta.profile, tool.id).toBe(tool.profile);
        expect(tool.minutes, tool.id).toBeLessThanOrEqual(22);
      }
    }
  });

  it('延伸阅读（22 篇）与卷首卷尾正文齐全', () => {
    expect(Object.keys(related).length).toBe(22);
    for (const doc of Object.values(related)) {
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.md.length).toBeGreaterThan(500);
    }
    let relatedRefs = 0;
    for (const section of catalog.sections) {
      for (const tool of section.tools) {
        for (const item of tool.related ?? []) {
          relatedRefs += 1;
          expect(related[item.id], item.id).toBeDefined();
          expect(related[item.id]!.title).toBe(item.title);
        }
      }
    }
    expect(relatedRefs).toBe(22);

    const bookends = sectionOf('bookends');
    expect(bookends.pages?.preface?.md.length).toBeGreaterThan(2000);
    expect(bookends.pages?.epilogue?.md.length).toBeGreaterThan(2000);
  });

  it('全部正文不再含配图，public/tools 下没有 img 目录', () => {
    const docs = [
      ...catalog.sections.flatMap((s) => {
        const content = sectionOf(s.id);
        return [...content.tools, ...(content.extras ?? [])].map((d) => d.md);
      }),
      ...sectionOf('bookends').pages ? Object.values(sectionOf('bookends').pages!).map((p) => p.md) : [],
      ...Object.values(related).map((d) => d.md),
    ];
    for (const md of docs) {
      expect(md).not.toContain('![');
      expect(md).not.toContain('tools/img/');
    }
    expect(existsSync(join(TOOLS_DIR, 'img'))).toBe(false);
  });

  it('学习教育板块包含 10 讲，且附加文档（加餐 / 工程化设计手册）归入对应板块', () => {
    const learning = catalog.sections.find((s) => s.id === 'learning')!;
    expect(learning.tools.map((t) => t.no)).toEqual([38, 39, 40, 41, 42, 43, 44, 45, 46, 47]);
    const extras = catalog.sections.flatMap((s) => (s.extras ?? []).map((e) => e.title));
    expect(extras).toEqual(['万维钢：5个思维工具，加速自我成长', '工程化设计手册']);
    expect(sectionOf('worldview').extras ?? []).toEqual([]);
    for (const section of catalog.sections) {
      if (!section.extras || section.extras.length === 0) continue;
      const content = sectionOf(section.id);
      expect(content.extras?.length).toBe(section.extras.length);
    }
  });
});