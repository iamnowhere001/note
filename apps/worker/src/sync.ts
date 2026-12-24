/**
 * 单往返同步（协议 v3 增量 / ADR-0035）：
 * POST /api/v1/sync = 可选的一批 push（复用 handlePush 的整批原子 / CAS / 幂等） + 一页 pull。
 * 先提交再拉取，保证同一响应里能看到自己刚写入的变更（客户端重复应用幂等）。
 */
import { z } from 'zod';
import { MAX_PUSH_LIMIT, SYNC_ENTITY_TYPES } from '@note/core';
import { handlePull, type PullResponse } from './pull.ts';
import { handlePush, type PushResult } from './push.ts';
import { LIMITS, type Env } from './types.ts';

const envelopeSchema = z.object({
  deviceId: z.string().min(8).max(64),
  after: z.number().int().nonnegative(),
  limit: z.number().int().positive().optional(),
  mutations: z.array(z.unknown()).max(MAX_PUSH_LIMIT).optional(),
  entities: z.array(z.enum(SYNC_ENTITY_TYPES)).optional(),
});

export interface SyncResponse extends PullResponse {
  /** 与请求 mutations 一一对应的 push 回执；无 mutation 时为空数组 */
  results: PushResult[];
}

function reasonOf(err: z.ZodError): string {
  const first = err.issues[0];
  if (!first) return '校验失败';
  return `${first.path.join('.') || 'request'}: ${first.message}`;
}

export async function handleSync(
  env: Env,
  body: unknown,
  sessionDeviceId: string,
): Promise<{ status: number; body: SyncResponse | { error: string; message: string } }> {
  const parsed = envelopeSchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'bad_request', message: `请求格式不正确：${reasonOf(parsed.error)}` } };
  }
  const { deviceId, after, limit, mutations = [], entities } = parsed.data;
  if (deviceId !== sessionDeviceId) {
    return { status: 403, body: { error: 'device_mismatch', message: 'deviceId 与当前会话设备不一致' } };
  }

  let results: PushResult[] = [];
  if (mutations.length > 0) {
    const pushed = await handlePush(env, { deviceId, mutations }, sessionDeviceId);
    if (pushed.status !== 200) {
      return { status: pushed.status, body: pushed.body as { error: string; message: string } };
    }
    results = (pushed.body as { results: PushResult[] }).results;
  }

  const pulled = await handlePull(env, after, limit ?? LIMITS.pull, entities);
  return { status: 200, body: { results, ...pulled } };
}