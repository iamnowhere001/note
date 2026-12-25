/** 斜杠菜单项与搜索别名（M88-01 / E4）：文案与关键词集中在 design 层，组件与逻辑只引用。 */
import { DOCS_COPY } from './docsCopy.ts';

export type SlashKind =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'
  | 'code'
  | 'table'
  | 'image'
  | 'hr'
  | 'note-ref'
  | 'note-embed'
  | 'doc-link';

export interface SlashItem {
  kind: SlashKind;
  label: string;
  keywords: readonly string[];
}

export const SLASH_ITEMS: readonly SlashItem[] = [
  { kind: 'h1', label: DOCS_COPY.docsSlashHeading1, keywords: ['h1', '标题', 'heading'] },
  { kind: 'h2', label: DOCS_COPY.docsSlashHeading2, keywords: ['h2', '标题', 'heading'] },
  { kind: 'h3', label: DOCS_COPY.docsSlashHeading3, keywords: ['h3', '标题', 'heading'] },
  { kind: 'h4', label: DOCS_COPY.docsSlashHeading4, keywords: ['h4', '标题', 'heading'] },
  { kind: 'h5', label: DOCS_COPY.docsSlashHeading5, keywords: ['h5', '标题', 'heading'] },
  { kind: 'bullet', label: DOCS_COPY.docsSlashBulletList, keywords: ['ul', 'list', '列表'] },
  { kind: 'ordered', label: DOCS_COPY.docsSlashOrderedList, keywords: ['ol', 'number', '列表', '编号'] },
  { kind: 'task', label: DOCS_COPY.docsTaskList, keywords: ['todo', 'check', '清单', '待办'] },
  { kind: 'quote', label: DOCS_COPY.docsSlashQuote, keywords: ['quote', 'blockquote', '引用'] },
  { kind: 'code', label: DOCS_COPY.docsSlashCodeBlock, keywords: ['code', 'fence', '代码'] },
  { kind: 'table', label: DOCS_COPY.docsSlashTable, keywords: ['table', '表格'] },
  { kind: 'image', label: DOCS_COPY.docsSlashImage, keywords: ['image', 'img', 'picture', '图片'] },
  { kind: 'hr', label: DOCS_COPY.docsSlashHr, keywords: ['hr', 'divider', '分割线'] },
  { kind: 'note-ref', label: DOCS_COPY.docsSlashNoteRef, keywords: ['note', 'card', '卡片', '引用'] },
  { kind: 'note-embed', label: DOCS_COPY.docsSlashNoteEmbed, keywords: ['embed', 'note', '卡片', '嵌入'] },
  { kind: 'doc-link', label: DOCS_COPY.docsSlashDocLink, keywords: ['doc', 'document', '文档', '链接'] },
];
/** 块首「+」插入菜单与斜杠菜单同源（M88-03）：共享同一列表，不另维护副本。 */
export const BLOCK_INSERT_ITEMS = SLASH_ITEMS;
