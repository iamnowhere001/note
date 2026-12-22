/** 更新日志（纯函数）：把仓库根目录的 CHANGELOG.md（Keep a Changelog 格式）解析为设置页可渲染的版本列表 */
export interface ChangelogItem {
  title: string;
  detail: string;
  /** 面向用户的精简摘要：去掉「完成：」前缀、验证 / 偏差等开发备注与纯工程细节 */
  summary: string;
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
const SUMMARY_MAX = 140;
const DEV_SECTION = /(?:偏差|验证|测试与实测|测试|构建|清理|宪章|规范|自测|附注|备注)\s*[：:]/;
const DEV_JARGON =
  /pnpm|verify|e2e|单测|测试|快照|截图|首屏|\bKB\b|红线|守卫|axe|cargo|playwright|vitest|typecheck|契约|\bADR\b|迁移|文档|lockfile|package\.json|\.(?:tsx?|css|mjs|json)\b|localstorage|aria-|src\/|scripts\/|apps\/|packages\/|\bCI\b/i;
const CLAUSE_OPEN = '（(「『《【[';
const CLAUSE_CLOSE = '）)」』》】]';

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

/** 按顶层分句：括号内的分号不切，保留完整说明 */
function splitClauses(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  for (const ch of text) {
    if (CLAUSE_OPEN.includes(ch)) depth += 1;
    else if (CLAUSE_CLOSE.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === '；' || ch === ';' || ch === '。' || ch === '\n')) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : text;
}

/** 把一条 CHANGELOG 说明压成面向用户的短句：去掉开发备注、验证与纯工程细节，最多 140 字 */
export function summarizeDetail(detail: string): string {
  const raw = detail.trim();
  if (!raw) return '';
  let text = raw.replace(/^(?:完成|实现)[：:]\s*/, '');
  const cut = DEV_SECTION.exec(text);
  if (cut) text = text.slice(0, cut.index);
  text = text.replace(/[。；;]+$/g, '').replace(/。；/g, '。').replace(/；；/g, '；');
  const clauses = splitClauses(text)
    .map((clause) => clause.replace(/^[、，,\s]+|[、，,\s]+$/g, '').trim())
    .filter((clause) => clause.length > 0 && !DEV_JARGON.test(clause));
  const fallback = splitClauses(raw)[0] ?? raw;
  return truncate(clauses.length > 0 ? clauses.join('；') : fallback, SUMMARY_MAX);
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
      item = { title, detail: lead ? cleanInline(lead[2] ?? '') : '', summary: '' };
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
    .map((r) => ({
      ...r,
      groups: r.groups
        .filter((g) => g.items.length > 0)
        .map((g) => ({ ...g, items: g.items.map((it) => ({ ...it, summary: summarizeDetail(it.detail) })) })),
    }))
    .filter((r) => r.groups.length > 0);
}