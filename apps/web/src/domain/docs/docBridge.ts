/** 卡片 ↔ 文档互生纯逻辑（M172-01 / ADR-0064）：文档摘成卡片（带 doc: 回链）与从卡片起文（素材区 Markdown）。 */
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docMentionMarkup, escapeRichText } from '../rich/richText.ts';
import { summarizeCard } from './refPicker.ts';

/** 从卡片起文一次最多带入的卡片数（与引用选择器上限一致） */
export const CARD_STARTER_LIMIT = 8;

export interface DocCardInput {
  docId: string;
  docTitle: string;
  excerpt: string;
}

export interface StarterCardInput {
  id: string;
  content: string;
}

/** 规整摘录：统一换行、去行尾空白、压缩多余空行（最多保留一个空行） */
export function normalizeExcerpt(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 摘成卡片：转义后的摘录正文（如有）+ 空行 + `@[文档标题](doc:id)` 回链 */
export function buildDocCardContent(input: DocCardInput): string {
  const body = normalizeExcerpt(input.excerpt);
  const ref = docMentionMarkup(input.docId, input.docTitle);
  return body.length > 0 ? `${escapeRichText(body)}\n\n${ref}` : ref;
}

/** 从卡片起文：把所选卡片拼成素材区（标题 + note 嵌入 + 分隔线留白），最多 CARD_STARTER_LIMIT 张 */
export function buildCardsStarterMarkdown(cards: readonly StarterCardInput[]): string {
  const picked = cards.slice(0, CARD_STARTER_LIMIT);
  if (picked.length === 0) return '';
  const lines: string[] = [`## ${DOCS_COPY.docsStarterHeading}`, ''];
  for (const card of picked) {
    const label = summarizeCard(card.content).replace(/[\\[\]]/g, '\\$&');
    lines.push(`![${label}](note:${card.id})`, '');
  }
  lines.push('---', '');
  return lines.join('\n');
}
