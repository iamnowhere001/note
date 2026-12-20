import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { InMemoryStore } from '@note/sync';
import { SERVER_MIGRATIONS } from '../../../../../packages/db/src/server.ts';
import { buildBackupParts } from './backup.ts';

const ROOT = resolve(fileURLToPath(new URL('../../../../../', import.meta.url)));
const SCRIPT = join(ROOT, 'scripts/backup-restore.mjs');

function makeStore(): InMemoryStore {
  const store = new InMemoryStore();
  store.putNote({
    id: 'note-1',
    content: '备份恢复测试 卡片',
    createdAt: 1000,
    clientCreatedAt: 1000,
    updatedAt: 1500,
    pinned: true,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: ['att-1'],
    serverRev: 3,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
  });
  store.putSetting({ value: { theme: 'light' }, serverRev: 2, dirty: false, localEditSeq: 0, pending: null });
  store.putMeta({ ...store.getMeta(), cursor: 7 });
  return store;
}

async function writeBackupDir(): Promise<{ dir: string; counts: Record<string, number> }> {
  const store = makeStore();
  const built = await buildBackupParts(store, {
    exportedAt: '2026-12-19T00:00:00.000Z',
    attachmentMeta: () => ({ mime: 'image/png', bytes: 9, sha256: 'a'.repeat(64), thumbSha256: null }),
  });
  const dir = mkdtempSync(join(tmpdir(), 'note-backup-test-'));
  mkdirSync(join(dir, 'parts'), { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(built.manifest));
  for (const p of built.parts) writeFileSync(join(dir, 'parts', `${p.n}.gz`), p.data);
  return { dir, counts: built.manifest.counts as unknown as Record<string, number> };
}

describe('pnpm backup:restore 演练（dir 来源）', () => {
  it('校验分片与计数后生成恢复空实例的 SQL，计数与备份一致', async () => {
    const { dir, counts } = await writeBackupDir();
    const sqlOut = join(dir, 'restore.sql');
    const out = execFileSync(
      process.execPath,
      [SCRIPT, '--from', 'dir', '--dir', dir, '--date', '2026-12-19', '--sql-out', sqlOut],
      { cwd: ROOT, encoding: 'utf8' },
    );
    const summary = JSON.parse(out.trim()) as { ok: boolean; counts: Record<string, number>; applied: boolean; parts: number };
    expect(summary.ok).toBe(true);
    expect(summary.applied).toBe(false);
    expect(summary.counts).toMatchObject(counts);
    const sql = readFileSync(sqlOut, 'utf8');
    expect(sql).toContain("INSERT OR REPLACE INTO notes (id, content");
    expect(sql).toContain("INSERT OR REPLACE INTO note_revisions");
    expect(sql).toContain("INSERT OR REPLACE INTO settings");
    expect(sql).toContain("INSERT OR REPLACE INTO attachments");
    expect(sql).toContain("INSERT OR REPLACE INTO changes");
    expect(sql).toContain("INSERT INTO sqlite_sequence (name, seq) VALUES ('changes', 2)");

    // 用真实服务端迁移建空库，执行恢复 SQL 后核对各表计数
    const db = new DatabaseSync(':memory:');
    for (const m of SERVER_MIGRATIONS) db.exec(m.sql);
    db.exec(sql);
    const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(count('notes')).toBe(1);
    expect(count('note_revisions')).toBe(1);
    expect(count('settings')).toBe(1);
    expect(count('attachments')).toBe(1);
    expect(count('changes')).toBe(2);
    const seq = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'changes'").get() as { seq: number };
    expect(seq.seq).toBe(2);
    const note = db.prepare('SELECT content, attachments_json, rev FROM notes WHERE id = ?').get('note-1') as {
      content: string;
      attachments_json: string;
      rev: number;
    };
    expect(note).toMatchObject({ content: '备份恢复测试 卡片', attachments_json: '["att-1"]', rev: 3 });
  });

  it('manifest 计数与内容不符时拒绝恢复', async () => {
    const { dir } = await writeBackupDir();
    const manifestPath = join(dir, 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { counts: Record<string, number> };
    manifest.counts.notes = 99;
    writeFileSync(manifestPath, JSON.stringify(manifest));
    expect(() =>
      execFileSync(process.execPath, [SCRIPT, '--from', 'dir', '--dir', dir, '--date', '2026-12-19', '--sql-out', join(dir, 'x.sql')], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    ).toThrow(/计数核对失败/);
  });
});
