import { describe, expect, it } from 'vitest';
import { DOC_TEMPLATES, buildDocTemplate, getDocTemplate, type DocTemplateId } from './docTemplates.ts';

describe('空白文档起笔模板（M175-03）', () => {
  it('四个模板固定为决策记录 / 读书笔记 / 项目复盘 / 周记', () => {
    expect(DOC_TEMPLATES.map((t) => t.id)).toEqual(['decision', 'reading', 'retro', 'weekly']);
    expect(DOC_TEMPLATES.map((t) => t.label)).toEqual(['决策记录', '读书笔记', '项目复盘', '周记']);
  });

  it('每个模板都是以二级标题起头的纯 Markdown，至少三节，不含 HTML 与代码围栏', () => {
    for (const template of DOC_TEMPLATES) {
      const body = buildDocTemplate(template.id);
      expect(body.startsWith('## '), template.id).toBe(true);
      expect(body.trimEnd().endsWith('：') || body.trimEnd().endsWith('-'), template.id).toBe(true);
      expect(body.match(/^## /gm)?.length ?? 0, template.id).toBeGreaterThanOrEqual(3);
      expect(body, template.id).not.toMatch(/<[a-z]|```/i);
    }
  });

  it('每个模板正文互不相同且不含未替换的占位符', () => {
    const bodies = DOC_TEMPLATES.map((t) => buildDocTemplate(t.id));
    expect(new Set(bodies).size).toBe(DOC_TEMPLATES.length);
    for (const body of bodies) {
      expect(body).not.toMatch(/\{\{|TODO|undefined|NaN/);
    }
  });

  it('未知模板 id 抛错，而不是静默返回空正文', () => {
    expect(() => getDocTemplate('nope' as DocTemplateId)).toThrow('未知文档模板');
  });
});
