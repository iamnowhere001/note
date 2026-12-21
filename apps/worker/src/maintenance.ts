/**
 * 维护接口（v3.0 §5.7）：每次调用只做一小步，由客户端同步后按需调用。
 * 每类最多处理固定条数；用 batch 把多条删除合为 1 个 D1 查询。
 * 注意：物理清理 notes 行时**不删除 changes 中的墓碑**（changes 永不裁剪）。
 */
import { ORPHAN_TTL_MS, MUTATION_TTL_MS, REVISION_TTL_MS, TRASH_TTL_MS, nowOf, type D1PreparedStatement, type Env } from './types.ts';
import { idsOf, type NoteRow } from './notes.ts';
import { r2Key } from './files.ts';
import { storeOf } from './storage.ts';

const STEP_TOMBSTONES = 20;
const STEP_REVISIONS = 50;
const STEP_ATTACHMENTS = 20;
const STEP_MUTATIONS = 50;

export interface MaintenanceResult {
  step: { tombstones: number; revisions: number; attachments: number; mutations: number };
  remaining: { tombstones: number; revisions: number; attachments: number; mutations: number };
}

async function count(db: Env['DB'], sql: string, ...params: unknown[]): Promise<number> {
  const row = await db.prepare(sql).bind(...params).first<{ n: number }>();
  return row?.n ?? 0;
}

export async function handleMaintenance(env: Env): Promise<MaintenanceResult> {
  const db = env.DB;
  const now = nowOf(env);
  const trashCutoff = now - TRASH_TTL_MS;

  // 1) 物理清理回收站超过 30 天的卡片
  const expired = await db
    .prepare('SELECT * FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at ASC LIMIT ?')
    .bind(trashCutoff, STEP_TOMBSTONES)
    .all<NoteRow>();
  const expiredNotes = expired.results;
  const revDelete: D1PreparedStatement[] = [];
  if (expiredNotes.length > 0) {
    const ids = expiredNotes.map((n) => n.id);
    const ph = ids.map(() => '?').join(',');
    revDelete.push(db.prepare(`DELETE FROM note_revisions WHERE note_id IN (${ph})`).bind(...ids));
    // 附件：解除归属并打 detached_at 标记，交给孤儿清理（7 天后且无任何卡片引用才删对象）
    const attIds = new Set<string>();
    for (const n of expiredNotes) for (const a of idsOf(n.attachments_json)) attIds.add(a);
    for (const a of attIds) {
      revDelete.push(
        db
          .prepare('UPDATE attachments SET note_id = NULL, detached_at = COALESCE(detached_at, ?) WHERE id = ? AND (note_id IS NULL OR note_id IN (' + ph + '))')
          .bind(now, a, ...ids),
      );
    }
    revDelete.push(db.prepare(`DELETE FROM notes WHERE id IN (${ph})`).bind(...ids));
  }

  // 2) 裁剪 90 天前且不是当前版本的旧 revision（最多 50 条）
  const oldRevCutoff = now - REVISION_TTL_MS;
  const pruneRevisions = db
    .prepare(
      `DELETE FROM note_revisions WHERE rowid IN (
         SELECT r.rowid FROM note_revisions r JOIN notes n ON n.id = r.note_id
         WHERE r.rev < n.rev AND r.updated_at < ? LIMIT ?
       )`,
    )
    .bind(oldRevCutoff, STEP_REVISIONS);

  // 3) 清理过期 mutation_results（窗口 90 天）
  const mutCutoff = now - MUTATION_TTL_MS;
  const pruneMutations = db
    .prepare('DELETE FROM mutation_results WHERE mutation_id IN (SELECT mutation_id FROM mutation_results WHERE created_at < ? LIMIT ?)')
    .bind(mutCutoff, STEP_MUTATIONS);

  const batch: D1PreparedStatement[] = [...revDelete, pruneRevisions, pruneMutations];
  const batchRes = await db.batch(batch);
  const revisionsPruned = batchRes[revDelete.length]?.meta.changes ?? 0;
  const mutationsPruned = batchRes[revDelete.length + 1]?.meta.changes ?? 0;

  // 4) 孤儿附件：未被任何未清理卡片引用，且 detached/created 超过 7 天
  const orphanCutoff = now - ORPHAN_TTL_MS;
  const candidates = await db
    .prepare(
      `SELECT id FROM attachments WHERE note_id IS NULL AND COALESCE(detached_at, created_at) < ? ORDER BY COALESCE(detached_at, created_at) ASC LIMIT ?`,
    )
    .bind(orphanCutoff, STEP_ATTACHMENTS * 2)
    .all<{ id: string }>();

  const toDeleteKeys: string[] = [];
  const toDeleteIds: string[] = [];
  const toDefer: string[] = [];
  for (const c of candidates.results) {
    if (toDeleteIds.length >= STEP_ATTACHMENTS) break;
    // 二次确认：仍被某张卡片（含回收站中未清理的）引用 → 只刷新 detached_at，不删对象
    const ref = await db
      .prepare('SELECT id FROM notes WHERE attachments_json LIKE ? LIMIT 1')
      .bind(`%"${c.id}"%`)
      .first<{ id: string }>();
    if (ref) {
      toDefer.push(c.id);
      continue;
    }
    toDeleteIds.push(c.id);
    toDeleteKeys.push(r2Key(c.id, 'orig'), r2Key(c.id, 'thumb'));
  }
  if (toDeleteKeys.length > 0) await storeOf(env).delete(toDeleteKeys);
  if (toDeleteIds.length > 0) {
    const ph = toDeleteIds.map(() => '?').join(',');
    await db.prepare(`DELETE FROM attachments WHERE id IN (${ph}) AND note_id IS NULL`).bind(...toDeleteIds).run();
  }
  if (toDefer.length > 0) {
    const ph = toDefer.map(() => '?').join(',');
    await db.prepare(`UPDATE attachments SET detached_at = ? WHERE id IN (${ph})`).bind(now, ...toDefer).run();
  }

  return {
    step: {
      tombstones: expiredNotes.length,
      revisions: revisionsPruned,
      attachments: toDeleteIds.length,
      mutations: mutationsPruned,
    },
    remaining: {
      tombstones: await count(db, 'SELECT COUNT(*) AS n FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ?', trashCutoff),
      revisions: await count(
        db,
        'SELECT COUNT(*) AS n FROM note_revisions r JOIN notes n ON n.id = r.note_id WHERE r.rev < n.rev AND r.updated_at < ?',
        oldRevCutoff,
      ),
      attachments: await count(
        db,
        'SELECT COUNT(*) AS n FROM attachments WHERE note_id IS NULL AND COALESCE(detached_at, created_at) < ?',
        orphanCutoff,
      ),
      mutations: await count(db, 'SELECT COUNT(*) AS n FROM mutation_results WHERE created_at < ?', mutCutoff),
    },
  };
}
