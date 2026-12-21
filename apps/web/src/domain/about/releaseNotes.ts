/**
 * 更新说明解析（纯函数）：把 `latest.json > notes`（CHANGELOG 对应版本段的 Markdown）整理成可直接展示的纯文本条目。
 * 只取变更列表（`-`/`*`/`+` 开头）并去掉加粗/行内代码标记；没有列表时退化为普通文本行。
 * 每条截断到 140 字符、最多 12 条，避免把整段开发日志塞进横幅。
 */

const MAX_ITEM_CHARS = 140;
const MAX_ITEMS = 12;

function tidyLine(line: string): string {
  return line
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : text;
}

export function parseReleaseNotes(notes: string | null | undefined): string[] {
  if (!notes) return [];
  const bullets: string[] = [];
  const plainLines: string[] = [];
  for (const rawLine of notes.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const bulletMatch = /^[-*+]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      const clean = tidyLine(bulletMatch[1]!);
      if (clean) bullets.push(truncate(clean, MAX_ITEM_CHARS));
    } else {
      const clean = tidyLine(line);
      if (clean) plainLines.push(truncate(clean, MAX_ITEM_CHARS));
    }
  }
  const items = bullets.length > 0 ? bullets : plainLines;
  return items.slice(0, MAX_ITEMS);
}