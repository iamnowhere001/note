/** 按标签导出单个 Markdown（M6-08）：客户端纯函数，筛选口径与标签页一致。 */
import { uniqueTags } from '@note/core';
import type { LocalNote } from '@note/sync';
import { filterByTag } from '../notes/view.ts';

export interface TagMarkdownResult {
  filename: string;
  markdown: string;
  count: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocal(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 文件名净化：去掉路径分隔与非法字符、空白折叠为 `-`，空结果回落 tag */
export function safeTagFileName(tagName: string): string {
  const cleaned = tagName
    .replace(/^#/, '')
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return cleaned.length > 0 ? [...cleaned].slice(0, 40).join('') : 'tag';
}

export function tagExportFileName(tagName: string, now = Date.now()): string {
  return `note-${safeTagFileName(tagName)}-${dayKey(now)}.md`;
}

/**
 * 导出某个标签下的卡片为 Markdown：
 * - `includeChildren` 为 true 时包含自身与所有子标签（与标签页「含子标签」一致），否则仅此标签
 * - 排除回收站卡片，按创建时间升序排列
 */
export function renderTagMarkdown(
  notes: LocalNote[],
  tagName: string,
  opts: { includeChildren?: boolean; now?: number } = {},
): TagMarkdownResult {
  const includeChildren = opts.includeChildren ?? false;
  const now = opts.now ?? Date.now();
  const name = tagName.replace(/^#/, '');
  const query = includeChildren ? `${name}/*` : name;
  const picked = filterByTag(notes, query).sort(
    (a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1),
  );
  const lines: string[] = [
    `# #${name}`,
    '',
    `> 导出时间：${formatLocal(now)} · 共 ${picked.length} 张卡片`,
    '',
  ];
  for (const note of picked) {
    lines.push(`## ${formatLocal(note.createdAt)}`, '', note.content, '');
    const tags = uniqueTags(note.content);
    if (tags.length > 0) lines.push(`标签：${tags.map((t) => `#${t.name}`).join(' ')}`, '');
    if (note.attachmentIds.length > 0) {
      lines.push(note.attachmentIds.map((id) => `![图片](attachments/${id})`).join('\n'), '');
    }
  }
  return {
    filename: tagExportFileName(tagName, now),
    markdown: `${lines.join('\n').trimEnd()}\n`,
    count: picked.length,
  };
}
