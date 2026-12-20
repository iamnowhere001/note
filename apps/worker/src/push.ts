/**
 * push 处理器（v3.0 §6.3）：每条 mutation 一个原子 D1 batch（整体只算 1 个查询）。
 * 第一条写是 note_revisions(note_id, rev) 插入 = 显式 CAS：主键冲突 → 整批回滚 → 重读重裁决（≤2 次）。
 * 请求级非原子：前一条已提交、后一条 1102 被杀也没关系——客户端用同一 mutationId 重试，命中幂等返回 duplicate。
 */
import { clampCreatedAt, mutationSchema, uuidv7 } from '@note/core';
import { z } from 'zod';
import { adjudicate, type ExistingNote, type LocalNote, type NoteState } from './adjudicate.ts';
import {
  changePayload,
  currentCursor,
  existingAttachmentIds,
  getNote,
  getRevision,
  idsOf,
  snapshotOf,
  toExisting,
  type NoteRow,
  type NoteSnapshot,
} from './notes.ts';
import { handleSettingPut } from './setting.ts';
import { LIMITS, MAX_PUSH, nowOf, type D1PreparedStatement, type Env } from './types.ts';

const envelopeSchema = z.object({
  deviceId: z.string().min(8).max(64),
  mutations: z.array(z.unknown()).min(1).max(MAX_PUSH),
});

export interface PushResult {
  mutationId?: string;
  status: 'applied' | 'merged' | 'conflict' | 'duplicate' | 'gone' | 'invalid' | 'retry';
  note?: NoteSnapshot | null;
  conflictCopy?: NoteSnapshot;
  setting?: { value: Record<string, unknown>; rev: number } | null;
  reason?: string;
}

class CasConflict extends Error {}

interface ApplyArgs {
  existing: NoteRow | null;
  noteId: string;
  deviceId: string;
  now: number;
  target: NoteState & { rev: number };
  localCreatedAt: number;
  conflictOf: string | null;
}

function stmtsForNoteApply(
  st: D1PreparedStatement[],
  env: Env,
  args: ApplyArgs,
): { row: NoteRow; updateIndex: number | null } {
  const db = env.DB;
  const { existing, noteId, deviceId, now, target, localCreatedAt } = args;
  const attJson = JSON.stringify(target.attachmentIds);
  const pinnedInt = target.pinned ? 1 : 0;
  const unlockAt = target.unlockAt ?? null;
  const row: NoteRow = existing
    ? {
        ...existing,
        content: target.content,
        updated_at: now,
        pinned: pinnedInt,
        deleted_at: target.deletedAt,
        attachments_json: attJson,
        rev: target.rev,
        last_device_id: deviceId,
        unlock_at: unlockAt,
      }
    : {
        id: noteId,
        content: target.content,
        created_at: clampCreatedAt(localCreatedAt, now),
        client_created_at: localCreatedAt,
        updated_at: now,
        pinned: pinnedInt,
        deleted_at: target.deletedAt,
        conflict_of: args.conflictOf,
        attachments_json: attJson,
        rev: target.rev,
        last_device_id: deviceId,
        unlock_at: unlockAt,
      };

  // 1) CAS：插入期望 rev 的快照；主键冲突会抛错回滚整批
  st.push(
    db
      .prepare(
        `INSERT INTO note_revisions (note_id, rev, content, pinned, deleted_at, attachments_json, updated_at, device_id, unlock_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(noteId, target.rev, target.content, pinnedInt, target.deletedAt, attJson, now, deviceId, unlockAt),
  );

  // 2) notes 主表
  let updateIndex: number | null = null;
  if (existing) {
    updateIndex = st.length;
    st.push(
      db
        .prepare(
          `UPDATE notes SET content = ?, updated_at = ?, pinned = ?, deleted_at = ?, attachments_json = ?, rev = ?, last_device_id = ?, unlock_at = ?
           WHERE id = ? AND rev = ?`,
        )
        .bind(target.content, now, pinnedInt, target.deletedAt, attJson, target.rev, deviceId, unlockAt, noteId, existing.rev),
    );
  } else {
    st.push(
      db
        .prepare(
          `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, rev, last_device_id, unlock_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          noteId,
          target.content,
          row.created_at,
          localCreatedAt,
          now,
          pinnedInt,
          target.deletedAt,
          args.conflictOf,
          attJson,
          target.rev,
          deviceId,
          unlockAt,
        ),
    );
  }

  // 3) 追加式变更日志
  st.push(
    db
      .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, payload, created_at) VALUES ('note', ?, 'upsert', ?, ?, ?)`)
      .bind(noteId, target.rev, changePayload(snapshotOf(row)), now),
  );

  // 4) 附件引用关系（以服务端 attachments 表为准）
  const oldIds = existing ? idsOf(existing.attachments_json) : [];
  for (const id of oldIds) {
    if (!target.attachmentIds.includes(id)) {
      st.push(
        db
          .prepare('UPDATE attachments SET note_id = NULL, detached_at = ? WHERE id = ? AND note_id = ?')
          .bind(now, id, noteId),
      );
    }
  }
  for (const id of target.attachmentIds) {
    if (!oldIds.includes(id)) {
      st.push(db.prepare('UPDATE attachments SET note_id = ?, detached_at = NULL WHERE id = ?').bind(noteId, id));
    }
  }
  return { row, updateIndex };
}

function stmtsForConflictCopy(st: D1PreparedStatement[], env: Env, copy: NoteSnapshot, deviceId: string, now: number): void {
  const db = env.DB;
  const attJson = JSON.stringify(copy.attachmentIds);
  const unlockAt = copy.unlockAt ?? null;
  st.push(
    db
      .prepare(
        `INSERT INTO note_revisions (note_id, rev, content, pinned, deleted_at, attachments_json, updated_at, device_id, unlock_at)
         VALUES (?, 1, ?, 0, NULL, ?, ?, ?, ?)`,
      )
      .bind(copy.id, copy.content, attJson, now, deviceId, unlockAt),
  );
  st.push(
    db
      .prepare(
        `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, rev, last_device_id, unlock_at)
         VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, 1, ?, ?)`,
      )
      .bind(copy.id, copy.content, copy.createdAt, copy.clientCreatedAt, now, copy.conflictOf, attJson, deviceId, unlockAt),
  );
  st.push(
    db
      .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, payload, created_at) VALUES ('note', ?, 'upsert', 1, ?, ?)`)
      .bind(copy.id, changePayload(copy), now),
  );
  for (const id of copy.attachmentIds) {
    st.push(db.prepare('UPDATE attachments SET note_id = ?, detached_at = NULL WHERE id = ?').bind(copy.id, id));
  }
}

function summaryJson(r: { status: string; noteId?: string; rev?: number | null; conflictCopyId?: string | null }): string {
  return JSON.stringify(r);
}

function reasonOf(err: z.ZodError): string {
  const first = err.issues[0];
  if (!first) return '校验失败';
  return `${first.path.join('.') || 'mutation'}: ${first.message}`;
}

function rawMutationId(raw: unknown): string | undefined {
  if (raw && typeof raw === 'object' && 'mutationId' in raw) {
    const id = (raw as { mutationId?: unknown }).mutationId;
    if (typeof id === 'string') return id;
  }
  return undefined;
}

async function alreadyApplied(env: Env, mutationId: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT mutation_id FROM mutation_results WHERE mutation_id = ?').bind(mutationId).first();
  return row !== null;
}

async function handleNotePut(env: Env, deviceId: string, m: Extract<z.infer<typeof mutationSchema>, { type: 'note.put' }>): Promise<PushResult> {
  const db = env.DB;
  const { mutationId, noteId, baseRev, payload } = m;

  if (await alreadyApplied(env, mutationId)) {
    const row = await getNote(db, noteId);
    return { mutationId, status: 'duplicate', note: row ? snapshotOf(row) : null };
  }

  // 附件 ID 必须已经上传并在服务端表中（以表为准，不信任 payload 元数据）
  const known = await existingAttachmentIds(db, payload.attachmentIds);
  const missing = payload.attachmentIds.filter((id) => !known.has(id));
  if (missing.length > 0) {
    return { mutationId, status: 'invalid', reason: `附件尚未上传：${missing.join(', ')}` };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const now = nowOf(env);
    const remoteRow = await getNote(db, noteId);
    const remote: ExistingNote | null = remoteRow ? toExisting(remoteRow) : null;
    const baseRow = baseRev > 0 ? await getRevision(db, noteId, baseRev) : null;
    const base =
      baseRow !== null
        ? {
            content: baseRow.content,
            pinned: baseRow.pinned === 1,
            deletedAt: baseRow.deleted_at,
            attachmentIds: idsOf(baseRow.attachments_json),
            unlockAt: baseRow.unlock_at ?? null,
            rev: baseRow.rev,
          }
        : null;
    const local: LocalNote = {
      content: payload.content,
      createdAt: payload.createdAt,
      pinned: payload.pinned,
      deletedAt: payload.deletedAt,
      attachmentIds: payload.attachmentIds,
      unlockAt: payload.unlockAt ?? null,
    };
    const copyId = uuidv7(now);
    const outcome = adjudicate({ remote, base, baseRev, local, now, copyId, originalId: noteId });

    if (outcome.kind === 'duplicate') {
      return { mutationId, status: 'duplicate', note: remoteRow ? snapshotOf(remoteRow) : null };
    }

    const st: D1PreparedStatement[] = [];
    try {
      if (outcome.kind === 'apply') {
        const applied = stmtsForNoteApply(st, env, {
          existing: remoteRow,
          noteId,
          deviceId,
          now,
          target: outcome.target,
          localCreatedAt: payload.createdAt,
          conflictOf: remote?.conflictOf ?? null,
        });
        st.push(
          db
            .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
            .bind(mutationId, summaryJson({ status: outcome.status, noteId, rev: outcome.target.rev }), now),
        );
        const res = await db.batch(st);
        if (applied.updateIndex !== null && res[applied.updateIndex]?.meta.changes !== 1) throw new CasConflict('update 0 rows');
        return { mutationId, status: outcome.status, note: snapshotOf(applied.row) };
      }

      // conflict / gone
      let noteRow: NoteRow | null = remoteRow;
      if (outcome.target !== null && remoteRow !== null) {
        const applied = stmtsForNoteApply(st, env, {
          existing: remoteRow,
          noteId,
          deviceId,
          now,
          target: outcome.target,
          localCreatedAt: payload.createdAt,
          conflictOf: remote?.conflictOf ?? null,
        });
        noteRow = applied.row;
      }
      const copy: NoteSnapshot = {
        ...outcome.copy,
        updatedAt: now,
        attachmentIds: [...outcome.copy.attachmentIds],
      };
      stmtsForConflictCopy(st, env, copy, deviceId, now);
      st.push(
        db
          .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
          .bind(
            mutationId,
            summaryJson({ status: outcome.status, noteId, rev: noteRow?.rev ?? null, conflictCopyId: copy.id }),
            now,
          ),
      );
      const res = await db.batch(st);
      // 原卡片被更新过（text 冲突产生了新 rev）：校验条件更新命中
      if (outcome.target !== null && remoteRow !== null) {
        const changedRows = res[1]?.meta.changes;
        if (changedRows !== 1) throw new CasConflict('update 0 rows');
      }
      return {
        mutationId,
        status: outcome.status,
        note: noteRow ? snapshotOf(noteRow) : null,
        conflictCopy: copy,
      };
    } catch (err) {
      if (err instanceof CasConflict) continue;
      const message = err instanceof Error ? err.message : String(err);
      // 主键/唯一约束冲突（并发同 baseRev / 同 mutationId）→ 重读重裁决
      if (/UNIQUE|PRIMARY KEY|constraint/i.test(message)) continue;
      return { mutationId, status: 'retry', reason: `服务端暂时无法提交：${message}` };
    }
  }
  return { mutationId, status: 'retry', reason: '并发冲突，请用同一 mutationId 重试' };
}

export interface PushResponse {
  results: PushResult[];
  cursor: number;
  limits: { push: number; pull: number };
}

export async function handlePush(env: Env, body: unknown, sessionDeviceId: string): Promise<{ status: number; body: PushResponse | { error: string; message: string; issues?: unknown } }> {
  const envParsed = envelopeSchema.safeParse(body);
  if (!envParsed.success) {
    return { status: 400, body: { error: 'bad_request', message: `请求格式不正确：${reasonOf(envParsed.error)}` } };
  }
  if (envParsed.data.deviceId !== sessionDeviceId) {
    return { status: 403, body: { error: 'device_mismatch', message: 'deviceId 与当前会话设备不一致' } };
  }
  const results: PushResult[] = [];
  for (const raw of envParsed.data.mutations) {
    const parsed = mutationSchema.safeParse(raw);
    if (!parsed.success) {
      results.push({ mutationId: rawMutationId(raw), status: 'invalid', reason: reasonOf(parsed.error) });
      continue;
    }
    const m = parsed.data;
    if (m.type === 'note.put') results.push(await handleNotePut(env, envParsed.data.deviceId, m));
    else results.push(await handleSettingPut(env, m));
  }
  return { status: 200, body: { results, cursor: await currentCursor(env.DB), limits: { ...LIMITS } } };
}
