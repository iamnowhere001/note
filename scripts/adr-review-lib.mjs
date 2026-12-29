/**
 * ADR 复审（G4）纯函数库：解析 ADR 头部元信息，并分类出需要月度复审的条目。
 * 输出只进本地 .metrics/adr-review.md（不入库）；结论由人三选一：保留 / 更新 / 废弃。
 */
const HEAD_LINES = 25;

/** 解析 ADR 头部：状态、复审（YYYY-MM + 触发条件）、保护路径 */
export function parseAdrMeta(text) {
  const head = text.split('\n').slice(0, HEAD_LINES).join('\n');
  const statusLine = /^[-*\s]*状态[：:]\s*(.+)$/m.exec(head)?.[1]?.trim() ?? '';
  let status = '未知';
  if (/废弃|拒绝|否决|撤回/.test(statusLine)) status = '废弃';
  else if (/采纳|生效/.test(statusLine)) status = '采纳';
  else if (/提议|草案/.test(statusLine)) status = '提议';
  const rm = /^[-*\s]*复审[：:]\s*(\d{4})-(\d{2})([^\n]*)$/m.exec(head);
  const trigger = (/触发[：:]\s*(.+)/.exec(rm?.[3] ?? '')?.[1] ?? '').trim().replace(/[）)]$/, '');
  const review = rm ? { ym: `${rm[1]}-${rm[2]}`, trigger } : null;
  const protectLine = /^[-*\s]*保护[：:]\s*(.+)$/m.exec(head)?.[1] ?? '';
  const protect = protectLine
    .split(/[,，、]+/)
    .map((s) => s.trim().replace(/^`|`$/g, ''))
    .filter(Boolean);
  return { status, statusLine, review, protect };
}

/** 是否「复审到期」：复审年月 <= 当前年月 */
export function isReviewDue(review, currentYm) {
  return Boolean(review) && review.ym <= currentYm;
}

/**
 * 分类单条采纳 ADR 需要复审的理由。
 * @param {{ meta: ReturnType<typeof parseAdrMeta>, currentYm: string, untouchedDays: number | null, protectedTouches30d: number }} input
 */
export function reviewFlags({ meta, currentYm, untouchedDays, protectedTouches30d }) {
  const flags = [];
  if (!meta.review) flags.push('缺复审日期');
  else if (isReviewDue(meta.review, currentYm)) flags.push('复审到期');
  if (meta.protect.length > 0 && protectedTouches30d > 5) flags.push(`保护文件近 30 天改动 ${protectedTouches30d} 次`);
  if (untouchedDays === null || untouchedDays >= 90) flags.push('90 天未触碰');
  return flags;
}
