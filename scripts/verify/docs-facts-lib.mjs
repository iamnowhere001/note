/**
 * 文档事实守卫的纯函数（scripts/verify/docs-facts.mjs 调用）。
 * 检查「文档里手写的事实」是否与仓库现状一致：ADR 编号/索引/范围、任务卡索引与文件一一对应、首屏体积声明、活文档体量上限。
 * 设计原则：只检查可机检的事实；体量上限按当前基线设棘轮，防止继续增长（收紧需要先拆文档）。
 */

export const DOC_LIMITS = {
  'docs/design/': 520,
  'docs/architecture/': 450,
  'docs/spec/': 1100,
  'docs/': 200,
};

/** 活文档总量预算（不含任务卡 / ADR / 归档）：防止上下文无感膨胀；达到 90%（> 6480 行）后禁止再上调，只能归档 / 合并 / 删减（治理方案 E1）；上调属 A2，须在任务卡写明并经用户批准 */
export const LIVE_DOC_LIMITS = { lines: 7200, files: 50 };
export const LIVE_DOC_ARCHIVE_RATIO = 0.9;

/** 活文档总量：超行数或文件数预算时报错 */
export function checkLiveDocBudget(docLines) {
  const errors = [];
  let lines = 0;
  let files = 0;
  for (const [file, count] of Object.entries(docLines)) {
    if (!file.endsWith('.md')) continue;
    if (file.startsWith('docs/tasks/') || file.startsWith('docs/adr/') || file.startsWith('docs/archive/')) continue;
    lines += count;
    files += 1;
  }
  if (lines > LIVE_DOC_LIMITS.lines) {
    errors.push(`活文档 ${lines} 行 > ${LIVE_DOC_LIMITS.lines} 行预算（不含任务卡 / ADR / 归档）；合并或删减冗余文档后再新增（达 90% 后禁止上调，只能归档 / 合并 / 删减）`);
  }
  if (files > LIVE_DOC_LIMITS.files) {
    errors.push(`活文档 ${files} 个 > ${LIVE_DOC_LIMITS.files} 个预算（不含任务卡 / ADR / 归档）；合并或删除过期文档`);
  }
  return errors;
}

/** 从 docs/adr 文件名提取编号（升序去重） */
export function adrNumbers(adrFiles) {
  const nums = new Set();
  for (const f of adrFiles) {
    const m = /(?:^|\/)docs\/adr\/(\d{4})-[^/]+\.md$/.exec(f) ?? /^(\d{4})-[^/]+\.md$/.exec(f);
    if (m) nums.add(Number(m[1]));
  }
  return [...nums].sort((a, b) => a - b);
}

export function checkAdrFacts({ adrNums, overview, docsIndex, roadmap }) {
  const errors = [];
  const max = adrNums.at(-1) ?? 0;
  const pad = (n) => String(n).padStart(4, '0');
  for (let i = 0; i < adrNums.length; i += 1) {
    if (adrNums[i] !== i + 1) {
      errors.push(`ADR 编号不连续：期望 ${pad(i + 1)}，实际 ${pad(adrNums[i])}`);
      break;
    }
  }
  for (const n of adrNums) {
    if (!new RegExp(`\\.\\./adr/${pad(n)}-`).test(overview)) {
      errors.push(`docs/architecture/overview.md §7 缺少 ADR-${pad(n)} 的链接`);
    }
  }
  const idx = /adr\/0001-\*\.md`?\s*…\s*`?adr\/(\d{4})-\*\.md`?（(\d+)\s*篇/.exec(docsIndex);
  if (idx) {
    if (Number(idx[1]) !== max || Number(idx[2]) !== adrNums.length) {
      errors.push(`docs/README.md 的 ADR 范围写的是 0001–${idx[1]}（${idx[2]} 篇），实际 0001–${pad(max)}（${adrNums.length} 篇）`);
    }
  } else {
    errors.push('docs/README.md 找不到 ADR 范围行（adr/0001-*.md … adr/00NN-*.md（N 篇））');
  }
  for (const [name, text] of [['docs/ROADMAP.md', roadmap], ['docs/README.md', docsIndex]]) {
    for (const m of text.matchAll(/ADR-0001[–-](\d{4})/g)) {
      if (Number(m[1]) !== max) errors.push(`${name} 写 ADR-0001–${m[1]}，实际最大 ADR-${pad(max)}`);
    }
  }
  return errors;
}

/** 任务卡索引与文件一一对应；活区（docs/tasks 根）≤ 3 张 */
export function checkTaskIndex({ indexText, rootCards, archiveCards }) {
  const errors = [];
  const rows = new Map();
  for (const m of indexText.matchAll(/^\| \[(M\d+-\d+)\]\(([^)]+)\) \| [^|]+ \| [^|]+ \|$/gm)) {
    rows.set(m[1], m[2]);
  }
  const idOf = (file) => /^(M\d+-\d+)-/.exec(file)?.[1];
  const all = new Set();
  for (const f of rootCards) {
    const id = idOf(f);
    if (!id) continue;
    all.add(id);
    if (!rows.has(id)) errors.push(`任务卡 ${f} 未登记在 docs/tasks/README.md 索引里`);
    else if (rows.get(id) !== f) errors.push(`索引里 ${id} 的链接是 ${rows.get(id)}，实际活区文件是 ${f}`);
  }
  for (const f of archiveCards) {
    const id = idOf(f);
    if (!id) continue;
    all.add(id);
    if (!rows.has(id)) errors.push(`归档卡 ${f} 未登记在索引里`);
    else if (rows.get(id) !== `archive/${f}`) errors.push(`索引里 ${id} 的链接是 ${rows.get(id)}，实际归档文件是 archive/${f}`);
  }
  for (const id of rows.keys()) {
    if (!all.has(id)) errors.push(`索引行 ${id} 找不到对应的任务卡文件`);
  }
  if (rootCards.length > 3) {
    errors.push(`活区任务卡 ${rootCards.length} 张 > 3：完成后用 pnpm close-card 收尾（自动移入 archive/）`);
  }
  return errors;
}

/** 文档里声明的首屏体积必须与 dist 实测一致（容差 0.15KB）；不写数字则跳过 */
export function checkBudgetClaims(texts, actual) {
  const errors = [];
  if (!actual) return errors;
  for (const [name, text] of Object.entries(texts)) {
    for (const m of text.matchAll(/首屏 JS ([\d.]+)\s*KB\s*\/\s*CSS ([\d.]+)\s*KB/g)) {
      const js = Number(m[1]);
      const css = Number(m[2]);
      if (Math.abs(js - actual.js) > 0.15 || Math.abs(css - actual.css) > 0.15) {
        errors.push(`${name} 写「首屏 JS ${js}KB / CSS ${css}KB」，实测 ${actual.js.toFixed(1)}KB / ${actual.css.toFixed(1)}KB（改为实测值，或删掉数字只写预算上限）`);
      }
    }
  }
  return errors;
}

/** 活文档体量上限：按目录取第一个匹配前缀的上限（长前缀优先） */
export function checkDocSizes(docLines) {
  const errors = [];
  const prefixes = Object.keys(DOC_LIMITS).sort((a, b) => b.length - a.length);
  for (const [file, lines] of Object.entries(docLines)) {
    if (!file.endsWith('.md')) continue;
    if (file.startsWith('docs/tasks/') || file.startsWith('docs/archive/') || file.startsWith('docs/adr/')) continue;
    const prefix = prefixes.find((p) => file.startsWith(p));
    if (!prefix) continue;
    const limit = DOC_LIMITS[prefix];
    if (lines > limit) {
      errors.push(`${file} ${lines} 行 > ${limit} 行上限；拆成子文档并在 docs/README.md 登记（或先与维护者确认上调上限）`);
    }
  }
  return errors;
}
