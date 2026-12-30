import { describe, expect, it } from 'vitest';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { parseRich } from '../rich/richText.ts';
import { buildCardsStarterMarkdown, buildDocCardContent, CARD_STARTER_LIMIT, normalizeExcerpt } from './docBridge.ts';

describe('文档摘成卡片（doc: 回链）', () => {
  it('正文转义后与文档回链拼成一张卡片', () => {
    const content = buildDocCardContent({
      docId: 'doc-01',
      docTitle: '2026 年度计划',
      excerpt: '先做最难的事。\r\n\r\n**重点**是 @[反例](doc:x) 与 **粗体**。',
    });
    expect(content).toBe('先做最难的事。\n\n\\**重点\\**是 \\@[反例](doc:x) 与 \\**粗体\\**。\n\n@[2026 年度计划](doc:doc-01)');
    const blocks = parseRich(content);
    const first = blocks[0];
    expect(first?.kind).toBe('flow');
    const lines = first?.kind === 'flow' ? first.lines : [];
    expect(lines[lines.length - 1]).toEqual([{ kind: 'mention', id: 'doc-01', label: '2026 年度计划', target: 'doc' }]);
  });

  it('标题空白时回链仍可解析，空摘录只留回链；标题去方括号', () => {
    expect(buildDocCardContent({ docId: 'd1', docTitle: '  ', excerpt: '  ' })).toBe('@[](doc:d1)');
    expect(buildDocCardContent({ docId: 'd1', docTitle: 'A [B]', excerpt: '摘录' })).toBe('摘录\n\n@[A B](doc:d1)');
  });

  it('normalizeExcerpt 统一换行并压掉多余空行', () => {
    expect(normalizeExcerpt('a  \r\n\r\n\r\n\r\nb\t\n')).toBe('a\n\nb');
  });
});

describe('从卡片起文（素材区 Markdown）', () => {
  it('生成标题 + note 嵌入 + 分隔线，标签不进入嵌入标题', () => {
    const md = buildCardsStarterMarkdown([
      { id: 'n1', content: '第一条想法 #灵感' },
      { id: 'n2', content: '包含 [方括号] 的标题' },
    ]);
    expect(md).toBe(
      `## ${DOCS_COPY.docsStarterHeading}\n\n![第一条想法](note:n1)\n\n![包含 \\[方括号\\] 的标题](note:n2)\n\n---\n`,
    );
  });

  it('空选择返回空串，超过上限只取前 8 张', () => {
    expect(buildCardsStarterMarkdown([])).toBe('');
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, content: `第${i}条` }));
    const md = buildCardsStarterMarkdown(many);
    expect(md.match(/!\[/g)).toHaveLength(CARD_STARTER_LIMIT);
    expect(md).toContain('note:n7');
    expect(md).not.toContain('note:n8');
  });
});
