/** 卡片引用 / 嵌入与文档内链选择器纯逻辑（M88-04）：本机搜索过滤（最多 8 条）与插入源文本生成。 */
import type { LocalDoc, LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { splitCardTags } from '../notes/view.ts';

export type RefPickerKind = 'note-ref' | 'note-embed' | 'doc-link';

export interface RefOption {
  id: string;
  label: string;
}

const LIMIT = 8;

/** 卡片摘要：去标签块、折叠空白、截断加省略号；空卡片给现有空态文案 */
export function summarizeCard(content: string, max = 28): string {
  const { body } = splitCardTags(content);
  const line = body.replace(/\s+/g, ' ').trim();
  if (line.length === 0) return DOCS_COPY.noteEmbedEmpty;
  return line.length > max ? `${line.slice(0, max).trimEnd()}…` : line;
}

/** 搜索候选：排除已删除；卡片按内容、文档按标题与正文匹配；最多 8 条 */
export function searchRefOptions(
  kind: RefPickerKind,
  notes: readonly LocalNote[],
  docs: readonly LocalDoc[],
  query: string,
  limit = LIMIT,
): RefOption[] {
  const q = query.trim().toLowerCase();
  if (kind === 'doc-link') {
    return docs
      .filter((d) => d.deletedAt === null)
      .filter((d) => {
        if (q.length === 0) return true;
        return (d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q));
      })
      .slice(0, limit)
      .map((d) => ({ id: d.id, label: d.title.trim().length > 0 ? d.title.trim() : DOCS_COPY.docsUnnamed }));
  }
  return notes
    .filter((n) => n.deletedAt === null)
    .filter((n) => q.length === 0 || n.content.toLowerCase().includes(q))
    .slice(0, limit)
    .map((n) => ({ id: n.id, label: summarizeCard(n.content) }));
}

function escapeLabel(label: string): string {
  return label.replace(/[\\[\]]/g, '\\$&');
}

/** 生成插入的 Markdown 源：note 引用 / note 嵌入 / doc 内链 */
export function refInsertMarkdown(kind: RefPickerKind, option: RefOption): string {
  const label = escapeLabel(option.label);
  if (kind === 'note-ref') return `[${label}](note:${option.id})`;
  if (kind === 'note-embed') return `![${label}](note:${option.id})`;
  return `[${label}](doc:${option.id})`;
}
