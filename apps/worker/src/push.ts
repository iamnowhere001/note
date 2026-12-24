/**
 * push 处理器（协议 v3 / ADR-0023）：
 * - 候选校验失败的 mutation 直接返回 invalid；
 * - 预取 mutation_results / notes / note_revisions / attachments / settings 后调用 planBatch 做纯裁决；
 * - 所有 mutation 的写合并为 1 个 db.batch()（原子提交）；CAS 冲突（唯一约束）→ 整批回滚 → 重读重裁 ≤ 2 次；
 * - 同一 mutationId 重试命中 mutation_results → duplicate，天然幂等。
 */
import { mutationSchema, uuidv7 } from '@note/core';
import { z } from 'zod';
import type { DocRow, KbRow } from './docs-rows.ts';
import { currentCursor, type NoteRow, type RevisionRow, type SettingRow } from './notes.ts';
import { planBatch, type Prefetched, type PushResultOut } from './push-plan.ts';
import { LIMITS, MAX_PUSH, nowOf, type Env } from './types.ts';

const envelopeSchema = z.object({
  deviceId: z.string().min(8).max(64),
  mutations: z.array(z.unknown()).min(1).max(MAX_PUSH),
});

export type PushResult = PushResultOut;

export interface PushResponse {
  results: PushResult[];
  cursor: number;
  limits: { push: number; pull: number };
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

function unique<T>(list: T[]): T[] {
  return [...new Set(list)];
}

/** 常数次读查询预取整批所需状态（≤ 5 次单条 SQL，不随 mutation 数量线性增长） */
async function prefetchBatch(db: Env['DB'], mutations: Array<z.infer<typeof mutationSchema>>): Promise<Prefetched> {
  const mutationIds = unique(mutations.map((m) => m.mutationId));
  const noteIds = unique(
    mutations.filter((m) => m.type === 'note.put' || m.type === 'note.delete').map((m) => m.noteId),
  );
  const baseRevs = unique(
    mutations.filter((m) => m.type === 'note.put' && m.baseRev > 0).map((m) => m.type === 'note.put' ? m.baseRev : 0),
  );
  const attachmentIds = unique(
    mutations.flatMap((m) => {
      if (m.type === 'note.put') return m.payload.attachmentIds;
      if (m.type === 'doc.put') return m.payload.attachmentIds;
      return [];
    }),
  );
  const hasSetting = mutations.some((m) => m.type === 'setting.put');
  const kbIds = unique(
    mutations.flatMap((m) => (m.type === 'kb.put' || m.type === 'kb.delete' ? [m.kbId] : [])),
  );
  const docIds = unique(
    mutations.flatMap((m) => (m.type === 'doc.put' || m.type === 'doc.delete' ? [m.docId] : [])),
  );
  const deleteKbIds = unique(mutations.flatMap((m) => (m.type === 'kb.delete' ? [m.kbId] : [])));

  const mutationResults = new Map<string, string>();
  if (mutationIds.length > 0) {
    const ph = mutationIds.map(() => '?').join(',');
    const res = await db
      .prepare(`SELECT mutation_id, response_json FROM mutation_results WHERE mutation_id IN (${ph})`)
      .bind(...mutationIds)
      .all<{ mutation_id: string; response_json: string }>();
    for (const r of res.results) mutationResults.set(r.mutation_id, r.response_json);
  }

  const notes = new Map<string, NoteRow>();
  const revisions = new Map<string, RevisionRow>();
  if (noteIds.length > 0) {
    const ph = noteIds.map(() => '?').join(',');
    const res = await db.prepare(`SELECT * FROM notes WHERE id IN (${ph})`).bind(...noteIds).all<NoteRow>();
    for (const n of res.results) notes.set(n.id, n);
    if (baseRevs.length > 0) {
      const phRev = baseRevs.map(() => '?').join(',');
      const revRes = await db
        .prepare(`SELECT * FROM note_revisions WHERE note_id IN (${ph}) AND rev IN (${phRev})`)
        .bind(...noteIds, ...baseRevs)
        .all<RevisionRow>();
      for (const r of revRes.results) revisions.set(`${r.note_id}:${r.rev}`, r);
    }
  }

  const attachments = new Set<string>();
  if (attachmentIds.length > 0) {
    const ph = attachmentIds.map(() => '?').join(',');
    const res = await db.prepare(`SELECT id FROM attachments WHERE id IN (${ph})`).bind(...attachmentIds).all<{ id: string }>();
    for (const r of res.results) attachments.add(r.id);
  }

  const setting = hasSetting ? await db.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>() : null;

  const kbs = new Map<string, KbRow>();
  if (kbIds.length > 0) {
    const ph = kbIds.map(() => '?').join(',');
    const res = await db.prepare(`SELECT * FROM knowledge_bases WHERE id IN (${ph})`).bind(...kbIds).all<KbRow>();
    for (const r of res.results) kbs.set(r.id, r);
  }
  const docs = new Map<string, DocRow>();
  if (docIds.length > 0) {
    const ph = docIds.map(() => '?').join(',');
    const res = await db.prepare(`SELECT * FROM docs WHERE id IN (${ph})`).bind(...docIds).all<DocRow>();
    for (const r of res.results) docs.set(r.id, r);
  }
  const kbDocs = new Map<string, Set<string>>();
  if (deleteKbIds.length > 0) {
    for (const id of deleteKbIds) kbDocs.set(id, new Set());
    const ph = deleteKbIds.map(() => '?').join(',');
    const res = await db.prepare(`SELECT id, kb_id FROM docs WHERE kb_id IN (${ph})`).bind(...deleteKbIds).all<{ id: string; kb_id: string }>();
    for (const r of res.results) kbDocs.get(r.kb_id)?.add(r.id);
  }

  return { mutationResults, notes, revisions, attachments, setting, kbs, docs, kbDocs };
}

export async function handlePush(
  env: Env,
  body: unknown,
  sessionDeviceId: string,
): Promise<{ status: number; body: PushResponse | { error: string; message: string } }> {
  const envParsed = envelopeSchema.safeParse(body);
  if (!envParsed.success) {
    return { status: 400, body: { error: 'bad_request', message: `请求格式不正确：${reasonOf(envParsed.error)}` } };
  }
  if (envParsed.data.deviceId !== sessionDeviceId) {
    return { status: 403, body: { error: 'device_mismatch', message: 'deviceId 与当前会话设备不一致' } };
  }

  const raws = envParsed.data.mutations;
  const results: PushResult[] = new Array(raws.length);
  const valid: Array<z.infer<typeof mutationSchema>> = [];
  const validIndexes: number[] = [];
  for (let i = 0; i < raws.length; i += 1) {
    const parsed = mutationSchema.safeParse(raws[i]);
    if (parsed.success) {
      valid.push(parsed.data);
      validIndexes.push(i);
    } else {
      results[i] = { mutationId: rawMutationId(raws[i]), status: 'invalid', reason: reasonOf(parsed.error) };
    }
  }

  const respond = async (): Promise<{ status: number; body: PushResponse }> => ({
    status: 200,
    body: { results, cursor: await currentCursor(env.DB), limits: { ...LIMITS } },
  });
  const markRetry = (reason: string): void => {
    for (let i = 0; i < valid.length; i += 1) {
      results[validIndexes[i]!] = { mutationId: valid[i]!.mutationId, status: 'retry', reason };
    }
  };

  if (valid.length === 0) return respond();

  let lastError = '';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const now = nowOf(env);
    const prefetched = await prefetchBatch(env.DB, valid);
    const outcome = planBatch(valid, {
      ...prefetched,
      db: env.DB,
      deviceId: envParsed.data.deviceId,
      now,
      newCopyId: (t) => uuidv7(t),
    });
    for (let i = 0; i < valid.length; i += 1) {
      results[validIndexes[i]!] = outcome.results[i]!;
    }
    if (outcome.statements.length === 0) return respond();
    try {
      await env.DB.batch(outcome.statements);
      return respond();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // 主键/唯一约束冲突（并发同 baseRev / 同 mutationId）→ 整批已回滚，重读重裁
      if (/UNIQUE|PRIMARY KEY|constraint/i.test(message)) {
        lastError = message;
        continue;
      }
      markRetry(`服务端暂时无法提交：${message}`);
      return respond();
    }
  }
  void lastError;
  markRetry('并发冲突，请用同一 mutationId 重试');
  return respond();
}