/**
 * close-card 的纯函数库（可单测）：验收勾选校验、卡尾注、索引状态、CHANGELOG 用户语言校验。
 * CLI 装配在 scripts/close-card.mjs。
 */

const PLACEHOLDER = /^（完成后追加.*?）\s*$/m;
const TAIL_MARK = '## 实际改动与偏差';

/** 解析任务卡档位（`档位：S|M|L`）；未声明返回 null */
export function parseTier(card) {
  const m = /^档位[：:]\s*(S|M|L)\b/m.exec(card);
  return m ? m[1] : null;
}

/** 取某个二级标题下的正文（到下一个二级标题为止） */
function sectionBody(card, heading) {
  const m = new RegExp(`^##\\s*${heading}[^\\n]*$`, 'm').exec(card);
  if (!m) return null;
  const rest = card.slice(m.index + m[0].length);
  const next = rest.search(/^##\s+/m);
  return (next < 0 ? rest : rest.slice(0, next)).trim();
}

const isPlaceholder = (line) => /^[-*]?\s*(<.*>|[（(].*[）)]|待填|TODO)/i.test(line.trim());

/** L 档卡收尾前校验：必须有非空的「拆解与依赖」与「验收证据」 */
export function validateTierArtifacts(card) {
  if (parseTier(card) !== 'L') return null;
  const plan = sectionBody(card, '拆解与依赖');
  const planRows = (plan ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && !l.includes('<') && !/^\|[\s:|-]+\|$/.test(l));
  if (!plan || planRows.length < 2) {
    return 'L 档任务卡缺少「## 拆解与依赖」：先写子目标拆解表（步 / 子目标 / 文件 / 验证 / 依赖）再收尾';
  }
  const evidence = sectionBody(card, '验收证据');
  const evidenceLines = (evidence ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (evidenceLines.length === 0 || !evidenceLines.some((l) => !isPlaceholder(l))) {
    return 'L 档任务卡缺少「## 验收证据」：逐条写验收项对应的测试 / E2E / 截图 / 命令结果（未取得写原因）';
  }
  return null;
}

const BIG_CARD_LIMITS = { files: 25, lines: 1500 };
const BIG_NOTE_FIELDS = ['为何不拆', '回滚顺序', '每步验证'];

/** 解析「## 规模 / 风险」里声明的预估规模（文件数 / 行数）；未写或解析不到为 null */
export function parseDeclaredScale(card) {
  const body = sectionBody(card, '规模\\s*[\\/／]\\s*风险');
  if (!body) return null;
  const files = /(\d+)\s*(?:个)?\s*文件/.exec(body);
  const lines = /(\d+)\s*行/.exec(body);
  return { files: files ? Number(files[1]) : null, lines: lines ? Number(lines[1]) : null };
}

function bigNoteValue(body, label) {
  const m = new RegExp('^[-*]?\\s*(?:\\*\\*|`)?' + label + '(?:\\*\\*|`)?\\s*[:：]\\s*(.+)$', 'm').exec(body);
  return m ? m[1].trim() : '';
}

function bigNoteMissing(body) {
  return BIG_NOTE_FIELDS.filter((label) => {
    const v = bigNoteValue(body, label);
    return !v || isPlaceholder(v) || v === '—' || v === '-' || v === '无';
  });
}

/** 「## 规模说明」三段（为何不拆 / 回滚顺序 / 每步验证）是否齐全且非占位；metrics 用来标「有 / 缺」 */
export function hasBigCardNote(card) {
  const body = sectionBody(card, '规模说明');
  return Boolean(body) && bigNoteMissing(body).length === 0;
}

/** F2 大卡说明：声明预估 > 25 文件或 > 1500 行、或写了「## 规模说明」但三段不齐时拒绝收尾 */
export function validateBigCardArtifacts(card) {
  const scale = parseDeclaredScale(card);
  const implied = Boolean(scale && ((scale.files ?? 0) > BIG_CARD_LIMITS.files || (scale.lines ?? 0) > BIG_CARD_LIMITS.lines));
  const body = sectionBody(card, '规模说明');
  if (!implied && !body) return null;
  if (!body) {
    return `预计规模超过大卡阈值（> ${BIG_CARD_LIMITS.files} 文件或 > ${BIG_CARD_LIMITS.lines} 行，或跨 ≥ 2 模块）：补「## 规模说明」写清 ${BIG_NOTE_FIELDS.join(' / ')} 后再收尾`;
  }
  const missing = bigNoteMissing(body);
  if (missing.length > 0) {
    return `大卡「## 规模说明」缺字段或仍是占位：${missing.join('、')}（写清为何不拆 / 回滚顺序 / 每步验证）`;
  }
  return null;
}

/**
 * 证据门硬校验（治理方案 G1；2027-01-02 A2 批准由软提示升硬门）：
 * M / L 卡收尾要求 .metrics/gate.json 的 head = 当前 HEAD 且 ok=true；
 * 已知失败必须进白名单（e2e/known-fails.json，带卡号与到期日），白名单外的失败不得 --force。
 * 返回 { status, blocking, warning, unwhitelisted }：
 *   missing / stale：缺记录或记录不属于当前 HEAD，blocking=true（可用 --force 记偏差）；
 *   failed：有未列入白名单的失败（或非 E2E 步骤失败），blocking=true 且不得 --force；
 *   whitelisted：失败用例全部命中未过期白名单，放行；
 *   ok / skip：放行。
 */
export function evaluateGate({ tier, gate, head, whitelist = [], today = '' }) {
  if (tier !== 'M' && tier !== 'L') {
    return { status: 'skip', blocking: false, warning: null, unwhitelisted: [] };
  }
  if (!gate || typeof gate !== 'object' || typeof gate.ok !== 'boolean') {
    return {
      status: 'missing',
      blocking: true,
      warning: '未找到 .metrics/gate.json：M/L 卡收尾前必须跑一次 pnpm verify:full（或 --force 记偏差）',
      unwhitelisted: [],
    };
  }
  if (!gate.ok) {
    const steps = gate.failedSteps ?? [];
    const cases = gate.failedCases ?? [];
    const active = (whitelist ?? []).filter(
      (w) => w && typeof w.case === 'string' && (!w.expires || !today || w.expires >= today),
    );
    const covered = (c) => active.some((w) => c.includes(w.case));
    const nonE2e = steps.filter((s) => s !== 'test:e2e' && s !== 'test:bench');
    const unwhitelisted = cases.filter((c) => !covered(c));
    if (nonE2e.length === 0 && cases.length > 0 && unwhitelisted.length === 0) {
      return {
        status: 'whitelisted',
        blocking: false,
        warning: `verify:full 的失败用例均在已知失败白名单内（${cases.length} 例）：${cases.slice(0, 3).join('；')}`,
        unwhitelisted: [],
      };
    }
    const stepText = steps.join('、') || '未知';
    const caseText = (unwhitelisted.length > 0 ? unwhitelisted : cases).slice(0, 3).join('；');
    return {
      status: 'failed',
      blocking: true,
      warning: `最近一次 verify:full 未通过（失败步骤：${stepText}${caseText ? `；失败用例：${caseText}` : ''}）；红即停，修绿或把已知失败写进 e2e/known-fails.json 再收尾`,
      unwhitelisted,
    };
  }
  if (gate.head && head && gate.head !== head) {
    return {
      status: 'stale',
      blocking: true,
      warning: `gate 记录属于 ${String(gate.head).slice(0, 7)}，当前 HEAD ${String(head).slice(0, 7)}：收尾前请重跑 pnpm verify:full（或 --force 记偏差）`,
      unwhitelisted: [],
    };
  }
  return { status: 'ok', blocking: false, warning: null, unwhitelisted: [] };
}

/** 解析任务卡验收清单的勾选情况（`- [ ]` / `- [x]`） */
export function parseChecklist(card) {
  const unchecked = [];
  let checked = 0;
  for (const line of card.split('\n')) {
    const m = /^\s*-\s*\[( |x|X)\]\s*(.*)$/.exec(line);
    if (!m) continue;
    if (m[1] === ' ') unchecked.push(m[2].trim());
    else checked += 1;
  }
  return { checked, unchecked };
}

const CHANGELOG_FORBIDDEN = [
  { re: /\bpnpm\b/i, why: '命令' },
  { re: /\bverify\b/i, why: '命令' },
  { re: /\be2e\b/i, why: '测试术语' },
  { re: /单测|测试用例|回归通过|全绿/, why: '测试术语' },
  { re: /ADR-\d+/, why: '内部编号' },
  { re: /\.(ts|tsx|mjs|css|sql|md)\b/, why: '文件路径' },
  { re: /偏差|验证：|任务卡|守卫|@generated|CHANGELOG/i, why: '工程日志用语' },
  { re: /^[-*]\s/, why: '不要带列表符号' },
];

/**
 * 校验 CHANGELOG 条目是否为「用户语言」：≤ 2 行、每行 ≤ 160 字、不含内部工程用语。
 * 返回 null 表示通过，否则返回中文原因。
 */
export function validateChangelogLine(text) {
  const value = (text ?? '').trim();
  if (!value) return '缺少 --changelog 文案（用户可感知的一句话）';
  const lines = value.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 2) return `CHANGELOG 条目最多 2 行（当前 ${lines.length} 行）`;
  for (const line of lines) {
    if ([...line].length > 160) return `CHANGELOG 单行 ≤ 160 字（当前 ${[...line].length} 字）`;
    for (const rule of CHANGELOG_FORBIDDEN) {
      if (rule.re.test(line)) return `CHANGELOG 条目出现${rule.why}（${rule.re}）：用户更新日志只写可感知的变化`;
    }
  }
  return null;
}

/** 把尾注追加到任务卡「实际改动与偏差」段；force 时自动记一行偏差 */
export function appendCardTail(card, summary, { force = false, uncheckedCount = 0 } = {}) {
  const tail = (summary ?? '').trim();
  const deviation = force && uncheckedCount > 0 ? `偏差：验收未勾 ${uncheckedCount} 项（--force 收尾，未勾项见验收清单）` : '';
  const body = [tail, deviation].filter(Boolean).join('\n');
  if (!body) return { content: card, changed: false };
  const firstLine = body.split('\n')[0];
  if (card.includes(firstLine)) return { content: card, changed: false };
  if (card.includes(TAIL_MARK)) {
    const at = card.indexOf(TAIL_MARK) + TAIL_MARK.length;
    const head = card.slice(0, at);
    const existing = card.slice(at).replace(PLACEHOLDER, '').trimEnd();
    return { content: `${head}\n\n${existing ? `${existing}\n` : ''}${body}\n`, changed: true };
  }
  return { content: `${card.trimEnd()}\n\n${TAIL_MARK}\n\n${body}\n`, changed: true };
}

/** 更新任务卡索引行状态（保留已完成后的括注；未勾选时写入括注） */
export function updateIndexStatus(index, id, status) {
  const rowRe = new RegExp(`^(\\| \\[${id}\\]\\([^)]+\\) \\| [^|]+ \\| )([^|]+)( \\|)$`, 'm');
  const row = index.match(rowRe);
  if (!row) return { content: index, note: '未找到索引行（跳过）', status: null };
  const prev = row[2].trim();
  let next;
  if (prev.startsWith('已完成') && !status.override) next = prev;
  else if (status.override) next = status.override;
  else next = prev.startsWith('已完成') ? prev : '已完成';
  if (next === prev) return { content: index, note: `保持「${prev}」`, status: prev };
  return { content: index.replace(rowRe, `$1${next}$3`), note: `${prev} → ${next}`, status: next };
}

/** 在 CHANGELOG 顶部 Unreleased 的 ### Added 下插入用户语言条目（幂等） */
export function upsertChangelog(changelog, { title, line }) {
  // 只认行首标题，跳过正文 / 引用里以反引号提到的 `## [Unreleased]`
  const heading = /^## \[Unreleased\][^\n]*$/m.exec(changelog);
  if (!heading) return { content: changelog, note: 'CHANGELOG 无 Unreleased 段（跳过）' };
  const unreleasedAt = heading.index;
  const nextVersionAt = changelog.slice(unreleasedAt).search(/\n## /);
  const section = changelog.slice(unreleasedAt, nextVersionAt < 0 ? changelog.length : unreleasedAt + nextVersionAt);
  if (section.includes(`**${title}**：`)) return { content: changelog, note: 'Unreleased 已有该卡条目（跳过）' };
  const bullet = `- **${title}**：${line.replace(/\s*\n+\s*/g, '；').trim()}\n`;
  const addedAt = section.indexOf('### Added');
  if (addedAt >= 0) {
    const insertAt = unreleasedAt + section.indexOf('\n', addedAt) + 1;
    const rest = changelog.slice(insertAt).replace(/^\s*\n/, '');
    return { content: `${changelog.slice(0, insertAt)}\n${bullet}${rest}`, note: 'Unreleased/Added 已追加' };
  }
  const insertAt = unreleasedAt + heading[0].length + 1;
  const rest = changelog.slice(insertAt).replace(/^\s*\n/, '');
  return { content: `${changelog.slice(0, insertAt)}\n### Added\n\n${bullet}\n${rest}`, note: 'Unreleased 新建 Added 并追加' };
}

/** 归档后卡片在 docs/tasks/archive/ 下，相对链接要多退一层 */
export function rewriteLinksForArchive(card) {
  return card.replace(/\]\(\.\.\//g, '](../../');
}

/** 把索引行的任务卡链接改到 archive/<file>（已归档则不变） */
export function pointIndexToArchive(index, id, file) {
  const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(\\| \\[${id}\\]\\()${escaped}(\\) \\|)`);
  if (!re.test(index)) return { content: index, changed: false };
  return { content: index.replace(re, `$1archive/${file}$2`), changed: true };
}
