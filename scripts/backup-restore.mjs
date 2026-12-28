#!/usr/bin/env node
/**
 * 逻辑备份恢复（v3.0 §7 / ADR-0004）：从 R2 或本地目录读取分片，校验哈希与计数，生成可导入空 D1 的 SQL。
 * 用法：
 *   pnpm backup:restore --from dir --dir ./backup --date 2026-12-19 --sql-out restore.sql
 *   pnpm backup:restore --from r2 --date 2026-12-19 [--bucket note-files] [--db note-db] [--config wrangler.selfhost.toml]
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function wordCountOf(content) {
  return [...content.replace(/\s+/gu, '')].length;
}

function findPartFile(dir, n) {
  const candidates = [
    join(dir, 'parts', `${n}.gz`),
    join(dir, `${n}.gz`),
    join(dir, `part-${n}.gz`),
  ];
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error(`找不到分片 ${n}（已查找：${candidates.join(', ')}）`);
  return hit;
}

function readManifest(dir) {
  const candidates = [join(dir, 'manifest.json'), join(dir, '..', 'manifest.json')];
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error(`找不到 manifest.json（已查找：${candidates.join(', ')}）`);
  return JSON.parse(readFileSync(hit, 'utf8'));
}

function loadFromDir(dir, date) {
  const manifest = readManifest(dir);
  const parts = manifest.parts.map((p) => {
    const file = findPartFile(dir, p.n);
    const data = readFileSync(file);
    if (data.length !== p.bytes) throw new Error(`分片 ${p.n} 字节数不一致：${data.length} ≠ ${p.bytes}`);
    if (sha256Hex(data) !== String(p.sha256).toLowerCase()) throw new Error(`分片 ${p.n} 校验和不一致`);
    return { ...p, data };
  });
  return { manifest, parts, date };
}

function loadFromR2(opts) {
  const bucket = opts.bucket ?? 'note-files';
  const dir = mkdtempSync(join(tmpdir(), 'note-restore-'));
  const wrangler = process.env.WRANGLER_CMD ?? 'wrangler';
  const extra = opts.config ? ['--config', String(opts.config)] : [];
  const getObject = (key, file) => {
    execFileSync(wrangler, ['r2', 'object', 'get', `${bucket}/${key}`, '--file', file, ...extra], { stdio: 'pipe' });
  };
  const manifestFile = join(dir, 'manifest.json');
  getObject(`backups/${opts.date}/manifest.json`, manifestFile);
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  mkdirSync(join(dir, 'parts'), { recursive: true });
  for (const p of manifest.parts) {
    getObject(`backups/${opts.date}/parts/${p.n}.gz`, join(dir, 'parts', `${p.n}.gz`));
  }
  return loadFromDir(dir, opts.date);
}

function parseBackup(loaded) {
  const meta = { version: 0 };
  const notes = [];
  const revisions = [];
  const settings = [];
  const attachments = [];
  const changes = [];
  const kbs = [];
  const docs = [];
  for (const part of loaded.parts) {
    const text = gunzipSync(part.data).toString('utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      if (row.type === 'meta') Object.assign(meta, row);
      else if (row.type === 'note') notes.push(row);
      else if (row.type === 'revision') revisions.push(row);
      else if (row.type === 'setting') settings.push(row);
      else if (row.type === 'attachment') attachments.push(row);
      else if (row.type === 'change') changes.push(row);
      else if (row.type === 'kb') kbs.push(row);
      else if (row.type === 'doc') docs.push(row);
    }
  }
  if (meta.version !== 1) throw new Error(`不支持的备份版本：${meta.version}`);
  return { meta, notes, revisions, settings, attachments, changes, kbs, docs };
}

function computeCounts(parsed) {
  let words = 0;
  for (const n of parsed.notes) if (n.deletedAt === null) words += wordCountOf(n.content);
  const lastSeq = parsed.changes.reduce((m, c) => Math.max(m, c.seq), 0);
  return {
    notes: parsed.notes.length,
    words,
    attachments: parsed.attachments.length,
    lastSeq,
    knowledgeBases: parsed.kbs.length,
    docs: parsed.docs.length,
  };
}

function verifyCounts(counts, manifest) {
  const mismatches = [];
  for (const key of ['notes', 'words', 'attachments', 'lastSeq', 'knowledgeBases', 'docs']) {
    const declared = manifest.counts?.[key];
    if (declared !== undefined && declared !== counts[key]) {
      mismatches.push(`${key}: 实际 ${counts[key]} ≠ manifest ${declared}`);
    }
  }
  if (mismatches.length > 0) throw new Error(`备份计数核对失败：${mismatches.join('；')}`);
}

function sqlValue(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function buildRestoreSql(parsed) {
  const lines = ['PRAGMA foreign_keys = OFF;'];
  const exportedAt = Date.parse(parsed.meta.exportedAt ?? '') || 0;
  for (const n of parsed.notes) {
    lines.push(
      `INSERT OR REPLACE INTO notes (id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, rev, last_device_id) VALUES (${[
        sqlValue(n.id),
        sqlValue(n.content),
        sqlValue(n.createdAt),
        sqlValue(n.clientCreatedAt),
        sqlValue(n.updatedAt),
        n.pinned ? 1 : 0,
        sqlValue(n.deletedAt),
        sqlValue(n.conflictOf),
        sqlValue(JSON.stringify(n.attachmentIds ?? [])),
        sqlValue(n.rev),
        sqlValue('restore'),
      ].join(', ')});`,
    );
  }
  for (const r of parsed.revisions) {
    lines.push(
      `INSERT OR REPLACE INTO note_revisions (note_id, rev, content, pinned, deleted_at, attachments_json, updated_at, device_id) VALUES (${[
        sqlValue(r.noteId),
        sqlValue(r.rev),
        sqlValue(r.content),
        r.pinned ? 1 : 0,
        sqlValue(r.deletedAt),
        sqlValue(JSON.stringify(r.attachmentIds ?? [])),
        sqlValue(r.updatedAt),
        sqlValue(r.deviceId ?? 'restore'),
      ].join(', ')});`,
    );
  }
  for (const s of parsed.settings) {
    lines.push(
      `INSERT OR REPLACE INTO settings (id, value_json, rev, updated_at) VALUES (1, ${sqlValue(JSON.stringify(s.value))}, ${sqlValue(s.rev)}, ${sqlValue(s.updatedAt)});`,
    );
  }
  for (const kb of parsed.kbs) {
    lines.push(
      `INSERT OR REPLACE INTO knowledge_bases (id, title, description, icon, sort_order, pinned, created_at, updated_at, deleted_at, rev, last_device_id) VALUES (${[
        sqlValue(kb.id),
        sqlValue(kb.title),
        sqlValue(kb.description ?? ''),
        sqlValue(kb.icon ?? null),
        sqlValue(kb.sortOrder ?? 0),
        kb.pinned ? 1 : 0,
        sqlValue(kb.createdAt),
        sqlValue(kb.updatedAt),
        sqlValue(kb.deletedAt),
        sqlValue(kb.rev ?? 1),
        sqlValue('restore'),
      ].join(', ')});`,
    );
  }
  for (const d of parsed.docs) {
    lines.push(
      `INSERT OR REPLACE INTO docs (id, kb_id, parent_id, title, content, icon, attachments_json, sort_order, pinned, created_at, client_created_at, updated_at, deleted_at, conflict_of, rev, last_device_id) VALUES (${[
        sqlValue(d.id),
        sqlValue(d.kbId),
        sqlValue(d.parentId),
        sqlValue(d.title ?? ''),
        sqlValue(d.content ?? ''),
        sqlValue(d.icon ?? null),
        sqlValue(JSON.stringify(d.attachmentIds ?? [])),
        sqlValue(d.sortOrder ?? 0),
        d.pinned ? 1 : 0,
        sqlValue(d.createdAt),
        sqlValue(d.clientCreatedAt ?? d.createdAt),
        sqlValue(d.updatedAt),
        sqlValue(d.deletedAt),
        sqlValue(d.conflictOf ?? null),
        sqlValue(d.rev ?? 1),
        sqlValue('restore'),
      ].join(', ')});`,
    );
  }
  for (const a of parsed.attachments) {
    lines.push(
      `INSERT OR REPLACE INTO attachments (id, note_id, doc_id, mime, bytes, sha256, thumb_sha256, created_at, detached_at) VALUES (${[
        sqlValue(a.id),
        sqlValue(a.noteId),
        sqlValue(a.docId ?? null),
        sqlValue(a.mime),
        sqlValue(a.bytes),
        sqlValue(a.sha256),
        sqlValue(a.thumbSha256),
        sqlValue(exportedAt),
        'NULL',
      ].join(', ')});`,
    );
  }
  for (const c of parsed.changes) {
    lines.push(
      `INSERT OR REPLACE INTO changes (seq, entity_type, entity_id, op, rev, created_at) VALUES (${[
        sqlValue(c.seq),
        sqlValue(c.entityType),
        sqlValue(c.entityId),
        sqlValue(c.op),
        sqlValue(c.rev),
        sqlValue(c.createdAt),
      ].join(', ')});`,
    );
  }
  const lastSeq = parsed.changes.reduce((m, c) => Math.max(m, c.seq), 0);
  if (lastSeq > 0) {
    lines.push(`DELETE FROM sqlite_sequence WHERE name = 'changes';`);
    lines.push(`INSERT INTO sqlite_sequence (name, seq) VALUES ('changes', ${lastSeq});`);
  }
  return `${lines.join('\n')}\n`;
}

function applySql(sqlFile, opts) {
  const wrangler = process.env.WRANGLER_CMD ?? 'wrangler';
  const args = ['d1', 'execute', String(opts.db ?? 'note-db'), '--file', sqlFile];
  args.push(opts.local ? '--local' : '--remote');
  if (opts.config) args.push('--config', String(opts.config));
  execFileSync(wrangler, args, { stdio: 'inherit' });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.date || !DATE_RE.test(String(args.date))) {
    throw new Error('必须提供 --date YYYY-MM-DD');
  }
  const from = String(args.from ?? 'dir');
  if (from !== 'dir' && from !== 'r2') throw new Error('--from 只支持 dir 或 r2');
  const loaded = from === 'r2' ? loadFromR2(args) : loadFromDir(resolve(String(args.dir ?? '.')), String(args.date));
  const parsed = parseBackup(loaded);
  const counts = computeCounts(parsed);
  verifyCounts(counts, loaded.manifest);
  const sql = buildRestoreSql(parsed);
  let sqlFile = null;
  if (args['sql-out']) {
    sqlFile = resolve(String(args['sql-out']));
    writeFileSync(sqlFile, sql);
  }
  const shouldApply = args.apply || (from === 'r2' && !args['sql-out'] && !args['dry-run']);
  if (shouldApply && !args['dry-run']) {
    if (!sqlFile) {
      sqlFile = join(mkdtempSync(join(tmpdir(), 'note-restore-sql-')), 'restore.sql');
      writeFileSync(sqlFile, sql);
    }
    applySql(sqlFile, args);
  }
  process.stdout.write(
    `${JSON.stringify({ ok: true, date: args.date, parts: loaded.parts.length, counts, sql: sqlFile, applied: Boolean(shouldApply && !args['dry-run']) })}\n`,
  );
}

try {
  main();
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
}
