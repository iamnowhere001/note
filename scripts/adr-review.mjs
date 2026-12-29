#!/usr/bin/env node
/**
 * 月度 ADR 复审清单（pnpm adr:review → .metrics/adr-review.md，本地不入库）。
 * 列出采纳 ADR 中：缺复审日期 / 复审到期 / 90 天未触碰 / 保护文件近 30 天改动 > 5 次的条目；
 * 每条结论由人三选一：保留 / 更新 / 废弃（写回复审字段或建卡）。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAdrMeta, reviewFlags } from './adr-review-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DAY = 86400000;
const now = new Date();
const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const dir = join(root, 'docs/adr');
const files = readdirSync(dir)
  .filter((f) => /^\d{4}-.*\.md$/.test(f))
  .sort();

const counts = { 采纳: 0, 提议: 0, 废弃: 0, 未知: 0 };
const rows = [];
for (const file of files) {
  const text = readFileSync(join(dir, file), 'utf8');
  const meta = parseAdrMeta(text);
  counts[meta.status] = (counts[meta.status] ?? 0) + 1;
  if (meta.status !== '采纳') continue;
  const path = `docs/adr/${file}`;
  const last = git(['log', '-1', '--format=%cs', '--', path]).trim();
  const untouchedDays = last ? Math.round((now.getTime() - new Date(`${last}T00:00:00Z`).getTime()) / DAY) : null;
  let protectedTouches30d = 0;
  if (meta.protect.length > 0) {
    const out = git(['log', '--since=30.days', '--format=%h', '--', ...meta.protect]).trim();
    protectedTouches30d = out ? out.split('\n').length : 0;
  }
  const flags = reviewFlags({ meta, currentYm, untouchedDays, protectedTouches30d });
  if (flags.length > 0) rows.push({ id: file.slice(0, 4), file, meta, last, flags });
}

typeReport();
function typeReport() {
  const lines = [
    '# ADR 复审清单（本地生成，不入库）',
    '',
    `> 生成：${now.toISOString().slice(0, 10)} · \`pnpm adr:review\` → 本文件；结论三选一：保留 / 更新 / 废弃。`,
    `> 头部约定：\`复审：YYYY-MM（触发：<条件>）\`、可选 \`保护：路径[, 路径]\`；月度逐条处理「需处理」清单。`,
    '',
    `- ADR 总数 ${files.length}：采纳 ${counts.采纳} / 提议 ${counts.提议} / 废弃 ${counts.废弃}${counts.未知 ? ` / 未知 ${counts.未知}` : ''}`,
    `- 需处理 ${rows.length} 张（缺复审日期 ${rows.filter((r) => r.flags.includes('缺复审日期')).length}、到期 ${rows.filter((r) => r.flags.includes('复审到期')).length}、90 天未触碰 ${rows.filter((r) => r.flags.includes('90 天未触碰')).length}、保护文件热点 ${rows.filter((r) => r.flags.some((f) => f.startsWith('保护文件'))).length}）`,
    '',
    '| ADR | 复审 | 最近改动 | 需复审原因 | 结论（保留 / 更新 / 废弃） |',
    '|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.id} | ${r.meta.review ? `${r.meta.review.ym}${r.meta.review.trigger ? `（${r.meta.review.trigger}）` : ''}` : '—'} | ${r.last || '—'} | ${r.flags.join('；')} |  |`,
    ),
    '',
  ];
  mkdirSync(join(root, '.metrics'), { recursive: true });
  writeFileSync(join(root, '.metrics', 'adr-review.md'), lines.join('\n'));
  console.log(
    `ADR_REVIEW_OK：${files.length} 篇（采纳 ${counts.采纳} / 提议 ${counts.提议} / 废弃 ${counts.废弃}${counts.未知 ? ` / 未知 ${counts.未知}` : ''}）；需处理 ${rows.length} 张；写入 .metrics/adr-review.md（不入库）`,
  );
}
