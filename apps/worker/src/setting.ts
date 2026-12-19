/** 设置同步（单行表 id=1）：无合并语义，rev 不一致即返回服务端当前值让客户端以服务端为准 */
import type { mutationSchema } from '@note/core';
import type { z } from 'zod';
import type { SettingRow } from './notes.ts';
import type { PushResult } from './push.ts';
import { nowOf, type D1PreparedStatement, type Env } from './types.ts';

function summaryJson(r: { status: string; rev?: number | null }): string {
  return JSON.stringify(r);
}

async function alreadyApplied(env: Env, mutationId: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT mutation_id FROM mutation_results WHERE mutation_id = ?').bind(mutationId).first();
  return row !== null;
}

export async function handleSettingPut(
  env: Env,
  m: Extract<z.infer<typeof mutationSchema>, { type: 'setting.put' }>,
): Promise<PushResult> {
  const db = env.DB;
  const { mutationId, baseRev, payload } = m;
  const now = nowOf(env);
  const existing = await db.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>();

  if (await alreadyApplied(env, mutationId)) {
    const row = await db.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>();
    return {
      mutationId,
      status: 'duplicate',
      setting: row ? { value: JSON.parse(row.value_json) as Record<string, unknown>, rev: row.rev } : null,
    };
  }

  const valueJson = JSON.stringify(payload.value);
  const current = existing ? { value: JSON.parse(existing.value_json) as Record<string, unknown>, rev: existing.rev } : null;

  if (existing && existing.rev !== baseRev) {
    // 设置没有合并语义：返回服务端当前值作为冲突，客户端按 rev 大者为准
    await db
      .prepare('INSERT OR REPLACE INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
      .bind(mutationId, summaryJson({ status: 'conflict', rev: existing.rev }), now)
      .run();
    return { mutationId, status: 'conflict', setting: current };
  }
  if (!existing && baseRev !== 0) {
    return { mutationId, status: 'conflict', setting: null };
  }

  const newRev = baseRev + 1;
  try {
    const st: D1PreparedStatement[] = existing
      ? [
          db.prepare('UPDATE settings SET value_json = ?, rev = ?, updated_at = ? WHERE id = 1 AND rev = ?').bind(valueJson, newRev, now, baseRev),
          db
            .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, payload, created_at) VALUES ('setting', 'settings', 'upsert', ?, ?, ?)`)
            .bind(newRev, JSON.stringify({ value: payload.value, rev: newRev }), now),
          db
            .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
            .bind(mutationId, summaryJson({ status: 'applied', rev: newRev }), now),
        ]
      : [
          db.prepare('INSERT INTO settings (id, value_json, rev, updated_at) VALUES (1, ?, 1, ?)').bind(valueJson, now),
          db
            .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, payload, created_at) VALUES ('setting', 'settings', 'upsert', 1, ?, ?)`)
            .bind(JSON.stringify({ value: payload.value, rev: 1 }), now),
          db
            .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
            .bind(mutationId, summaryJson({ status: 'applied', rev: 1 }), now),
        ];
    const res = await db.batch(st);
    if (existing && res[0]?.meta.changes !== 1) throw new Error('UNIQUE constraint: settings CAS');
    return { mutationId, status: 'applied', setting: { value: payload.value, rev: newRev } };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/UNIQUE|PRIMARY KEY|constraint/i.test(message)) {
      const row = await db.prepare('SELECT * FROM settings WHERE id = 1').first<SettingRow>();
      return {
        mutationId,
        status: 'conflict',
        setting: row ? { value: JSON.parse(row.value_json) as Record<string, unknown>, rev: row.rev } : null,
      };
    }
    return { mutationId, status: 'retry', reason: message };
  }
}

