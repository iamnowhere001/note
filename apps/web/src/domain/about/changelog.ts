/** 更新日志（纯函数）：把仓库根目录的 CHANGELOG.md（Keep a Changelog 格式）解析为设置页可渲染的版本列表 */
export interface ChangelogItem {
  title: string;
  detail: string;
}

export interface ChangelogGroup {
  title: string;
  items: ChangelogItem[];
}

export interface ChangelogRelease {
  /** 版本号（未发布时为空字符串） */
  version: string;
  unreleased: boolean;
  date: string | null;
  groups: ChangelogGroup[];
}

const GROUP_NAMES: Record<string, string> = {
  Added: '新增',
  Changed: '变更',
  Deprecated: '废弃',
  Removed: '移除',
  Fixed: '修复',
  Security: '安全',
};

const RELEASE_HEADING = /^##\s+\[([^\]]+)\]\s*(?:[-—–]\s*(\d{4}-\d{2}-\d{2}))?/;
const GROUP_HEADING = /^###\s+(.+?)\s*$/;
const BULLET = /^-\s+(.*)$/;
const NESTED_BULLET = /^\s+[-*]\s+(.*)$/;
const LEAD_BOLD = /^\*\*(.+?)\*\*\s*[：:]?\s*(.*)$/;
const TASK_CODE = /^M\d+(?:-\d+)?\s+/;

/** 去掉行内 Markdown 记号（反引号、加粗、链接只留文字），折叠空白 */
export function cleanInline(text: string): string {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 英文小节名翻成中文；Pending 是仓库内部待办，不属于面向用户的变更，返回 null 跳过 */
function groupTitle(raw: string): string | null {
  const base = (raw.split(/[（(]/)[0] ?? raw).trim();
  if (base === 'Pending') return null;
  return GROUP_NAMES[base] ?? base;
}

export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = [];
  let release: ChangelogRelease | null = null;
  let group: ChangelogGroup | null = null;
  let item: ChangelogItem | null = null;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const releaseMatch = RELEASE_HEADING.exec(line);
    if (releaseMatch) {
      const tag = releaseMatch[1] ?? '';
      const unreleased = tag.toLowerCase() === 'unreleased';
      release = { version: unreleased ? '' : tag, unreleased, date: releaseMatch[2] ?? null, groups: [] };
      releases.push(release);
      group = null;
      item = null;
      continue;
    }
    if (!release) continue;

    const groupMatch = GROUP_HEADING.exec(line);
    if (groupMatch) {
      const title = groupTitle(groupMatch[1] ?? '');
      group = title ? { title, items: [] } : null;
      if (group) release.groups.push(group);
      item = null;
      continue;
    }
    if (!group) continue;

    const nested = NESTED_BULLET.exec(line);
    if (nested) {
      if (item) {
        const text = cleanInline(nested[1] ?? '');
        item.detail = item.detail ? `${item.detail}\n${text}` : text;
      }
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      const rest = bullet[1] ?? '';
      const lead = LEAD_BOLD.exec(rest);
      const rawTitle = lead ? (lead[1] ?? '') : rest;
      const title = cleanInline(rawTitle).replace(TASK_CODE, '');
      item = { title, detail: lead ? cleanInline(lead[2] ?? '') : '' };
      if (title) group.items.push(item);
      continue;
    }

    // 普通续行并入当前条目的说明
    if (item && line.trim() !== '' && /^\s+/.test(rawLine)) {
      const text = cleanInline(line);
      item.detail = item.detail ? `${item.detail} ${text}` : text;
    }
  }

  return releases
    .map((r) => ({ ...r, groups: r.groups.filter((g) => g.items.length > 0) }))
    .filter((r) => r.groups.length > 0);
}