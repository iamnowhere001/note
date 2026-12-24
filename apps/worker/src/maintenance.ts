/**
 * 维护（v3.0 §5.7 / M38-01）：由 Cloudflare Cron 定时触发（scheduled handler）或手动 POST /maintenance/run。
 * 每次调用每类只做一小步（固定条数上限），用 batch 把多条删除合为 1 个 D1 查询。
 * 包含：回收站物理清理、旧 revision 裁剪、changes 索引裁剪（30 天或最近 N 条取大）、过期 mutation_results、
 * 过期配对链接、孤儿附件。
 */
import {
  CHANGES_KEEP_MIN,
  CHANGES_TTL_MS,
  ORPHAN_TTL_MS,
  MUTATION_TTL_MS,
  REVISION_TTL_MS,
  TRASH_TTL_MS,
  nowOf,
  type D1PreparedStatement,
  type Env,
} from './types.ts';
import { idsOf, type NoteRow } from './notes.ts';
import { r2Key } from './files.ts';
import { storeOf } from './storage.ts';

const STEP_TOMBSTONES = 20;
const STEP_REVISIONS = 50;
const STEP_ATTACHMENTS = 20;
const STEP_MUTATIONS = 50;
const STEP_CHANGES = 500;
const STEP_SESSIONS = 50;
const PAIR_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const REVOKED_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface MaintenanceResult {
  step: {
    tombstones: number;
    docs: number;
    kbs: number;
    revisions: number;
    attachments: number;
    mutations: number;
    changes: number;
    pairTokens: number;
    sessions: number;
  };
  remaining: {
    tombstones: number;
    docs: number;
    kbs: number;
    revisions: number;
    attachments: number;
    mutations: number;
    changes: number;
    sessions: number;
  };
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

  // 1.1) 物理清理回收站超过 30 天的文档墓碑，并解除其附件归属
  const expiredDocs = await db
    .prepare('SELECT id, attachments_json FROM docs WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at ASC LIMIT ?')
    .bind(trashCutoff, STEP_TOMBSTONES)
    .all<{ id: string; attachments_json: string }>();
  if (expiredDocs.results.length > 0) {
    const ids = expiredDocs.results.map((d) => d.id);
    const ph = ids.map(() => '?').join(',');
    const attIds = new Set<string>();
    for (const d of expiredDocs.results) for (const a of idsOf(d.attachments_json)) attIds.add(a);
    for (const a of attIds) {
      revDelete.push(
        db
          .prepare('UPDATE attachments SET doc_id = NULL, detached_at = COALESCE(detached_at, ?) WHERE id = ? AND (doc_id IS NULL OR doc_id IN (' + ph + '))')
          .bind(now, a, ...ids),
      );
    }
    revDelete.push(db.prepare(`DELETE FROM docs WHERE id IN (${ph})`).bind(...ids));
  }

  // 1.2) 物理清理到期知识库及其文档（解除附件归属）
  const expiredKbs = await db
    .prepare('SELECT id FROM knowledge_bases WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at ASC LIMIT ?')
    .bind(trashCutoff, STEP_TOMBSTONES)
    .all<{ id: string }>();
  let expiredKbDocs = 0;
  if (expiredKbs.results.length > 0) {
    const kbIds = expiredKbs.results.map((k) => k.id);
    const phKb = kbIds.map(() => '?').join(',');
    const kbDocs = await db
      .prepare(`SELECT id, attachments_json FROM docs WHERE kb_id IN (${phKb})`)
      .bind(...kbIds)
      .all<{ id: string; attachments_json: string }>();
    expiredKbDocs = kbDocs.results.length;
    if (expiredKbDocs > 0) {
      const docIds = kbDocs.results.map((d) => d.id);
      const phDocs = docIds.map(() => '?').join(',');
      const attIds = new Set<string>();
      for (const d of kbDocs.results) for (const a of idsOf(d.attachments_json)) attIds.add(a);
      for (const a of attIds) {
        revDelete.push(
          db
            .prepare('UPDATE attachments SET doc_id = NULL, detached_at = COALESCE(detached_at, ?) WHERE id = ? AND (doc_id IS NULL OR doc_id IN (' + phDocs + '))')
            .bind(now, a, ...docIds),
        );
      }
      revDelete.push(db.prepare(`DELETE FROM docs WHERE id IN (${phDocs})`).bind(...docIds));
    }
    revDelete.push(db.prepare(`DELETE FROM knowledge_bases WHERE id IN (${phKb})`).bind(...kbIds));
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

  // 3.5) changes 索引裁剪：超过 30 天且落在「最近 CHANGES_KEEP_MIN 条」之前的旧行（seq 单调递增 → 保留连续后缀）
  const changesCutoff = now - CHANGES_TTL_MS;
  const maxSeqRow = await db.prepare('SELECT COALESCE(MAX(seq), 0) AS seq FROM changes').first<{ seq: number }>();
  const keepFloor = Math.max(0, (maxSeqRow?.seq ?? 0) - CHANGES_KEEP_MIN);
  const pruneChanges = db
    .prepare('DELETE FROM changes WHERE seq IN (SELECT seq FROM changes WHERE created_at < ? AND seq <= ? ORDER BY seq ASC LIMIT ?)')
    .bind(changesCutoff, keepFloor, STEP_CHANGES);

  // 3.6) 过期配对链接清理（过期超过 24 小时且未使用）
  const prunePairTokens = db
    .prepare('DELETE FROM pair_tokens WHERE id IN (SELECT id FROM pair_tokens WHERE expires_at < ? ORDER BY expires_at ASC LIMIT ?)')
    .bind(now - PAIR_TOKEN_TTL_MS, STEP_MUTATIONS);

  // 3.7) 会话清理：已过期会话 + 撤销超过 7 天的会话（分别走 expires_at / revoked_at 索引）
  const pruneExpiredSessions = db
    .prepare('DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE expires_at <= ? ORDER BY expires_at ASC LIMIT ?)')
    .bind(now, STEP_SESSIONS);
  const pruneRevokedSessions = db
    .prepare('DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE revoked_at IS NOT NULL AND revoked_at < ? ORDER BY revoked_at ASC LIMIT ?)')
    .bind(now - REVOKED_SESSION_TTL_MS, STEP_SESSIONS);

  const batch: D1PreparedStatement[] = [
    ...revDelete,
    pruneRevisions,
    pruneMutations,
    pruneChanges,
    prunePairTokens,
    pruneExpiredSessions,
    pruneRevokedSessions,
  ];
  const batchRes = await db.batch(batch);
  const revisionsPruned = batchRes[revDelete.length]?.meta.changes ?? 0;
  const mutationsPruned = batchRes[revDelete.length + 1]?.meta.changes ?? 0;
  const changesPruned = batchRes[revDelete.length + 2]?.meta.changes ?? 0;
  const pairTokensPruned = batchRes[revDelete.length + 3]?.meta.changes ?? 0;
  const sessionsPruned =
    (batchRes[revDelete.length + 4]?.meta.changes ?? 0) + (batchRes[revDelete.length + 5]?.meta.changes ?? 0);

  // 4) 孤儿附件：未被任何未清理卡片引用，且 detached/created 超过 7 天
  const orphanCutoff = now - ORPHAN_TTL_MS;
  const candidates = await db
    .prepare(
      `SELECT id FROM attachments WHERE note_id IS NULL AND doc_id IS NULL AND COALESCE(detached_at, created_at) < ? ORDER BY COALESCE(detached_at, created_at) ASC LIMIT ?`,
    )
    .bind(orphanCutoff, STEP_ATTACHMENTS * 2)
    .all<{ id: string }>();

  // 一次 json_each 扫描核对全部候选引用（替代按候选逐条 LIKE 全表扫描）
  const candidateIds = candidates.results.map((c) => c.id);
  const referenced = new Set<string>();
  if (candidateIds.length > 0) {
    const ph = candidateIds.map(() => '?').join(',');
    const refs = await db
      .prepare(
        `SELECT DISTINCT j.value AS id
         FROM notes n
         JOIN json_each(CASE WHEN json_valid(n.attachments_json) THEN n.attachments_json ELSE '[]' END) AS j
         WHERE j.type = 'text' AND j.value IN (${ph})`,
      )
      .bind(...candidateIds)
      .all<{ id: string }>();
    for (const r of refs.results) referenced.add(r.id);
    const docRefs = await db
      .prepare(
        `SELECT DISTINCT j.value AS id
         FROM docs d
         JOIN json_each(CASE WHEN json_valid(d.attachments_json) THEN d.attachments_json ELSE '[]' END) AS j
         WHERE j.type = 'text' AND j.value IN (${ph})`,
      )
      .bind(...candidateIds)
      .all<{ id: string }>();
    for (const r of docRefs.results) referenced.add(r.id);
  }

  const toDeleteKeys: string[] = [];
  const toDeleteIds: string[] = [];
  const toDefer: string[] = [];
  for (const c of candidates.results) {
    if (toDeleteIds.length >= STEP_ATTACHMENTS) break;
    // 二次确认：仍被某张卡片（含回收站中未清理的）引用 → 只刷新 detached_at，不删对象
    if (referenced.has(c.id)) {
      toDefer.push(c.id);
      continue;
    }
    toDeleteIds.push(c.id);
    toDeleteKeys.push(r2Key(c.id, 'orig'), r2Key(c.id, 'thumb'));
  }
  if (toDeleteKeys.length > 0) await storeOf(env).delete(toDeleteKeys);
  if (toDeleteIds.length > 0) {
    const ph = toDeleteIds.map(() => '?').join(',');
    await db.prepare(`DELETE FROM attachments WHERE id IN (${ph}) AND note_id IS NULL AND doc_id IS NULL`).bind(...toDeleteIds).run();
  }
  if (toDefer.length > 0) {
    const ph = toDefer.map(() => '?').join(',');
    await db.prepare(`UPDATE attachments SET detached_at = ? WHERE id IN (${ph})`).bind(now, ...toDefer).run();
  }

  return {
    step: {
      tombstones: expiredNotes.length,
      docs: expiredDocs.results.length + expiredKbDocs,
      kbs: expiredKbs.results.length,
      revisions: revisionsPruned,
      attachments: toDeleteIds.length,
      mutations: mutationsPruned,
      changes: changesPruned,
      pairTokens: pairTokensPruned,
      sessions: sessionsPruned,
    },
    remaining: {
      tombstones: await count(db, 'SELECT COUNT(*) AS n FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ?', trashCutoff),
      docs:
        (await count(db, 'SELECT COUNT(*) AS n FROM docs WHERE deleted_at IS NOT NULL AND deleted_at < ?', trashCutoff)) +
        (await count(
          db,
          'SELECT COUNT(*) AS n FROM docs d JOIN knowledge_bases k ON k.id = d.kb_id WHERE k.deleted_at IS NOT NULL AND k.deleted_at < ?',
          trashCutoff,
        )),
      kbs: await count(db, 'SELECT COUNT(*) AS n FROM knowledge_bases WHERE deleted_at IS NOT NULL AND deleted_at < ?', trashCutoff),
      revisions: await count(
        db,
        'SELECT COUNT(*) AS n FROM note_revisions r JOIN notes n ON n.id = r.note_id WHERE r.rev < n.rev AND r.updated_at < ?',
        oldRevCutoff,
      ),
      attachments: await count(
        db,
        'SELECT COUNT(*) AS n FROM attachments WHERE note_id IS NULL AND doc_id IS NULL AND COALESCE(detached_at, created_at) < ?',
        orphanCutoff,
      ),
      mutations: await count(db, 'SELECT COUNT(*) AS n FROM mutation_results WHERE created_at < ?', mutCutoff),
      changes: await count(db, 'SELECT COUNT(*) AS n FROM changes WHERE created_at < ? AND seq <= ?', changesCutoff, keepFloor),
      sessions: await count(
        db,
        'SELECT COUNT(*) AS n FROM sessions WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at < ?)',
        now,
        now - REVOKED_SESSION_TTL_MS,
      ),
    },
  };
}
